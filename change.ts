// The rules of changing a vent, apart from storage: what may be asked, and what a change does to the fields.

import { invalid } from "@earendil-works/pi-roam/v1";
import type { ChangeInput, Edit, VentFields } from "./contract.ts";
import { messages } from "./messages.ts";

/** A new vent's fields. */
export function filedFields(text: string, solution: string | undefined, close: boolean): VentFields {
	return {
		text,
		status: close ? "closed-by-venter" : "open",
		duplicateOf: null,
		type: "unsorted",
		scope: "unsorted",
		solutions: solution === undefined ? [] : [solution],
	};
}

/** `now` after the venting agent added to it: it may only add a solution and close an open vent. */
export function amended(now: VentFields, { solution, close }: { solution?: string; close?: boolean }): VentFields {
	return {
		...now,
		solutions: withSolution(now.solutions, solution),
		// A decision someone else made stands: closing is only ever a step out of `open`.
		status: close === true && now.status === "open" ? "closed-by-venter" : now.status,
	};
}

/** `now` after `change` to vent `vent`; refuses a duplicate that names no other vent. */
export function changed(vent: number, now: VentFields, change: ChangeInput): VentFields {
	// Naming the original is enough to call it a duplicate.
	const status = change.status ?? (change.duplicateOf === undefined ? now.status : "duplicate");
	const duplicateOf = status === "duplicate" ? (change.duplicateOf ?? now.duplicateOf) : null;
	if (change.duplicateOf !== undefined && status !== "duplicate") {
		throw invalid("args", "vent: duplicateOf goes with status duplicate only", {
			message: messages.message("duplicateOnly"),
		});
	}
	if (status === "duplicate" && (duplicateOf === null || duplicateOf === vent)) {
		throw invalid("args", "vent: a duplicate needs duplicateOf, the number of another vent", {
			message: messages.message("needsOriginal"),
		});
	}
	return {
		text: change.text ?? now.text,
		status,
		duplicateOf,
		type: change.type ?? now.type,
		scope: change.scope ?? now.scope,
		solutions: withSolution(
			now.solutions.filter((link) => link !== change.removeSolution),
			change.addSolution,
		),
	};
}

/** What differs from `before` to `after`, field by field; a new vent's from nothing (`undefined`). */
export function editsBetween(before: VentFields | undefined, after: VentFields): Edit[] {
	const old = before === undefined ? undefined : asText(before);
	const now = asText(after);
	return FIELDS.filter((field) => (old?.[field] ?? "") !== now[field]).map((field) => ({
		field,
		from: old?.[field] ?? "",
		to: now[field],
	}));
}

const FIELDS = ["text", "status", "duplicateOf", "type", "scope", "solutions"] as const;

/** The fields as the history keeps them. */
function asText(fields: VentFields): Record<Edit["field"], string> {
	return {
		...fields,
		duplicateOf: fields.duplicateOf === null ? "" : String(fields.duplicateOf),
		solutions: fields.solutions.join("\n"),
	};
}

/** `solutions` with `link`, once. */
function withSolution(solutions: readonly string[], link: string | undefined): string[] {
	return link === undefined || solutions.includes(link) ? [...solutions] : [...solutions, link];
}
