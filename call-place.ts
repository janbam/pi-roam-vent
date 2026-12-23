// Where a tool call happened, as only its worker knows: the folder, the model, and the transcript entry holding the call.

import type { Context } from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import type { TaskId, ToolExecutionApi, ToolTaskInput } from "@earendil-works/pi-roam/v1/worker";
import type { CallPlace } from "./contract.ts";

/** The place of the call `api` belongs to. */
export async function callPlace(api: ToolExecutionApi, context: Context): Promise<CallPlace> {
	const { model } = await api.agent(context);
	return {
		folder: api.env?.cwd ?? "",
		model: model?.modelId ?? "",
		conversation: conversationKey(api.conversationId),
		entry: await callEntry(api, context),
	};
}

/**
 * The entry whose message made the call. A script's nested call has none of its own, so its parents are followed up to
 * the call the model made.
 */
async function callEntry(api: ToolExecutionApi, context: Context): Promise<number | null> {
	let task: TaskId | undefined = api.taskId;
	while (task !== undefined) {
		const record = await api.getTask(task, context);
		if (record === undefined) return null;
		// Every task on this way is Durable's tool task: the call's own, or one that called it.
		const input = record.input as ToolTaskInput;
		if (input.kind === "model") return Number(input.assistant);
		task = input.parent;
	}
	return null;
}
