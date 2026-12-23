// One vent: what was said and where, what a person can decide about it, and everything that happened to it.

import {
	Button,
	CopyButton,
	Heading,
	IconButton,
	InlineCode,
	Input,
	Link,
	SegmentedControl,
	Stack,
	Text,
	TextArea,
} from "@earendil-works/elanor-react";
import {
	ArrowBackIcon,
	CloseSmallIcon,
	ErrorLine,
	type Held,
	useAction,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useId, useState } from "react";
import type { Author, ChangeInput, SettableStatus, Vent, Vents } from "./contract.ts";
import { messages } from "./messages.ts";
import { SessionLink, StatusChip } from "./shared-parts.tsx";
import { History } from "./vent-history.tsx";
import styles from "./vents.module.css";
import { authorName, moment, useWords } from "./words.ts";

const TYPES = ["unsorted", "technical", "behaviour", "both"] as const;
const SCOPES = ["unsorted", "project", "global"] as const;
/** `duplicate` has a form of its own: it needs a number. */
const STATUSES = ["open", "fixed", "wont-fix"] as const satisfies readonly SettableStatus[];

export function VentDetail({
	vent,
	held,
	onBack,
	onOpen,
}: {
	readonly vent: Vent;
	readonly held: Held<typeof Vents, ["vents"]>;
	/** On a phone, back to the list. */
	readonly onBack: (() => void) | undefined;
	readonly onOpen: (vent: number) => void;
}) {
	const { t } = useMessages(messages);
	const words = useWords();
	const action = useAction(held);
	/** Makes one change; answers whether it was written, so a draft is only cleared then. */
	const change = async (asked: ChangeInput): Promise<boolean> =>
		(await action.run((ctx) => held.plain.change({ vent: vent.vent, change: asked }, ctx))).kind === "done";
	return (
		<Stack align="stretch" data-vent-detail={vent.vent} gap="large">
			<Stack gap="small">
				{onBack === undefined ? null : (
					<Button className={styles.back} hierarchy="tertiary" iconStart={<ArrowBackIcon />} onClick={onBack}>
						{t("back")}
					</Button>
				)}
				<Stack align="center" direction="row" gap="small">
					<Heading level={2}>#{vent.vent}</Heading>
					<StatusChip status={vent.status} />
					{vent.duplicateOf === null ? null : (
						<Button density="compact" hierarchy="tertiary" onClick={() => onOpen(vent.duplicateOf!)}>
							{t("duplicateOf", vent.duplicateOf)}
						</Button>
					)}
				</Stack>
				<Origin author={vent.author} at={vent.filedAt} />
			</Stack>
			<VentWords change={change} pending={action.pending} text={vent.text} />
			<div className={styles.choices}>
				<Choice label={t("status")}>
					<SegmentedControl.Root<SettableStatus>
						aria-label={t("status")}
						disabled={action.pending}
						onValueChange={([status]) => status !== undefined && change({ status })}
						value={STATUSES.filter((one) => one === vent.status)}
					>
						{STATUSES.map((one) => (
							<SegmentedControl.Item key={one} value={one}>
								{words.status(one)}
							</SegmentedControl.Item>
						))}
					</SegmentedControl.Root>
				</Choice>
				<Choice label={t("type")}>
					<SegmentedControl.Root
						aria-label={t("type")}
						disabled={action.pending}
						onValueChange={([type]) => type !== undefined && change({ type })}
						value={[vent.type]}
					>
						{TYPES.map((one) => (
							<SegmentedControl.Item key={one} value={one}>
								{words.type(one)}
							</SegmentedControl.Item>
						))}
					</SegmentedControl.Root>
				</Choice>
				<Choice label={t("scope")}>
					<SegmentedControl.Root
						aria-label={t("scope")}
						disabled={action.pending}
						onValueChange={([scope]) => scope !== undefined && change({ scope })}
						value={[vent.scope]}
					>
						{SCOPES.map((one) => (
							<SegmentedControl.Item key={one} value={one}>
								{words.scope(one)}
							</SegmentedControl.Item>
						))}
					</SegmentedControl.Root>
				</Choice>
				<Choice label={t("original")}>
					<Draft
						action={t("markDuplicate")}
						inputMode="numeric"
						label={t("original")}
						pending={action.pending}
						send={(number) => change({ duplicateOf: Number(number) })}
						valid={(number) => /^[1-9][0-9]{0,8}$/.test(number)}
					/>
				</Choice>
			</div>
			<Choice label={t("solutions")}>
				<Solutions change={change} links={vent.solutions} pending={action.pending} />
			</Choice>
			<ErrorLine text={action.error} />
			<Comment change={change} pending={action.pending} />
			<Stack gap="small">
				<Heading level={3} size={5}>
					{t("history")}
				</Heading>
				<History vent={vent.vent} />
			</Stack>
		</Stack>
	);
}

/** Who filed it, where and when, and the way there. */
function Origin({ author, at }: { readonly author: Author; readonly at: number }) {
	const said =
		author.kind === "agent"
			? [authorName(author), author.project, author.folder, author.model].filter((part) => part !== "")
			: [authorName(author)];
	return (
		<Text className={styles.origin}>
			{said.join(" · ")} · <time dateTime={new Date(at).toISOString()}>{moment(at)}</time>
			{author.kind === "agent" ? (
				<>
					{" · "}
					<SessionLink author={author} />
				</>
			) : null}
		</Text>
	);
}

/** What the vent says, and its editing: the history keeps what it said before. */
function VentWords({ text, change, pending }: { readonly text: string } & Changing) {
	const { t } = useMessages(messages);
	const [draft, setDraft] = useState<string>();
	if (draft === undefined) {
		return (
			<Stack gap="xSmall">
				<Text className={styles.words}>{text}</Text>
				<Button className={styles.back} density="compact" hierarchy="tertiary" onClick={() => setDraft(text)}>
					{t("edit")}
				</Button>
			</Stack>
		);
	}
	const save = async () => {
		if (await change({ text: draft.trim() })) setDraft(undefined);
	};
	return (
		<Stack align="stretch" gap="small">
			<TextArea aria-label={t("text")} autoFocus onValueChange={setDraft} rows={8} value={draft} />
			<Stack direction="row" gap="small">
				<Button disabled={draft.trim() === "" || draft.trim() === text} onClick={save} pending={pending}>
					{t("save")}
				</Button>
				<Button hierarchy="tertiary" onClick={() => setDraft(undefined)}>
					{t("cancel")}
				</Button>
			</Stack>
		</Stack>
	);
}

/** The links to what settled it: a web address opens, anything else is there to copy. */
function Solutions({ links, change, pending }: { readonly links: readonly string[] } & Changing) {
	const { t } = useMessages(messages);
	return (
		<Stack align="stretch" gap="xSmall">
			{links.map((link) => (
				<Stack align="center" direction="row" gap="xSmall" key={link} wrap="nowrap">
					{/^https?:\/\//.test(link) ? (
						<Link href={link} rel="noreferrer" target="_blank">
							{link}
						</Link>
					) : (
						<>
							<InlineCode className={styles.path}>{link}</InlineCode>
							<CopyButton value={link} />
						</>
					)}
					<IconButton
						aria-label={t("remove", link)}
						density="compact"
						disabled={pending}
						hierarchy="tertiary"
						onClick={() => change({ removeSolution: link })}
					>
						<CloseSmallIcon />
					</IconButton>
				</Stack>
			))}
			<Draft
				action={t("add")}
				label={t("addSolution")}
				pending={pending}
				placeholder={t("solutionHint")}
				send={(link) => change({ addSolution: link })}
			/>
		</Stack>
	);
}

function Comment({ change, pending }: Changing) {
	const { t } = useMessages(messages);
	const [draft, setDraft] = useState("");
	const send = async () => {
		if (await change({ comment: draft.trim() })) setDraft("");
	};
	return (
		<Stack align="stretch" gap="small">
			<TextArea
				aria-label={t("comment")}
				onValueChange={setDraft}
				placeholder={t("commentHint")}
				rows={3}
				value={draft}
			/>
			<Button className={styles.back} disabled={draft.trim() === ""} onClick={send} pending={pending}>
				{t("comment")}
			</Button>
		</Stack>
	);
}

type Changing = { readonly change: (asked: ChangeInput) => Promise<boolean>; readonly pending: boolean };

/** One line to send, cleared once it was written. */
function Draft({
	label,
	action,
	placeholder,
	inputMode,
	pending,
	send,
	valid = (value) => value !== "",
}: {
	readonly label: string;
	readonly action: string;
	readonly placeholder?: string;
	readonly inputMode?: "numeric";
	readonly pending: boolean;
	readonly send: (value: string) => Promise<boolean>;
	readonly valid?: (value: string) => boolean;
}) {
	const [draft, setDraft] = useState("");
	const value = draft.trim();
	return (
		<form
			className={styles.draft}
			onSubmit={async (event) => {
				event.preventDefault();
				if (valid(value) && (await send(value))) setDraft("");
			}}
		>
			<Input
				aria-label={label}
				inputMode={inputMode}
				onValueChange={setDraft}
				placeholder={placeholder}
				value={draft}
			/>
			<Button disabled={!valid(value)} pending={pending} type="submit">
				{action}
			</Button>
		</form>
	);
}

/** A labelled group of controls. */
function Choice({ label, children }: { readonly label: string; readonly children: ReactNode }) {
	const id = useId();
	return (
		<section aria-labelledby={id} className={styles.choice}>
			<Text className={styles.label} id={id}>
				{label}
			</Text>
			{children}
		</section>
	);
}
