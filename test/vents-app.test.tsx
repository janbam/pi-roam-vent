// The Vents app in a browser: filtering, precise change payloads, draft recovery and displayed history.

import assert from "node:assert/strict";
import { it } from "node:test";
import { invalid } from "@earendil-works/pi-roam/v1";
import { type ComponentPage, componentPage } from "@earendil-works/pi-roam/v1/testing/component";
import { waitFor } from "@testing-library/dom";
import { useState } from "react";
import { Vents } from "../contract.ts";
import { type Shown, VentsAppView } from "../vents-app.tsx";
import { seedVents } from "./vents-app.node.ts";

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

/** The owner can see and edit all vents, including filings from agents. */
async function open(): Promise<ComponentPage> {
	return componentPage({ as: "owner", builtIns: ["things", "transcript", "mentions", "preferences"] });
}

/** The change requests actually sent by the app. */
function sent(page: ComponentPage): readonly unknown[] {
	return page.calls.log.flatMap(({ contract, method, args }) =>
		contract === Vents.name && method === "change" ? args : [],
	);
}

it("lists what needs a look, a venter's own closing included, and finds the rest", async () => {
	const page = await open();
	const [original] = await seedVents(page.person, [{ text: "vent 1" }]);
	assert.ok(original);
	await seedVents(page.person, [
		{ text: "vent 2", close: true },
		{ text: "gh was too old", change: { status: "fixed" } },
		{ text: "vent 4", change: { duplicateOf: original } },
	]);
	page.render(<App start="list" />);
	await page.loaded();
	const { screen, user } = page;
	screen.getByText("vent 1");
	assert.ok(screen.queryByText("vent 2") !== null, "closed by its venter: still to check");
	assert.ok(screen.queryByText("gh was too old") === null);
	await user.click(screen.getByRole("button", { name: "All" }));
	await user.type(screen.getByRole("textbox", { name: "Search vents" }), "old GH");
	await screen.findByText("gh was too old");
	assert.ok(screen.queryByText("vent 1") === null);
});

it("sends only what was changed", async () => {
	const page = await open();
	const [vent, other] = await seedVents(page.person, [{ text: "first vent" }, { text: "same issue" }]);
	assert.ok(vent && other);
	page.render(<App start={vent} />);
	const { screen, user } = page;
	await user.click(await screen.findByRole("button", { name: "Technical" }));
	await page.loaded();
	await user.type(screen.getByRole("textbox", { name: "Repeats vent number" }), String(other));
	await user.click(screen.getByRole("button", { name: "Mark as duplicate" }));
	await page.loaded();
	assert.deepEqual(sent(page), [
		{ vent, change: { type: "technical" } },
		{ vent, change: { duplicateOf: other } },
	]);
});

it("keeps a comment that was refused, and clears one that was written", async () => {
	const page = await open();
	const [vent] = await seedVents(page.person, [{ text: "first vent" }]);
	assert.ok(vent);
	page.calls.refuse(Vents, "change", invalid("args", "vent: refused"));
	page.render(<App start={vent} />);
	const { screen, user } = page;
	const field = await screen.findByRole<HTMLTextAreaElement>("textbox", { name: "Comment" });
	await user.type(field, "seen it too");
	await user.click(screen.getByRole("button", { name: "Comment" }));
	await waitFor(() => assert.ok(document.querySelector("[data-error-line]") !== null));
	assert.equal(field.value, "seen it too");
	await user.click(screen.getByRole("button", { name: "Comment" }));
	await waitFor(() => assert.equal(field.value, ""));
	assert.deepEqual(
		sent(page),
		Array.from({ length: 2 }, () => ({ vent, change: { comment: "seen it too" } })),
	);
});

it("shows an edit as what went and what came", async () => {
	const page = await open();
	const [vent] = await seedVents(page.person, [
		{ text: "the read tool lies", change: { text: "the read tool caches" } },
	]);
	assert.ok(vent);
	page.render(<App start={vent} />);
	await page.loaded();
	assert.equal(document.querySelector("del")?.textContent, "lies");
	assert.equal(document.querySelector("ins")?.textContent, "caches");
});
