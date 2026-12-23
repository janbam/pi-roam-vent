// Fallback ESM resolver for local `pnpm link` setups: when `@earendil-works/pi-roam` is linked from the system
// install directory, its page-test harness imports peer devDependencies (`@testing-library/dom`, `jsdom`,
// `@testing-library/user-event`) that live in this plugin's own `node_modules`. Normal installs resolve directly.

import { registerHooks } from "node:module";

const LOCAL_PARENT = import.meta.url;

registerHooks({
	resolve(specifier, context, next) {
		try {
			return next(specifier, context);
		} catch (error) {
			// Fall back to this plugin's `node_modules` only for bare package specifiers missed by a symlinked install.
			if (specifier.startsWith(".") || specifier.startsWith("/") || specifier.startsWith("file:")) throw error;
			return next(specifier, { ...context, parentURL: LOCAL_PARENT });
		}
	},
});
