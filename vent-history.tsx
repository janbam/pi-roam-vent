// A vent's history as a log: who, when, what they said, and each field's change as a diff.

import { Text } from "@earendil-works/elanor-react";
import { ErrorLine, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type Change, type Edit, VentHistory } from "./contract.ts";
import { type DiffPart, lineDiff, wordDiff } from "./diff.ts";
import { messages } from "./messages.ts";
import { SessionLink } from "./shared-parts.tsx";
import styles from "./vents.module.css";
import { authorName, moment, useWords } from "./words.ts";

const CHANGES = ["changes"] as const;

export function History({ vent }: { readonly vent: number }) {
	const { t } = useMessages(messages);
	const hold = useHeld(VentHistory, { vent }, CHANGES);
	if (hold.kind === "failed") return <ErrorLine text={hold.error} />;
	if (hold.kind !== "ready") return <Text className={styles.quiet}>{t("loading")}</Text>;
	return (
		<ol className={styles.history}>
			{hold.held.data.changes.rows.map((change) => (
				<Entry change={change} key={change.n} />
			))}
		</ol>
	);
}

function Entry({ change }: { readonly change: Change }) {
	const { t } = useMessages(messages);
	const { author, edits, comment, at } = change;
	const words = useWords();
	const filed = change.n === 1;
	// The filing's text stands above already; what else it set (a solution, closed at once) is worth a line.
	const shown = filed
		? edits.filter(({ field, to }) => field === "solutions" || (field === "status" && to !== "open"))
		: edits;
	const did = filed
		? t("filed")
		: edits.length === 0
			? t("commented")
			: t("changedField", edits.map(({ field }) => words.field(field)).join(", "));
	return (
		<li className={styles.entry} data-change={change.n}>
			<Text className={styles.origin}>
				<strong>{authorName(author)}</strong>
				{author.kind === "agent" && author.project !== "" ? ` (${author.project})` : ""} {did} ·{" "}
				<time dateTime={new Date(at).toISOString()}>{moment(at)}</time>
				{author.kind === "agent" ? (
					<>
						{" · "}
						<SessionLink author={author} />
					</>
				) : null}
			</Text>
			{comment === "" ? null : <Text className={styles.words}>{comment}</Text>}
			{shown.map((edit) => (
				<EditDiff edit={edit} key={edit.field} />
			))}
		</li>
	);
}

/** An edit as a diff: a text word by word, links line by line, any other value as a whole. */
function EditDiff({ edit }: { readonly edit: Edit }) {
	const words = useWords();
	const parts: readonly DiffPart[] =
		edit.field === "text"
			? wordDiff(edit.from, edit.to)
			: edit.field === "solutions"
				? lineDiff(edit.from, edit.to)
				: [
						{ kind: "removed", text: words.value(edit, edit.from) },
						{ kind: "same", text: " → " },
						{ kind: "added", text: words.value(edit, edit.to) },
					];
	return (
		<p className={styles.diff} data-edit={edit.field}>
			{parts.map((part, at) => {
				// The parts of a diff have no identity but their place, and a change never changes.
				const key = `${at}`;
				if (part.kind === "removed") return <del key={key}>{part.text}</del>;
				if (part.kind === "added") return <ins key={key}>{part.text}</ins>;
				return <span key={key}>{part.text}</span>;
			})}
		</p>
	);
}
