// The history's diffs: they lose nothing of either text, and mark only what changed.

import assert from "node:assert/strict";
import { it } from "node:test";
import { type DiffPart, lineDiff, wordDiff } from "../diff.ts";

/** The text on one side of a diff. */
const side = (parts: readonly DiffPart[], left: "removed" | "added") =>
	parts
		.filter(({ kind }) => kind === "same" || kind === left)
		.map(({ text }) => text)
		.join("");

it("gives back both texts whole, spaces and lines included", () => {
	const pairs = [
		["", "new text"],
		["one  two\n\nthree", "one two\nthree four"],
		["a b a b a", "b a b"],
		["same", "same"],
		[
			Array.from({ length: 2_000 }, (_, i) => `old${i}`).join(" "),
			Array.from({ length: 2_000 }, (_, i) => `new${i}`).join(" "),
		],
	] as const;
	for (const [from, to] of pairs) {
		const parts = wordDiff(from, to);
		assert.equal(side(parts, "removed"), from);
		assert.equal(side(parts, "added"), to);
	}
});

it("marks only the words that changed", () => {
	assert.deepEqual(wordDiff("gh pr edit fails here", "gh pr edit works here"), [
		{ kind: "same", text: "gh pr edit " },
		{ kind: "removed", text: "fails " },
		{ kind: "added", text: "works " },
		{ kind: "same", text: "here" },
	]);
});

it("shows a link added to none as one addition", () => {
	assert.deepEqual(lineDiff("", "a.md"), [{ kind: "added", text: "a.md\n" }]);
});
