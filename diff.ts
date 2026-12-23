// What changed between two texts, for the history.

/** A stretch of a diff: in both texts, only in the old one, or only in the new one. */
export type DiffPart = { readonly kind: "same" | "removed" | "added"; readonly text: string };

/** The diff of two texts by words, keeping every space and line break. */
export function wordDiff(from: string, to: string): DiffPart[] {
	return diff(from.split(/(?<=\s)(?=\S)/), to.split(/(?<=\s)(?=\S)/));
}

/** The diff of two lists kept one item per line. */
export function lineDiff(from: string, to: string): DiffPart[] {
	return diff(lines(from), lines(to));
}

function lines(text: string): string[] {
	return text === "" ? [] : text.split("\n").map((line) => `${line}\n`);
}

/** The most comparisons of one diff: past it, the changed middle shows as one removal and one addition. */
const COMPARISONS_MAX = 1_000_000;

/** The shortest edit from `from` to `to`: their longest common subsequence stays, the rest is removed or added. */
function diff(from: readonly string[], to: readonly string[]): DiffPart[] {
	// Most edits touch one place, so what both share at the ends is set aside first.
	let start = 0;
	while (start < from.length && start < to.length && from[start] === to[start]) start++;
	let end = 0;
	while (end < from.length - start && end < to.length - start && from.at(-1 - end) === to.at(-1 - end)) end++;
	const old = from.slice(start, from.length - end);
	const now = to.slice(start, to.length - end);
	return joined([
		...from.slice(0, start).map((text): DiffPart => ({ kind: "same", text })),
		...(old.length * now.length > COMPARISONS_MAX ? replaced(old, now) : middle(old, now)),
		...from.slice(from.length - end).map((text): DiffPart => ({ kind: "same", text })),
	]);
}

function replaced(old: readonly string[], now: readonly string[]): DiffPart[] {
	return [
		...old.map((text): DiffPart => ({ kind: "removed", text })),
		...now.map((text): DiffPart => ({ kind: "added", text })),
	];
}

function middle(old: readonly string[], now: readonly string[]): DiffPart[] {
	// `common[i][j]`: how many pieces `old` from `i` and `now` from `j` have in common, in order.
	const common = Array.from({ length: old.length + 1 }, () => new Uint32Array(now.length + 1));
	for (let i = old.length - 1; i >= 0; i--) {
		for (let j = now.length - 1; j >= 0; j--) {
			common[i]![j] =
				old[i] === now[j] ? common[i + 1]![j + 1]! + 1 : Math.max(common[i + 1]![j]!, common[i]![j + 1]!);
		}
	}
	const parts: DiffPart[] = [];
	let i = 0;
	let j = 0;
	while (i < old.length && j < now.length) {
		if (old[i] === now[j]) {
			parts.push({ kind: "same", text: old[i]! });
			i++;
			j++;
		} else if (common[i + 1]![j]! >= common[i]![j + 1]!) {
			parts.push({ kind: "removed", text: old[i++]! });
		} else {
			parts.push({ kind: "added", text: now[j++]! });
		}
	}
	return [...parts, ...replaced(old.slice(i), now.slice(j))];
}

/** `parts` with neighbours of one kind joined. */
function joined(parts: readonly DiffPart[]): DiffPart[] {
	const result: DiffPart[] = [];
	for (const part of parts) {
		const last = result.at(-1);
		if (last?.kind === part.kind) result[result.length - 1] = { kind: part.kind, text: last.text + part.text };
		else result.push(part);
	}
	return result;
}
