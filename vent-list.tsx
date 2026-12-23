// The list: what still needs a look first, found by its text, solution, session or project.

import { Button, EmptyState, Input, SegmentedControl } from "@earendil-works/elanor-react";
import { AddIcon, useMessages } from "@earendil-works/pi-roam/v1/web";
import { memo, useMemo, useState } from "react";
import type { Vent, VentStatus } from "./contract.ts";
import { messages } from "./messages.ts";
import { StatusChip } from "./shared-parts.tsx";
import styles from "./vents.module.css";
import type { Shown } from "./vents-app.tsx";
import { authorName, moment } from "./words.ts";

const FILTERS = ["needsLook", "settled", "all"] as const;
type Filter = (typeof FILTERS)[number];

/** Whether nobody but the venting agent has decided on it yet. */
function needsLook(status: VentStatus): boolean {
	return status === "open" || status === "closed-by-venter";
}

export function VentList({
	vents,
	open,
	onOpen,
	onNew,
}: {
	readonly vents: readonly Vent[];
	readonly open: Shown;
	readonly onOpen: (vent: number) => void;
	readonly onNew: () => void;
}) {
	const { t } = useMessages(messages);
	const [filter, setFilter] = useState<Filter>("needsLook");
	const [search, setSearch] = useState("");
	const rows = useMemo(() => {
		const words = search.toLowerCase().split(/\s+/).filter(Boolean);
		return vents.filter((vent) => {
			if (filter !== "all" && needsLook(vent.status) !== (filter === "needsLook")) return false;
			const said = searchable(vent);
			return words.every((word) => said.includes(word));
		});
	}, [vents, filter, search]);
	return (
		<nav aria-label={t("app")} className={styles.list}>
			<div className={styles.tools}>
				<Input aria-label={t("search")} onValueChange={setSearch} placeholder={t("search")} value={search} />
				<Button iconStart={<AddIcon />} onClick={onNew}>
					{t("newVent")}
				</Button>
			</div>
			<SegmentedControl.Root<Filter>
				aria-label={t("filter")}
				density="compact"
				onValueChange={([next]) => next !== undefined && setFilter(next)}
				value={[filter]}
			>
				{FILTERS.map((one) => (
					<SegmentedControl.Item key={one} value={one}>
						{t(one)}
					</SegmentedControl.Item>
				))}
			</SegmentedControl.Root>
			{rows.length === 0 ? (
				<EmptyState.Root>
					<EmptyState.Body>{vents.length === 0 ? t("noneYet") : t("nothing")}</EmptyState.Body>
				</EmptyState.Root>
			) : (
				<ul className={styles.rows}>
					{rows.map((vent) => (
						<Row key={vent.vent} onOpen={onOpen} open={open === vent.vent} vent={vent} />
					))}
				</ul>
			)}
		</nav>
	);
}

/** Everything a search looks at, in small letters. */
function searchable(vent: Vent): string {
	const { author } = vent;
	const from = author.kind === "agent" ? [author.project, author.folder, author.model] : [];
	return [`#${vent.vent}`, vent.text, ...vent.solutions, authorName(author), ...from].join("\n").toLowerCase();
}

/** One vent: how it starts, where it stands, and where it came from. */
const Row = memo(function Row({
	vent,
	open,
	onOpen,
}: {
	readonly vent: Vent;
	readonly open: boolean;
	readonly onOpen: (vent: number) => void;
}) {
	const { author } = vent;
	const from = author.kind === "agent" && author.project !== "" ? author.project : authorName(author);
	return (
		<li>
			<button
				aria-current={open ? "true" : undefined}
				className={styles.row}
				data-vent={vent.vent}
				onClick={() => onOpen(vent.vent)}
				type="button"
			>
				<span className={styles.rowText}>{vent.text}</span>
				<span className={styles.rowFoot}>
					<span>#{vent.vent}</span>
					<StatusChip status={vent.status} />
					<span className={styles.from}>{from}</span>
					<time dateTime={new Date(vent.filedAt).toISOString()}>{moment(vent.filedAt)}</time>
				</span>
			</button>
		</li>
	);
});
