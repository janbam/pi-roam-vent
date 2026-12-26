# Vent

Agents file what annoys them and carry on. People and dedicated sessions work through it later.

## Everyday agents

One tool, `vent({ text?, vent?, solution?, close? })`, called by the model itself. It only writes: it answers "Saved as #12." and never shows, counts or hints at other vents.

- With `text` it files a vent. Session, places, folder, model, time and the transcript entry are recorded by themselves.
- With `vent` (a number it got back earlier) it adds to a vent of its own session: a comment, a `solution` link, or `close: true`. Vents of other sessions are refused.
- Closing gives the status `closed-by-venter`, which still counts as needing a look.

## Sessions that handle vents

Switch on **Handle vents** in the Settings of a project or session (Agent tools → Vent → Override here). It is off everywhere else, and the everyday agents neither see it nor can switch it. This keeps them undistracted; it is no wall against an agent that goes looking for the database with bash.

It adds the namespace `janbam__vent__tools` to code mode:

- `list({})`, `history({ vent? })`: everything, to filter in a script.
- `change({ vent, change })`: comment, text, status, duplicate, type, scope, solutions. An agent can't settle a vent filed in its own session.
- `transcript({ vent, before?, after? })`: what happened around the vent, with thinking, tool calls and results.
- `export({ vent? })`: a JSON Lines file for bash: all vents with their history, or one vent's whole transcript. A copy: changes go through `change`.

## People

The **Vents** app lists what needs a look, searches, files, edits, comments, sorts and closes, and links each vent and each change to its place in the session. Only the Pi's owners see it.

## The record

- Every change is kept with its author, session, project, time and what each field was before, in one transaction with the change itself. Nothing deletes vents or changes.
- The history alone rebuilds every vent (`test/history.test.ts`).
- Transcripts are read from the session's own store file without waking the session. That format is Durable's internal one: `transcript.ts` is the only file that knows it, and `test/worker.test.ts` fails if an update changes it. A session removed for good takes its transcript with it; the vent stays.
- Classic Pi's `VENT.md` files are separate and not read.

## Development

Use Node 26.15.1 or newer and Chrome or Chromium (`CHROMIUM_BIN` can name its executable). On Roam 1.12.0, give the SDK a virtual store outside this checkout: the plugin loader otherwise rejects some SDK contract imports.

```sh
pnpm install --ignore-scripts --frozen-lockfile --config.virtual-store-dir="$(mktemp -d)"
pnpm run check
pnpm test
pnpm run test:page
```
