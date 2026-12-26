// Build the case's vent list and history through the real store, without waking a session's worker.

import { BACKGROUND_CONTEXT as context, type PersonId } from "@earendil-works/pi-roam/v1";
import { caseServer, ids } from "@earendil-works/pi-roam/v1/testing";
import type { Author, ChangeInput } from "../contract.ts";
import { VentStore } from "../store.ts";

/** A filing made by the agent that hit the problem. */
const agent: Author = {
	kind: "agent",
	session: ids.session("s1"),
	sessionName: "Fix the build",
	project: "pi-plugins",
	folder: "",
	model: "fixture/model",
	conversation: ids.conversation("1"),
	entry: 12,
};

/** Files vents in order and records their initial edits as a maintainer. */
export async function seedVents(
	person: PersonId,
	fixtures: readonly { readonly text: string; readonly close?: boolean; readonly change?: ChangeInput }[],
): Promise<readonly number[]> {
	const store = await caseServer().host.get(VentStore, {}, context);
	try {
		const numbers: number[] = [];
		for (const { text, close, change } of fixtures) {
			const { vent } = await store.file({ text, close: close === true, author: agent }, context);
			if (change !== undefined)
				await store.change({ vent, change, author: { kind: "person", person, name: "Maintainer" } }, context);
			numbers.push(vent);
		}
		return numbers;
	} finally {
		store.release();
	}
}
