// Another session's transcript, read from its worker's store file on this machine. Asking the session itself would start
// its worker, with every MCP server it has; the file can be read while the session sleeps.
//
// The table and record shapes below are Durable's own, not an API: this file is the only one that knows them, and
// `test/worker.test.ts` reads a real session through it, so a Pi Roam update that changes them fails there.

import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import type { EntryRecord } from "@earendil-works/pi-roam/v1/worker";

/** Durable's entries, one JSON record per row. */
const ENTRIES = '"pi.harness.durable:entries"';

/** The longest text a digest keeps of one part, in characters. */
const PART_MAX = 4_000;

/** An entry as a maintainer reads it. */
export type DigestEntry = { readonly entry: number; readonly role: string; readonly text: string };

/** The worker that reads: its session and its own directory, beside which every other session has one named by its id. */
export type Reader = { readonly session: SessionId; readonly dir: string };

/** Which conversation of which session is read, and by whom. */
export type TranscriptOf = {
	readonly reader: Reader;
	readonly session: SessionId;
	readonly conversation: ConversationKey;
};

/** The entries around `entry`: up to `before` ones ending with it, and `after` ones behind it, oldest first. */
export function entriesAround(
	of: TranscriptOf,
	entry: number,
	{ before, after }: { readonly before: number; readonly after: number },
): DigestEntry[] {
	return reading(of, (db) => {
		const conversation = Number(of.conversation);
		const upTo = db
			.prepare(`SELECT record FROM ${ENTRIES} WHERE conversation_id = ? AND id <= ? ORDER BY id DESC LIMIT ?`)
			.all(conversation, entry, before + 1)
			.reverse();
		const behind = db
			.prepare(`SELECT record FROM ${ENTRIES} WHERE conversation_id = ? AND id > ? ORDER BY id LIMIT ?`)
			.all(conversation, entry, after);
		return [...upTo, ...behind].map(recordOf).map(digest);
	});
}

/** The whole conversation as JSON Lines, every record as it is stored. */
export function wholeTranscript(of: TranscriptOf): string {
	return reading(of, (db) =>
		db
			.prepare(`SELECT record FROM ${ENTRIES} WHERE conversation_id = ? ORDER BY id`)
			.all(Number(of.conversation))
			.map((row) => `${String(row.record)}\n`)
			.join(""),
	);
}

/** Runs `read` on the session's store, opened read-only: a running session keeps writing meanwhile. */
function reading<T>({ reader, session }: TranscriptOf, read: (db: DatabaseSync) => T): T {
	const dir = session === reader.session ? reader.dir : join(dirname(reader.dir), session);
	const file = join(dir, "store.sqlite");
	if (!existsSync(file)) throw new Error(`The transcript of session ${session} is not on this machine (any more).`);
	const db = new DatabaseSync(file, { readOnly: true });
	try {
		return read(db);
	} finally {
		db.close();
	}
}

function recordOf(row: Record<string, unknown>): EntryRecord {
	return JSON.parse(String(row.record)) as EntryRecord;
}

/** `record` as text: what was said and thought, the tools called with their arguments, and what they answered. */
function digest(record: EntryRecord): DigestEntry {
	const said = (record.model ?? []).map((message) => ({
		role: message.role === "toolResult" ? `tool ${message.toolName}` : message.role,
		text:
			typeof message.content === "string"
				? cut(message.content)
				: message.content.map((part) => cut(partText(part))).join("\n"),
	}));
	return {
		entry: Number(record.id),
		// An entry without messages is bookkeeping (a compaction, a reset): its kind says what it was.
		role: said[0]?.role ?? record.kind,
		text: said.map(({ text }) => text).join("\n"),
	};
}

/** Any part of a message, of whichever role. */
type Part = Exclude<NonNullable<EntryRecord["model"]>[number]["content"], string>[number];

function partText(part: Part): string {
	switch (part.type) {
		case "text":
			return part.text;
		case "thinking":
			return `[thinking] ${part.thinking}`;
		case "toolCall":
			return `[calls ${part.name}] ${JSON.stringify(part.arguments)}`;
		default:
			return `[${part.type}]`;
	}
}

/** `text` up to `PART_MAX`, saying how much is missing; the export has all of it. */
function cut(text: string): string {
	return text.length <= PART_MAX
		? text
		: `${text.slice(0, PART_MAX)}\n[… ${text.length - PART_MAX} more characters, whole in export({ vent })]`;
}
