// The plugin on the server: the store, the objects over it, and the switches. Who changes something is decided here from
// the link, never from an argument: a person by their sign-in, an agent by the session its worker belongs to.

import {
	type AdmitSelf,
	allow,
	type Ctx,
	constant,
	defineFacet,
	forbidden,
	Locate,
	NOT_ASKED,
	type PiRoamPrincipal,
	type SessionId,
} from "@earendil-works/pi-roam/v1";
import { switchesValue } from "@earendil-works/pi-roam/v1/harness";
import { admitOwner, People } from "@earendil-works/pi-roam/v1/server";
import { serveToolSwitches } from "@earendil-works/pi-roam/v1/server/harness";
import { type Author, type CallPlace, VENT_SWITCHES, VentHistory, Vents, VentToolsKind } from "./contract.ts";
import { ventPlugin } from "./plugin.ts";
import { serveStore, VentStore } from "./store.ts";

/** The switches of each place's vent tools. */
const VentSwitches = ventPlugin.thingValue(VentToolsKind, "switches", switchesValue(VENT_SWITCHES));

export default defineFacet((host) => {
	serveStore(host);
	serveToolSwitches(host, VentToolsKind, VENT_SWITCHES, VentSwitches);
	host.serve(
		Vents,
		(_params, principal, _admitted, self) => {
			const store = self.get(VentStore, {});
			return {
				vents: self.list("vents", [[store.vents.all, {}]]).value,
				file: async ({ from, close, ...vent }, ctx) =>
					store.file({ ...vent, close: close === true, author: await authorOf(principal, from, ctx) }, ctx),
				amend: async ({ from, close, ...more }, ctx) => {
					// Only agents have a session of their own whose vents these are; people use `change`.
					if (principal.kind !== "worker") throw forbidden("vent: only an agent adds to its own vents");
					await store.amend({ ...more, close: close === true, author: await authorOf(principal, from, ctx) }, ctx);
					return null;
				},
				change: async ({ vent, change, from }, ctx) =>
					store.change({ vent, change, author: await authorOf(principal, from, ctx) }, ctx),
				list: (_args, ctx) => store.list({}, ctx),
				history: (args, ctx) => store.history(args, ctx),
			};
		},
		{ admit: ownersAndWorkers },
	);
	host.serve(
		VentHistory,
		({ vent }, _principal, _admitted, self) => ({
			changes: self.list("changes", [[self.get(VentStore, {}).changes.ofVent, { vent }]]).value,
		}),
		{ admit: ownersAndWorkers },
	);
});

/**
 * The Pi's owners, and every session's worker. Whether a session's agents may read vents is the `handle` switch's, which
 * the worker facet holds the tools to: a worker runs the plugin's own code, the agent never reaches this object itself.
 */
function ownersAndWorkers(params: unknown, principal: PiRoamPrincipal, self: AdmitSelf) {
	return principal.kind === "worker" ? constant(allow({})) : admitOwner(params, principal, self);
}

/** Who `principal` is, for the history. `from` is what only an agent's worker knows of its call. */
async function authorOf(
	principal: PiRoamPrincipal,
	from: CallPlace | undefined,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<Author> {
	if (principal.kind === "person") {
		const person = await (await ctx.get(People, {})).named({ person: principal.person }, ctx);
		return { kind: "person", person: principal.person, name: person?.name ?? "" };
	}
	if (principal.kind === "worker" && from !== undefined) {
		return { kind: "agent", session: principal.session, ...(await placeOf(principal.session, ctx)), ...from };
	}
	throw forbidden("vent: only people and sessions' agents write vents");
}

/** Session `session`'s name and the places above it, as they are called now. */
async function placeOf(
	session: SessionId,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<{ readonly sessionName: string; readonly project: string }> {
	const { located } = await ctx.get(Locate, { ...NOT_ASKED, workspace: session });
	const path = located.value.kind === "ready" ? located.value.path : [];
	return {
		sessionName: path.at(-1)?.name ?? "",
		// Global is above everything, so naming it says nothing.
		project: path
			.slice(1, -1)
			.map((place) => place.name)
			.join(" / "),
	};
}
