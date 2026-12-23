// What a vent is, how a change to it is recorded, and the objects that serve both. Data only: every facet imports it.
//
// Two ways in, kept apart on purpose: `file` and `amend` are the everyday agent's (write-only, its own session's vents),
// `change` is the maintainer's and a person's. Nothing is ever overwritten without a `Change` that says what it was.

import {
	arr,
	bool,
	EpochMs,
	type IdOf,
	int,
	listOf,
	lit,
	method,
	nul,
	obj,
	oneOf,
	opt,
	PersonId,
	Server,
	SessionId,
	type Static,
	str,
	union,
} from "@earendil-works/pi-roam/v1";
import { ConversationKey, MANAGE, toolSwitches } from "@earendil-works/pi-roam/v1/harness";
import { ventPlugin } from "./plugin.ts";

/** A vent's number, counted up from 1 over the whole Pi. */
export const VentNumber = int({ min: 1 });

/** A vent's or a comment's text. */
export const VentText = str({ min: 1, max: 20_000 });

/** One link to what settled a vent: a path, a URL, a commit, a skill's name. One line, since the history lists them by line. */
export const Solution = str({ min: 1, max: 1_000, pattern: "^[^\\r\\n]+$" });

/**
 * Where a vent stands. `closed-by-venter` is no final state: the agent that vented says it is settled, and a maintainer
 * still has to agree.
 */
export const VentStatus = oneOf("open", "closed-by-venter", "fixed", "wont-fix", "duplicate");
export type VentStatus = Static<typeof VentStatus>;

/** The states a maintainer or a person may set: everything but the venting agent's own closing. */
export const SettableStatus = oneOf("open", "fixed", "wont-fix", "duplicate");
export type SettableStatus = Static<typeof SettableStatus>;

/** What kind of fix a vent asks for; `unsorted` until someone looked at it. */
export const VentType = oneOf("unsorted", "technical", "behaviour", "both");
export type VentType = Static<typeof VentType>;

/** How far a vent's lesson reaches; `unsorted` until someone looked at it. */
export const VentScope = oneOf("unsorted", "project", "global");
export type VentScope = Static<typeof VentScope>;

/** Who made a change, with names as they were then: a session may be renamed or removed later. */
export const Author = union([
	obj({ kind: lit("person"), person: PersonId, name: str() }),
	obj({
		kind: lit("agent"),
		session: SessionId,
		sessionName: str(),
		/** The places above the session, Global left out (`""`: right in Global). */
		project: str(),
		/** The folder it worked in (`""`: none). */
		folder: str(),
		model: str(),
		conversation: ConversationKey,
		/** The transcript entry that made the change. */
		entry: union([int(), nul()]),
	}),
]);
export type Author = Static<typeof Author>;

/** What a session's worker says of the call behind a change; the server adds the session and its names itself. */
export const CallPlace = obj({
	folder: str(),
	model: str(),
	conversation: ConversationKey,
	entry: union([int(), nul()]),
});
export type CallPlace = Static<typeof CallPlace>;

/** The parts of a vent that can change. `duplicateOf` is set exactly while the status is `duplicate`. */
export const VentFields = obj({
	text: str(),
	status: VentStatus,
	duplicateOf: union([int(), nul()]),
	type: VentType,
	scope: VentScope,
	solutions: arr(str()),
});
export type VentFields = Static<typeof VentFields>;

/** A vent as it is now. */
export const Vent = obj({
	vent: int(),
	text: str(),
	status: VentStatus,
	duplicateOf: union([int(), nul()]),
	type: VentType,
	scope: VentScope,
	solutions: arr(str()),
	/** Who filed it. */
	author: Author,
	filedAt: EpochMs,
	changedAt: EpochMs,
	/** How many changes its history holds, the filing included. */
	changes: int(),
});
export type Vent = Static<typeof Vent>;

/** One field before and after, as text: `duplicateOf` as a number or `""`, `solutions` one per line. */
export const Edit = obj({
	field: oneOf("text", "status", "duplicateOf", "type", "scope", "solutions"),
	from: str(),
	to: str(),
});
export type Edit = Static<typeof Edit>;

/** One entry of a vent's history, like a commit: never changed or removed. The first is the filing. */
export const Change = obj({
	vent: int(),
	n: int(),
	at: EpochMs,
	author: Author,
	/** `""`: none. */
	comment: str(),
	edits: arr(Edit),
});
export type Change = Static<typeof Change>;

/** What a maintainer or a person changes at once: the fields given, the others stay. */
export const ChangeInput = obj({
	comment: opt(VentText),
	text: opt(VentText),
	status: opt(SettableStatus),
	duplicateOf: opt(VentNumber),
	type: opt(VentType),
	scope: opt(VentScope),
	addSolution: opt(Solution),
	removeSolution: opt(Solution),
});
export type ChangeInput = Static<typeof ChangeInput>;

/** All vents of the Pi. Held by its owners and by sessions' workers; who calls is taken from the link, never from input. */
export const Vents = ventPlugin.remote("vents", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	state: { vents: listOf(Vent) },
	methods: {
		/** Files a vent, already closed by the venter with `close`. `from`: an agent's call, required of one. */
		file: method(
			obj({ text: VentText, solution: opt(Solution), close: opt(bool()), from: opt(CallPlace) }),
			obj({ vent: int() }),
		),
		/** Adds to a vent of the calling agent's own session. Answers nothing of the vent. */
		amend: method(
			obj({
				vent: VentNumber,
				comment: opt(VentText),
				solution: opt(Solution),
				close: opt(bool()),
				from: CallPlace,
			}),
		),
		/** Changes any vent, as a person or a maintaining agent. */
		change: method(obj({ vent: VentNumber, change: ChangeInput, from: opt(CallPlace) }), Vent),
		/** Every vent, newest first. */
		list: method(obj({}), arr(Vent)),
		/** One vent's history, or every vent's, oldest first. */
		history: method(obj({ vent: opt(VentNumber) }), arr(Change)),
	},
});

/** One vent's history, live. */
export const VentHistory = ventPlugin.remote("history", {
	version: 1,
	params: { vent: int() },
	hostAddress: () => Server(),
	admission: obj({}),
	state: { changes: listOf(Change) },
	methods: {},
});

/** The switches: `file` gives agents the `vent` tool, `handle` the tools to read and work through vents. */
export const VENT_SWITCHES = ["file", "handle"] as const;

/** The vent tools of a place, one per place: Global's has filing on and handling off, so everyday agents only write. */
export const VentToolsKind = ventPlugin.thing("tools", {
	...toolSwitches(VENT_SWITCHES, "Vent"),
	seed: { name: "Vent", input: { disabled: ["handle", MANAGE] } },
});
export type VentToolsId = IdOf<typeof VentToolsKind>;

/** The app where people read and work through vents. */
export const VentsApp = ventPlugin.app("vents");
