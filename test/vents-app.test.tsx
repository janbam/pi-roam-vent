// The Vents app on page stand-ins: what is listed, what a change sends, and that a refused change loses no draft.

import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import {
	allow,
	constant,
	BACKGROUND_CONTEXT as context,
	epochNow,
	invalid,
	ordered,
	type SessionId,
} from "@earendil-works/pi-roam/v1";
import { ids } from "@earendil-works/pi-roam/v1/testing";
import { type PageStandIns, pageStandIns, standInRows } from "@earendil-works/pi-roam/v1/testing/page";
import { waitFor } from "@testing-library/dom";
import { useState } from "react";
import { type Author, Change, type ChangeInput, Vent, VentHistory, Vents } from "../contract.ts";
import { type Shown, VentsAppView } from "../vents-app.tsx";

const agent: Author = {
	kind: "agent",
	session: ids.session("s1") as SessionId,
	sessionName: "Fix the build",
	project: "pi-plugins",
	folder: "/home/jan/work",
	model: "claude-opus-5-6",
	conversation: ids.conversation("1"),
	entry: 12,
};
const vent = (number: number, fields: Partial<Vent>): Vent => ({
	vent: number,
	text: `vent ${number}`,
	status: "open",
	duplicateOf: null,
	type: "unsorted",
	scope: "unsorted",
	solutions: [],
	author: agent,
	filedAt: epochNow(),
	changedAt: epochNow(),
	changes: 1,
	...fields,
});

let page: PageStandIns | undefined;
let sent: { vent: number; change: ChangeInput }[];
let refuse: boolean;
beforeEach(() => {
	sent = [];
	refuse = false;
});
afterEach(() => page?.close(context));

/** The app with its piece of the address kept in a state, as the page host keeps it. */
function App({ start }: { readonly start: Shown }) {
	const [shown, setShown] = useState(start);
	return (
		<VentsAppView
			focus={null}
			path={[]}
			root={null}
			route={{ value: shown, inner: [], go: setShown, replace: setShown }}
		/>
	);
}

/** The app over `vents`, showing `start`; changes are kept in `sent`, refused while `refuse`. */
async function show(
	vents: readonly Vent[],
	start: Shown = "list",
	changes: readonly Change[] = [],
): Promise<PageStandIns> {
	const rows = standInRows("vents", ordered(Vent, { key: ["vent"] }), vents);
	const history = standInRows("changes", ordered(Change, { key: ["n"] }), changes);
	const none = async (): Promise<never> => {
		throw new Error("not in this test");
	};
	page = await pageStandIns(
		{
			tree: { workspace: ids.workspace("pi"), kind: ids.kind("pi.things.pi"), name: "Root", things: [] },
			builtIns: ["things", "transcript", "mentions", "preferences"],
			serve: [
				rows,
				history,
				{
					serve: (host) => {
						host.serve(
							Vents,
							(_params, _principal, _admitted, self) => ({
								vents: rows.list(self, "vents").value,
								change: async ({ vent: number, change }) => {
									if (refuse) throw invalid("args", "vent: refused");
									sent.push({ vent: number, change });
									return vents.find((row) => row.vent === number)!;
								},
								file: none,
								amend: none,
								list: none,
								history: none,
							}),
							{ admit: () => constant(allow({})) },
						);
						host.serve(
							VentHistory,
							(_params, _principal, _admitted, self) => ({ changes: history.list(self, "changes").value }),
							{ admit: () => constant(allow({})) },
						);
					},
				},
			],
		},
		context,
	);
	page.render(<App start={start} />);
	return page;
}

it("lists what needs a look, a venter's own closing included, and finds the rest", async () => {
	const { screen, user, errors } = await show([
		vent(4, { status: "duplicate", duplicateOf: 1 }),
		vent(3, { status: "fixed", text: "gh was too old" }),
		vent(2, { status: "closed-by-venter" }),
		vent(1, {}),
	]);
	await screen.findByText("vent 1");
	assert.ok(screen.queryByText("vent 2") !== null, "closed by its venter: still to check");
	assert.ok(screen.queryByText("gh was too old") === null);
	await user.click(screen.getByRole("button", { name: "All" }));
	await user.type(screen.getByRole("textbox", { name: "Search vents" }), "old GH");
	await screen.findByText("gh was too old");
	assert.ok(screen.queryByText("vent 1") === null);
	assert.deepEqual(errors, []);
});

it("sends only what was changed", async () => {
	const { screen, user } = await show([vent(1, {})], 1);
	await user.click(await screen.findByRole("button", { name: "Technical" }));
	await waitFor(() => assert.equal(sent.length, 1));
	await user.type(screen.getByRole("textbox", { name: "Repeats vent number" }), "7");
	await user.click(screen.getByRole("button", { name: "Mark as duplicate" }));
	await waitFor(() => assert.equal(sent.length, 2));
	assert.deepEqual(
		sent.map(({ change }) => change),
		[{ type: "technical" }, { duplicateOf: 7 }],
	);
});

it("keeps a comment that was refused, and clears one that was written", async () => {
	refuse = true;
	const { screen, user } = await show([vent(1, {})], 1);
	const field = await screen.findByRole<HTMLTextAreaElement>("textbox", { name: "Comment" });
	await user.type(field, "seen it too");
	await user.click(screen.getByRole("button", { name: "Comment" }));
	await waitFor(() => assert.ok(document.querySelector("[data-error-line]") !== null));
	assert.equal(field.value, "seen it too");
	refuse = false;
	await user.click(screen.getByRole("button", { name: "Comment" }));
	await waitFor(() => assert.equal(field.value, ""));
	assert.deepEqual(sent, [{ vent: 1, change: { comment: "seen it too" } }]);
});

it("shows an edit as what went and what came", async () => {
	const edit: Change = {
		vent: 1,
		n: 2,
		at: epochNow(),
		author: agent,
		comment: "",
		edits: [{ field: "text", from: "the read tool lies", to: "the read tool caches" }],
	};
	await show([vent(1, {})], 1, [edit]);
	await waitFor(() => assert.equal(document.querySelector("del")?.textContent, "lies"));
	assert.equal(document.querySelector("ins")?.textContent, "caches");
});
