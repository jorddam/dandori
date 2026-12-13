# Dandori: notes for Claude

A single-user, Todoist-style task app for Jordan. Static site on GitHub Pages (this repo), data in the private repo `jorddam/dandori-data`. Keep this file current when a decision changes.

## Decisions that are settled

- Everything stays on GitHub. No server and no outside service. No reminders or push alerts.
- Local-first: IndexedDB on each device is what the screens read and write. The app must work fully offline.
- Sync: every edit is a small change record. Each device writes only to its own folder in `dandori-data`, and devices merge per field, latest change wins. A completion of a recurring task is tied to its occurrence date. Deletes are records too. About 30 seconds between open devices is accepted.
- Claude is one more device: it reads the snapshot and writes change records to its own folder.
- Single user. Test targets are iPhone, iPad, iPad mini and Mac (Safari, installed to Home Screen or Dock).
- Dark by default. Minimal settings. The palette matches Gyokan and Kikitori.

## Sister apps on the same site (jorddam.github.io)

- Gyokan (`jorddam/gyokan`, one index.html): the ereader. Dandori's Today panel will replace its 今日 tab, loaded in a frame like its ハブ and 動画 tabs. Gyokan matches books across devices by title, author and length, never by id.
- Kikitori v2 (`jorddam/kikitori`, folder `v2`): the video study player, shown in Gyokan's 動画 tab. Pages are addressed by hash (`#/play/<id>`, `#/watch/<id>`).
- All three share one origin, so inside Gyokan they share localStorage, IndexedDB and CacheStorage. Prefix everything: database `dandori`, localStorage keys `dandori.*`, caches `dandori-*`.

## Code rules

- TypeScript, Svelte 5, Vite. Base path is `/dandori/`.
- The date and recurrence parser, the recurrence engine, the sync merge and the filter language each need unit tests (Vitest, `src/**/*.test.ts`). Parser cases come from Todoist's documented examples.
- `npm test`, `npm run check` and `npm run build` must pass before a push to `main`; the deploy workflow runs all three.
- Comments say why, in plain words.

## Where things are

- `src/lib/`: no screens. `parse.ts` (quick add and date phrases), `recurrence.ts` (repeat engine), `merge.ts` + `hlc.ts` (change records and their stamps), `order.ts` (list positions), `db.ts` (IndexedDB), `store.svelte.ts` (all data and every action; edits go through `commit`), `queries.ts` (the lists pages show), `ui.svelte.ts` (route, open sheets, per-device settings).
- `src/components/` and `src/views/`: Svelte 5 components. Sheets are stacked layers opened by setting a field on `ui`.
- Every edit is already recorded as a change record in the `ops` store, so phase 2 only has to send and receive them.

## State of the build

- Phase 1 is built and published. Not yet done from its list: drag to reorder and drag between days (reordering is by the Order buttons in a task and the section menu). Not yet tried on a real iPhone or iPad.

## Phases

1. Core app on one device. 2. Sync, Todoist import, Claude access. 3. Pro parity and switch-over from Todoist. 4. Media integrations and the 今日 panel, long-press add for books and videos. 5. Extras.
