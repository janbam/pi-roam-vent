// What the list, a vent and its history all draw: where a vent stands, and the way to a session.

import { Chip, Link } from "@earendil-works/elanor-react";
import { useLinks, useMessages } from "@earendil-works/pi-roam/v1/web";
import { TranscriptEntryLink } from "@earendil-works/pi-roam/v1/web/transcript";
import type { Author, VentStatus } from "./contract.ts";
import { messages } from "./messages.ts";
import { useWords } from "./words.ts";

const SEMANTIC = {
	open: "warning",
	"closed-by-venter": "warning",
	fixed: "positive",
	"wont-fix": "neutral",
	duplicate: "neutral",
} as const satisfies Record<VentStatus, string>;

/** Where a vent stands, in words and a tint: warm while it still needs a look. */
export function StatusChip({ status }: { readonly status: VentStatus }) {
	const words = useWords();
	return (
		<Chip.Root density="compact" semantic={SEMANTIC[status]} variant={status === "open" ? "outline" : "soft"}>
			<Chip.Label>{words.status(status)}</Chip.Label>
		</Chip.Root>
	);
}

/** To the very message in the session; to the session itself when the entry isn't known. */
export function SessionLink({ author }: { readonly author: Extract<Author, { kind: "agent" }> }) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const { session, conversation, entry } = author;
	if (entry === null) {
		return <Link href={links.href({ kind: "workspace", workspace: session })}>{t("openSession")}</Link>;
	}
	return (
		<TranscriptEntryLink conversation={conversation} entry={entry as never} session={session}>
			{(href) => <Link href={href}>{t("openHere")}</Link>}
		</TranscriptEntryLink>
	);
}
