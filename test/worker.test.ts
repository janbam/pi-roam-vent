// Venting and handling vents as agents do it, through real session workers: what the everyday tool says and refuses, that
// handling is a switch away, and that the way back to the transcript holds against a real session's store.

import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { type Ctx, BACKGROUND_CONTEXT as context, type PiRoamPrincipal, until } from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import type { Location } from "@earendil-works/pi-roam/v1/harness";
import { makeThing, OneThing, PI_ROAM_CODE, Things } from "@earendil-works/pi-roam/v1/server";
import {
	owner,
	TEST_MODEL_PROVIDER,
	type TestHarness,
	type TestServer,
	testHarness,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText, fauxToolCall } from "@earendil-works/pi-roam/v1/worker";
import { type Change, type Vent, Vents, VentToolsKind } from "../contract.ts";
import { VENT_TOOL } from "../plugin.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
/** Gives the agent its machine, so a tool has somewhere to write a file. */
const ENVIRONMENTS = join(PI_ROAM_CODE.plugins, "environments");

let t: TestServer;
let h: TestHarness;
beforeEach(async () => {
	t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER] }, context);
	const machine = await t.host.root(async (ctx) => {
		const { thing } = await ctx.get(OneThing, { kind: ThisDevice.name });
		return until(thing, (id) => id !== "", within("this device", ctx));
	}, context);
	const location = { machine: machine as MachineId, folder: t.home as Location["folder"] };
	h = await testHarness(t, { plugins: [ROOT, ENVIRONMENTS], location }, context);
});
afterEach(async () => {
	try {
		await h?.close(context);
	} finally {
		await t?.close(context);
	}
});

/** Lets the model make one call of `tool` and gives back what it read as the answer. */
async function call(tool: string, args: Record<string, unknown>): Promise<string> {
	h.respond([
		fauxAssistantMessage([fauxToolCall(tool, args as never)], { stopReason: "toolUse" }),
		fauxAssistantMessage([fauxText("Done.")]),
	]);
	assert.equal((await h.ask("Go.", context)).status, "done");
	return h.results().at(-1)!.text;
}

/** The prompt sections of the latest request, as the model got them. */
function prompt(): string {
	const sections = [...h.sections()].flat().join("\n");
	assert.match(sections, /codemode/, "the sections are there to look at");
	return sections;
}

/** Runs `code` as the agent's script and gives back the JSON it returned. */
async function script<T>(code: string): Promise<T> {
	const text = await call("codemode", { code });
	const at = text.search(/[[{]/);
	assert.notEqual(at, -1, text);
	return JSON.parse(text.slice(at)) as T;
}

/** Runs `fn` on the vents as the Pi's owner. */
async function asOwner<T>(fn: (vents: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> {
	const jan = await owner(t, context);
	return (await t.client(jan, context)).root(fn, context);
}

/** Every vent as the owner sees it. */
const vents = () => asOwner(async (ctx) => (await ctx.get(Vents, {})).list({}, ctx));

/** Switches handling on in the session, as a person does with Override here. */
async function handle(): Promise<void> {
	const jan = await owner(t, context);
	const tool = await t.host.root(
		async (ctx) =>
			makeThing(
				await ctx.get(Things, {}),
				VentToolsKind,
				{
					workspace: h.workspace,
					name: "Vent",
					input: { disabled: ["manage"] },
					by: { kind: "person", person: jan.person },
				},
				ctx,
			),
		context,
	);
	await h.held(tool.thing, () => true, context);
}

describe("everyday venting", () => {
	it("answers a number only, and records where it happened", async () => {
		assert.equal(await call(VENT_TOOL, { text: "gh pr edit fails again" }), "Saved as #1.");
		const [vent] = await vents();
		assert.equal(vent?.text, "gh pr edit fails again");
		assert.equal(vent.status, "open");
		assert.ok(vent.author.kind === "agent");
		assert.equal(vent.author.session, h.workspace);
		assert.notEqual(vent.author.model, "");
		assert.notEqual(vent.author.entry, null);
		assert.equal(vent.author.folder, t.home);
	});

	it("closes its own vent for a maintainer to check, with the knack linked", async () => {
		await call(VENT_TOOL, { text: "pnpm exec rewired node_modules" });
		const answer = await call(VENT_TOOL, { vent: 1, solution: "~/work/knacks/knack-node", close: true });
		assert.equal(answer, "Added to #1.");
		const [vent] = await vents();
		assert.equal(vent?.status, "closed-by-venter");
		assert.deepEqual(vent.solutions, ["~/work/knacks/knack-node"]);
	});

	it("neither shows nor touches a vent from elsewhere", async () => {
		await asOwner(async (ctx) => (await ctx.get(Vents, {})).file({ text: "a secret grievance" }, ctx));
		const answer = await call(VENT_TOOL, { vent: 1, text: "me too" });
		assert.match(answer, /not a vent of this session/);
		assert.doesNotMatch(answer, /secret/);
		assert.equal((await vents())[0]?.changes, 1);
	});

	it("leaves no trace of the handling tools", async () => {
		await call(VENT_TOOL, { text: "x" });
		assert.doesNotMatch(prompt(), /janbam__vent/);
		assert.match(
			await call("codemode", { code: "return await tools.janbam__vent__tools__list({})" }),
			/janbam__vent/,
		);
		assert.doesNotMatch(h.results().at(-1)!.text, /"vent":1/);
	});
});

describe("a session that handles vents", () => {
	it("reads, sorts and settles a vent, each step in the history", async () => {
		await asOwner(async (ctx) => (await ctx.get(Vents, {})).file({ text: "uberview has no Dart" }, ctx));
		await handle();
		const vent = await script<Vent>(
			"const [v] = await tools.janbam__vent__tools__list({});" +
				'await tools.janbam__vent__tools__change({ vent: v.vent, change: { type: "technical", scope: "global" } });' +
				'return await tools.janbam__vent__tools__change({ vent: v.vent, change: { status: "fixed", addSolution: "uberview@abc123", comment: "added a Dart grammar" } });',
		);
		assert.deepEqual([vent.status, vent.type, vent.scope, vent.changes], ["fixed", "technical", "global", 3]);
		assert.match(prompt(), /janbam__vent/, "the namespace is announced here, and only here");
		const history = await script<Change[]>("return await tools.janbam__vent__tools__history({ vent: 1 })");
		assert.deepEqual(
			history.map((change) => [change.n, change.author.kind, change.comment]),
			[
				[1, "person", ""],
				[2, "agent", ""],
				[3, "agent", "added a Dart grammar"],
			],
		);
	});

	it("can't settle what it vented itself, but may sort it", async () => {
		await call(VENT_TOOL, { text: "mine" });
		await handle();
		const refused = await call("codemode", {
			code: 'return await tools.janbam__vent__tools__change({ vent: 1, change: { status: "wont-fix" } })',
		});
		assert.match(refused, /another session or a person settles it/);
		const sorted = await script<Vent>(
			'return await tools.janbam__vent__tools__change({ vent: 1, change: { type: "behaviour" } })',
		);
		assert.deepEqual([sorted.status, sorted.type], ["open", "behaviour"]);
	});

	it("goes back to the moment of the vent, around it and whole", async () => {
		await call(VENT_TOOL, { text: "the read tool lies" });
		await handle();
		const around = await script<{ entry: number; role: string; text: string }[]>(
			"return await tools.janbam__vent__tools__transcript({ vent: 1, before: 2, after: 1 })",
		);
		assert.deepEqual(
			around.map((entry) => entry.role),
			["user", "system", "assistant", `tool ${VENT_TOOL}`],
		);
		assert.match(around[2]!.text, /\[calls vent\].*the read tool lies/);
		assert.match(around[3]!.text, /Saved as #1/);

		const { path } = await script<{ path: string }>("return await tools.janbam__vent__tools__export({ vent: 1 })");
		const lines = (await readFile(path, "utf8")).trimEnd().split("\n");
		await rm(path);
		assert.ok(lines.length > 3);
		assert.ok(lines.every((line) => typeof JSON.parse(line).kind === "string"));
	});

	it("exports every vent with its history for bash", async () => {
		await call(VENT_TOOL, { text: "one" });
		await call(VENT_TOOL, { text: "two" });
		await handle();
		const { path } = await script<{ path: string }>("return await tools.janbam__vent__tools__export({})");
		const rows = (await readFile(path, "utf8"))
			.trimEnd()
			.split("\n")
			.map((line) => JSON.parse(line) as Vent & { history: Change[] });
		await rm(path);
		assert.deepEqual(
			rows.map((row) => [row.vent, row.text, row.history.length]),
			[
				[2, "two", 1],
				[1, "one", 1],
			],
		);
	});
});
