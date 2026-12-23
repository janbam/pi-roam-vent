// The everyday tool: write-only, so venting never pulls an agent away from its task. It answers a number and nothing
// about any other vent, not even that similar ones exist.

import { bool, described, obj, opt } from "@earendil-works/pi-roam/v1";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import { defineTool } from "@earendil-works/pi-roam/v1/worker/harness";
import { callPlace } from "./call-place.ts";
import { Solution, VentNumber, Vents, VentText } from "./contract.ts";
import { VENT_TOOL } from "./plugin.ts";

/** `vent`: the model's alone, since a vent is filed at the moment of friction, not from a script. */
export const ventTool = defineTool({
	name: VENT_TOOL,
	direct: true,
	callers: ["model"],
	description:
		"Vent and forget: note friction with tools, docs, instructions or your own habits when it happens, then carry on " +
		"with your task. Small and one-off things count. Say what happened, and your workaround if you found one. " +
		"Someone else reads it later. If you settled it yourself or recorded a knack, link that as `solution`.",
	parameters: obj({
		text: opt(described(VentText, "What happened; with `vent`, a comment on it")),
		vent: opt(described(VentNumber, "Number of a vent from this session, to add to it instead of filing a new one")),
		solution: opt(described(Solution, "Path, URL or commit of the fix or knack")),
		close: opt(described(bool(), "true: settled, as far as you can tell")),
	}),
	execute: async ({ text, vent, solution, close }, api, context) => {
		const from = await callPlace(api, context);
		if (vent !== undefined) {
			await chord(
				async (ctx) => (await ctx.get(Vents, {})).amend({ vent, comment: text, solution, close, from }, ctx),
				context,
			);
			return said(`Added to #${vent}.`);
		}
		if (text === undefined) throw new Error("A new vent needs `text`.");
		const filed = await chord(
			async (ctx) => (await ctx.get(Vents, {})).file({ text, solution, close, from }, ctx),
			context,
		);
		return said(`Saved as #${filed.vent}.`);
	},
});

/** A tool result of plain text. */
function said(text: string) {
	return { output: [{ type: "text" as const, text }] };
}
