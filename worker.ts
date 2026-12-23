// The plugin on a session's worker: the vent tools of the place in effect, each while its switch is on. `file` gives the
// one everyday tool, which only writes; `handle` gives the tools to read and work through vents (`maintainer-tools.ts`).

import { contribute, defineFacet, type Reference, withTicks } from "@earendil-works/pi-roam/v1";
import { WorkerRuntime } from "@earendil-works/pi-roam/v1/worker";
import {
	againWhen,
	type HarnessTool,
	managedPart,
	switchesTools,
	thingHarness,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { VENT_SWITCHES, VentToolsKind } from "./contract.ts";
import { MAINTAINER_DESCRIPTION, MAINTAINER_INSTRUCTIONS, maintainerTools } from "./maintainer-tools.ts";
import { ventPlugin } from "./plugin.ts";
import { ventTool } from "./vent-tool.ts";

export default defineFacet((host, self) => {
	// In an object of its own: the maintainer's tools need the worker's folder, which only a registry says.
	contribute(host, ventPlugin.id("tools-part"), (part) => {
		const runtime = part.registry(WorkerRuntime);
		thingHarness(part, VentToolsKind, (things) => {
			// The nearest place's switches decide, as for every agent tools kind.
			const nearest = things.at(-1);
			const use = nearest === undefined ? undefined : withTicks(nearest.ref, "use");
			if (nearest === undefined || use === undefined) return {};
			const off = use.disabled.value;
			const handling = !off.includes("handle");
			const guard = (tool: HarnessTool, name: Switch) => whileOn(tool, name, nearest.ref);
			return {
				...(handling ? { description: MAINTAINER_DESCRIPTION, instructions: MAINTAINER_INSTRUCTIONS } : {}),
				tools: [
					...(off.includes("file") ? [] : [guard(ventTool, "file")]),
					...(handling ? maintainerTools(runtime.value).map((tool) => guard(tool, "handle")) : []),
				],
				...managedPart(off),
				again: againWhen([use.disabled], (now) => [...now].sort().join(",")),
			};
		});
	});
	// Lets agents set the switches where a person allows it (`manage`, off in Global's).
	switchesTools(self, VentToolsKind, {
		description: MAINTAINER_DESCRIPTION,
		instructions: MAINTAINER_INSTRUCTIONS,
		names: VENT_SWITCHES,
		seed: "Vent",
	});
});

type Switch = (typeof VENT_SWITCHES)[number];

/** `tool`, refusing a call the model made just before switch `name` went off. */
function whileOn(tool: HarnessTool, name: Switch, ref: Reference<typeof VentToolsKind.contract>): HarnessTool {
	return {
		...tool,
		execute: async (args, api, context) => {
			const use = withTicks(ref, "use");
			if (use === undefined || use.disabled.value.includes(name)) {
				throw new Error(`${tool.name} is switched off here.`);
			}
			return tool.execute(args, api, context);
		},
	} as HarnessTool;
}
