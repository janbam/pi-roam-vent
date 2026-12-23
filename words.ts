// The fields' values and authors in the reader's words.

import { formatTime } from "@earendil-works/pi-roam/v1";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { useMemo } from "react";
import type { Author, Edit, VentScope, VentStatus, VentType } from "./contract.ts";
import { messages } from "./messages.ts";

/** Each value's message. */
const STATUS = {
	open: "statusOpen",
	"closed-by-venter": "statusClosedByVenter",
	fixed: "statusFixed",
	"wont-fix": "statusWontFix",
	duplicate: "statusDuplicate",
} as const satisfies Record<VentStatus, string>;
const TYPE = {
	unsorted: "unsorted",
	technical: "typeTechnical",
	behaviour: "typeBehaviour",
	both: "typeBoth",
} as const satisfies Record<VentType, string>;
const SCOPE = {
	unsorted: "unsorted",
	project: "scopeProject",
	global: "scopeGlobal",
} as const satisfies Record<VentScope, string>;
const FIELD = {
	text: "text",
	status: "status",
	duplicateOf: "original",
	type: "type",
	scope: "scope",
	solutions: "solutions",
} as const satisfies Record<Edit["field"], string>;

/** What the values are called, in the reader's language. */
export function useWords() {
	const { t } = useMessages(messages);
	return useMemo(
		() => ({
			status: (value: VentStatus) => t(STATUS[value]),
			type: (value: VentType) => t(TYPE[value]),
			scope: (value: VentScope) => t(SCOPE[value]),
			field: (field: Edit["field"]) => t(FIELD[field]),
			/** One side of an edit, as the history keeps it (`""`: nothing there). */
			value: ({ field }: Edit, value: string) => {
				if (value === "") return t("nothingThere");
				if (field === "status") return t(STATUS[value as VentStatus]);
				if (field === "type") return t(TYPE[value as VentType]);
				if (field === "scope") return t(SCOPE[value as VentScope]);
				return field === "duplicateOf" ? `#${value}` : value;
			},
		}),
		[t],
	);
}

/** Who it was: a person's name, or the agent's session. */
export function authorName(author: Author): string {
	return author.kind === "person" ? author.name : author.sessionName;
}

const MOMENT = { dateStyle: "medium", timeStyle: "short" } as const;

/** `at` as a date and a time. */
export function moment(at: number): string {
	return formatTime(at, MOMENT);
}
