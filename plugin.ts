// The maker of the plugin's names, and the name of the one tool every agent gets.

import { plugin } from "@earendil-works/pi-roam/v1";

/** The maker of the plugin's names: each is `janbam.vent.<short>`. */
export const ventPlugin = plugin("janbam.vent");

/** The everyday tool, called by the model itself. */
export const VENT_TOOL = "vent";
