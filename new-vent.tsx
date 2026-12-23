// A person's own vent.

import { Button, Heading, Stack, TextArea } from "@earendil-works/elanor-react";
import { ErrorLine, type Held, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import type { Vents } from "./contract.ts";
import { messages } from "./messages.ts";

export function NewVent({
	held,
	onFiled,
	onCancel,
}: {
	readonly held: Held<typeof Vents, ["vents"]>;
	readonly onFiled: (vent: number) => void;
	readonly onCancel: () => void;
}) {
	const { t } = useMessages(messages);
	const [text, setText] = useState("");
	const action = useAction(held);
	const file = async () => {
		const filed = await action.run((ctx) => held.plain.file({ text: text.trim() }, ctx));
		if (filed.kind === "done") onFiled(filed.value.vent);
	};
	return (
		<Stack align="stretch" gap="medium">
			<Heading level={2}>{t("newVent")}</Heading>
			<TextArea
				aria-label={t("newVentText")}
				autoFocus
				onValueChange={setText}
				placeholder={t("newVentText")}
				rows={6}
				value={text}
			/>
			<Stack direction="row" gap="small">
				<Button disabled={text.trim() === ""} hierarchy="primary" onClick={file} pending={action.pending}>
					{t("fileIt")}
				</Button>
				<Button hierarchy="tertiary" onClick={onCancel}>
					{t("cancel")}
				</Button>
			</Stack>
			<ErrorLine text={action.error} />
		</Stack>
	);
}
