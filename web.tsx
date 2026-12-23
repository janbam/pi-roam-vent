// The plugin on the page: the Vents app, the line a vent leaves in a transcript, and the switches in Settings.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { appView, CheckRow, ForumIcon } from "@earendil-works/pi-roam/v1/web";
import { switchesPage } from "@earendil-works/pi-roam/v1/web/harness";
import { toolCard } from "@earendil-works/pi-roam/v1/web/transcript";
import { VENT_SWITCHES, VentsApp, VentToolsKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { VENT_TOOL } from "./plugin.ts";
import { VentsAppView, ventsRoute } from "./vents-app.tsx";

export default defineFacet((_host, self) => {
	appView(self, {
		id: VentsApp,
		title: messages.message("app"),
		icon: ForumIcon,
		component: VentsAppView,
		route: ventsRoute,
	});
	// A quiet step in the run, not a card: a vent shouldn't interrupt the reader either.
	toolCard(self, VENT_TOOL, {
		describe: () => ({ kind: "edit", verb: messages.message("vented") }),
		running: () => ({ kind: "edit", verb: messages.message("venting") }),
	});
	switchesPage(self, VentToolsKind, {
		makeRow: CheckRow,
		title: messages.message("kind"),
		icon: ForumIcon,
		switches: VENT_SWITCHES,
		note: messages.message("switchesNote"),
		hiddenLine: messages.message("switchesHidden"),
		labels: {
			file: { label: messages.message("switchFile"), line: messages.message("switchFileLine") },
			handle: { label: messages.message("switchHandle"), line: messages.message("switchHandleLine") },
		},
	});
	self.contribute(Translations, messages.translations);
});
