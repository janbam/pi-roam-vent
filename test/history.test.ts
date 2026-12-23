// The promises of the store: the history alone accounts for every vent, nothing is lost, and what may not happen is
// refused without a trace.

import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { type Ctx, BACKGROUND_CONTEXT as context, type PiRoamPrincipal, until } from "@earendil-works/pi-roam/v1";
import {
	owner,
	type PagePerson,
	person,
	type TestServer,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { type Change, type ChangeInput, type Vent, VentHistory, Vents } from "../contract.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

let t: TestServer;
let jan: PagePerson;
beforeEach(async () => {
	t = await testServer({ plugins: [ROOT] }, context);
	jan = await owner(t, context);
});
afterEach(() => t?.close(context));

const as = async <T>(who: PagePerson, fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>) =>
	(await t.client(who, context)).root(fn, context);
const file = (text: string) => as(jan, async (ctx) => (await ctx.get(Vents, {})).file({ text }, ctx));
const change = (vent: number, asked: ChangeInput) =>
	as(jan, async (ctx) => (await ctx.get(Vents, {})).change({ vent, change: asked }, ctx));
const list = () => as(jan, async (ctx) => (await ctx.get(Vents, {})).list({}, ctx));
const history = (vent: number) => as(jan, async (ctx) => (await ctx.get(Vents, {})).history({ vent }, ctx));

/** A vent's fields rebuilt from its history, checking on the way that each edit starts where the last one ended. */
function replayed(changes: readonly Change[]): Record<string, string> {
	const fields: Record<string, string> = {};
	for (const { edits } of changes) {
		for (const { field, from, to } of edits) {
			assert.equal(from, fields[field] ?? "", `${field} continues from the change before`);
			fields[field] = to;
		}
	}
	return fields;
}

/** The same fields as the vent's row says them. */
function shown(vent: Vent): Record<string, string> {
	return {
		text: vent.text,
		status: vent.status,
		duplicateOf: vent.duplicateOf === null ? "" : String(vent.duplicateOf),
		type: vent.type,
		scope: vent.scope,
		solutions: vent.solutions.join("\n"),
	};
}

it("rebuilds every vent from its history alone", async () => {
	await file("first");
	await file("first, again");
	await change(1, { text: "first, said better", addSolution: "a.md" });
	await change(1, { addSolution: "b.md", removeSolution: "a.md", type: "both" });
	await change(1, { status: "fixed" });
	await change(1, { status: "open", comment: "it came back" });
	await change(2, { duplicateOf: 1 });
	await change(2, { status: "open" });
	for (const vent of await list()) {
		const changes = await history(vent.vent);
		assert.equal(changes.length, vent.changes);
		assert.deepEqual({ duplicateOf: "", solutions: "", ...replayed(changes) }, shown(vent));
	}
});

it("keeps both of two changes made at once", async () => {
	await file("busy");
	await Promise.all([change(1, { addSolution: "a.md" }), change(1, { addSolution: "b.md" })]);
	const [vent] = await list();
	assert.deepEqual([...vent!.solutions].sort(), ["a.md", "b.md"]);
	assert.deepEqual(
		(await history(1)).map(({ n }) => n),
		[1, 2, 3],
	);
});

it("refuses a duplicate of nothing, of itself or of a vent that isn't there, and a change of nothing", async () => {
	await file("one");
	await assert.rejects(change(1, { status: "duplicate" }), /duplicateOf/);
	await assert.rejects(change(1, { duplicateOf: 1 }), /another vent/);
	await assert.rejects(change(1, { duplicateOf: 7 }), /no vent #7/);
	await assert.rejects(change(1, { status: "open" }), /nothing changes/);
	assert.equal((await history(1)).length, 1);
});

it("is for the Pi's owners: another person holds none of it", async () => {
	await file("private grumbling");
	const guest = await person(t, { name: "Guest" }, context);
	await assert.rejects(as(guest, async (ctx) => (await ctx.get(Vents, {})).list({}, ctx)));
});

it("shows the page every vent and change as they are made", async () => {
	await file("first");
	await as(jan, async (ctx) => {
		const vents = await ctx.get(Vents, {});
		const { changes } = await ctx.get(VentHistory, { vent: 1 });
		await until(vents.vents, ({ rows }) => rows.length === 1, within("the first vent", ctx));
		await vents.file({ text: "second" }, ctx);
		await vents.change({ vent: 1, change: { status: "fixed", comment: "done" } }, ctx);
		const { rows } = await until(vents.vents, (now) => now.rows[1]?.status === "fixed", within("the change", ctx));
		assert.deepEqual(rows, await vents.list({}, ctx), "the live list is the list, whole and in its order");
		const live = await until(changes, (now) => now.rows.length === 2, within("the history", ctx));
		assert.deepEqual(live.rows, await vents.history({ vent: 1 }, ctx));
	});
	assert.deepEqual(t.errors, []);
});
