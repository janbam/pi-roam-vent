// The Vents app: the list beside the vent it opened, one at a time on a phone. What is open is in the address, so Back
// and a copied link work.

import { Text } from "@earendil-works/elanor-react";
import {
	type AppProps,
	ErrorLine,
	type RouteShape,
	useHeld,
	useMessages,
	useNarrowViewport,
} from "@earendil-works/pi-roam/v1/web";
import { Vents } from "./contract.ts";
import { messages } from "./messages.ts";
import { NewVent } from "./new-vent.tsx";
import { VentDetail } from "./vent-detail.tsx";
import { VentList } from "./vent-list.tsx";
import styles from "./vents.module.css";

/** What the app shows beside the list: nothing yet, the form for a new vent, or a vent by its number. */
export type Shown = "list" | "new" | number;

/** The app's piece of the address: none, `~new`, or `~vent/<number>`. */
export const ventsRoute: RouteShape<Shown> = {
	parse: ([first, second, ...inner]) => {
		if (first === undefined) return { value: "list", inner: [] };
		if (first === "~new" && second === undefined) return { value: "new", inner: [] };
		if (first === "~vent" && second !== undefined && /^[1-9][0-9]{0,8}$/.test(second)) {
			return { value: Number(second), inner };
		}
		return undefined;
	},
	format: (value) => (value === "list" ? [] : value === "new" ? ["~new"] : ["~vent", String(value)]),
};

const VENTS = ["vents"] as const;

export function VentsAppView({ route }: AppProps<Shown>) {
	const { t } = useMessages(messages);
	const narrow = useNarrowViewport();
	const hold = useHeld(Vents, {}, VENTS);
	if (hold.kind === "loading") return <Text className={styles.alone}>{t("loading")}</Text>;
	if (hold.kind === "unavailable") return <Text className={styles.alone}>{t("unavailable")}</Text>;
	if (hold.kind === "failed") return <ErrorLine text={hold.error} />;

	const { held } = hold;
	const vents = held.data.vents.rows;
	const shown = route.value;
	const back = narrow ? () => route.go("list") : undefined;
	const vent = typeof shown === "number" ? vents.find((row) => row.vent === shown) : undefined;
	return (
		<div className={styles.app} data-vents={narrow ? "phone" : "desktop"}>
			{narrow && shown !== "list" ? null : (
				<VentList onNew={() => route.go("new")} onOpen={(open) => route.go(open)} open={shown} vents={vents} />
			)}
			{narrow && shown === "list" ? null : (
				<main className={styles.detail}>
					{shown === "list" ? (
						<Text className={styles.quiet}>{t("pickOne")}</Text>
					) : shown === "new" ? (
						<NewVent held={held} onCancel={() => route.go("list")} onFiled={(filed) => route.replace(filed)} />
					) : vent === undefined ? (
						<Text className={styles.quiet}>{t("noVent", shown)}</Text>
					) : (
						// Keyed: a draft comment or an open edit belongs to the vent it was written on.
						<VentDetail
							held={held}
							key={vent.vent}
							onBack={back}
							onOpen={(other) => route.go(other)}
							vent={vent}
						/>
					)}
				</main>
			)}
		</div>
	);
}
