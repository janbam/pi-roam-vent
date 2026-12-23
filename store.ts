// Where vents and their histories are kept. A vent's row and the change that explains it are written in one transaction,
// so the history always accounts for what the row says. Nothing here deletes, and a change row is written once.

import {
	arr,
	bool,
	EpochMs,
	epochNow,
	eq,
	type FacetHost,
	forbidden,
	int,
	invalid,
	json,
	method,
	nul,
	obj,
	opt,
	type PiRoamPrincipal,
	queries,
	query,
	str,
	type Tx,
	union,
} from "@earendil-works/pi-roam/v1";
import { amended, changed, editsBetween, filedFields } from "./change.ts";
import {
	Author,
	Change,
	ChangeInput,
	Edit,
	Vent,
	type VentFields,
	type VentScope,
	type VentStatus,
	type VentType,
} from "./contract.ts";
import { messages } from "./messages.ts";
import { ventPlugin } from "./plugin.ts";

const None = obj({});

/** Every vent and change, and the only ways to write them. `author` is whoever the server found the caller to be. */
export const VentStore = ventPlugin.local("store", {
	version: 1,
	params: {},
	members: {
		vents: queries(Vent, { all: None }),
		changes: queries(Change, { ofVent: obj({ vent: int() }) }),
		file: method(obj({ text: str(), solution: opt(str()), close: bool(), author: Author }), obj({ vent: int() })),
		/** The venting session's own additions; refused to every other session. */
		amend: method(obj({ vent: int(), comment: opt(str()), solution: opt(str()), close: bool(), author: Author })),
		/** A maintainer's or a person's change; an agent never settles a vent of its own session. */
		change: method(obj({ vent: int(), change: ChangeInput, author: Author }), Vent),
		list: method(None, arr(Vent)),
		history: method(obj({ vent: opt(int()) }), arr(Change)),
	},
});

/** A vent as it is now. */
const VentTable = ventPlugin.table("vents", {
	version: 1,
	columns: {
		vent: int(),
		text: str(),
		status: str<VentStatus>(),
		duplicateOf: json(union([int(), nul()]), { version: 1 }),
		type: str<VentType>(),
		scope: str<VentScope>(),
		solutions: json(arr(str()), { version: 1 }),
		author: json(Author, { version: 1 }),
		filedAt: EpochMs,
		changedAt: EpochMs,
		changes: int(),
	},
	key: ["vent"],
});

/** Every column of it, by name: a name the table lacks is a failed statement, which stops the whole Pi's store. */
const VENT_COLUMNS = [
	"vent",
	"text",
	"status",
	"duplicateOf",
	"type",
	"scope",
	"solutions",
	"author",
	"filedAt",
	"changedAt",
	"changes",
] as const satisfies readonly (keyof Vent)[];

/** A vent's history, one row per change. */
const ChangeTable = ventPlugin.table("changes", {
	version: 1,
	columns: {
		vent: int(),
		n: int(),
		at: EpochMs,
		author: json(Author, { version: 1 }),
		comment: str(),
		edits: json(arr(Edit), { version: 1 }),
	},
	key: ["vent", "n"],
});

/** Serves `VentStore` on `host`. */
export function serveStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(VentStore, (_params, self) => {
		const vents = self.table(VentTable);
		const changes = self.table(ChangeTable);

		/** Vent `vent`'s row, refused when there is none. */
		const rowOf = async (tx: Tx, vent: number) => {
			const row = await tx.get(vents, { vent });
			if (row === undefined) {
				throw invalid("args", `vent: there is no vent #${vent}`, { message: messages.message("noVent", vent) });
			}
			return row;
		};

		/** Writes `row` with its fields now `after`, and the change that explains it. A change of nothing is refused. */
		const record = (tx: Tx, row: Vent, after: VentFields, comment: string, author: Author): Vent => {
			const edits = editsBetween(row, after);
			if (edits.length === 0 && comment === "") {
				throw invalid("args", `vent: nothing changes on #${row.vent}`, { message: messages.message("noChange") });
			}
			const at = epochNow();
			const next: Vent = { ...row, ...after, changedAt: at, changes: row.changes + 1 };
			tx.put(vents, next);
			tx.put(changes, { vent: row.vent, n: next.changes, at, author, comment, edits });
			return next;
		};

		return {
			// By the key, whole: the page filters what it holds.
			vents: self.queries(
				vents,
				{ map: (row): Vent => ({ ...row }), reads: VENT_COLUMNS },
				{ all: (_args: Record<never, never>) => query(VentTable).orderBy((row) => row.vent, "desc") },
			),
			// A key prefix, in its order.
			changes: self.queries(
				changes,
				{ map: (row): Change => ({ ...row }), reads: ["vent", "n", "at", "author", "comment", "edits"] },
				{
					ofVent: ({ vent }: { vent: number }) =>
						query(ChangeTable)
							.where((row) => eq(row.vent, vent))
							.orderBy((row) => row.n, "asc"),
				},
			),
			file: ({ text, solution, close, author }, ctx) =>
				self.tx(async (tx) => {
					// Numbers are never reused, since no vent is ever deleted.
					let last = 0;
					for await (const row of tx.rows(
						vents,
						query(VentTable).orderBy((r) => r.vent, "desc"),
					)) {
						last = row.vent;
						break;
					}
					const vent = last + 1;
					const at = epochNow();
					const fields = filedFields(text, solution, close);
					tx.put(vents, { vent, ...fields, author, filedAt: at, changedAt: at, changes: 1 });
					// The filing is the first change, so the history alone can rebuild the vent.
					tx.put(changes, { vent, n: 1, at, author, comment: "", edits: editsBetween(undefined, fields) });
					return { vent };
				}, ctx),
			amend: ({ vent, comment, solution, close, author }, ctx) =>
				self.tx(async (tx) => {
					const row = await rowOf(tx, vent);
					// The everyday tool reaches only what its own session filed, so it can't be used to probe the others.
					if (!sameSession(row.author, author)) {
						throw forbidden(`vent: #${vent} is not a vent of this session`);
					}
					record(tx, row, amended(row, { solution, close }), comment ?? "", author);
					return null;
				}, ctx),
			change: ({ vent, change, author }, ctx) =>
				self.tx(async (tx) => {
					const row = await rowOf(tx, vent);
					const after = changed(vent, row, change);
					if (after.duplicateOf !== null) await rowOf(tx, after.duplicateOf);
					// Four eyes: whoever vented doesn't also decide that it is settled. People may always.
					if (after.status !== row.status && after.status !== "open" && sameSession(row.author, author)) {
						throw forbidden(`vent: #${vent} was filed in this session; another session or a person settles it`);
					}
					return record(tx, row, after, change.comment ?? "", author);
				}, ctx),
			list: (_args, ctx) =>
				self.tx(async (tx) => {
					const found: Vent[] = [];
					for await (const row of tx.rows(
						vents,
						query(VentTable).orderBy((r) => r.vent, "desc"),
					)) {
						found.push({ ...row });
					}
					return found;
				}, ctx),
			history: ({ vent }, ctx) =>
				self.tx(async (tx) => {
					const all = query(ChangeTable);
					const asked = vent === undefined ? all : all.where((row) => eq(row.vent, vent));
					const found: Change[] = [];
					for await (const row of tx.rows(changes, asked)) found.push({ ...row });
					return found.sort((a, b) => a.vent - b.vent || a.n - b.n);
				}, ctx),
		};
	});
}

/** Whether both are agents of one session. */
function sameSession(one: Author, other: Author): boolean {
	return one.kind === "agent" && other.kind === "agent" && one.session === other.session;
}
