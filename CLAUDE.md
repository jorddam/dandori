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

## Projects nest

- Projects nest to any depth (`parentId`). A project page shows, in order: the trail of projects above it, its notes, its sub-projects (in order, with open-task counts through every level), then its own tasks and sections.
- Order among siblings is priority: Move up, Move down and Move to the top in the project and sub-project menus (`nudgeProject`).
- `description` holds a project's notes: Markdown with `#` headings and `-` lists (`notes()` in `markdown.ts`). The first line is the summary shown under the name in lists. Projects saved before this field existed read as having no notes.
- Notes fold to a two-line preview (Hide notes / Show notes), kept per device and per project in `dandori.notesFold`; long notes start folded.
- A project can be marked done (`completedAt`, `setProjectDone`). Done is only a mark: the project keeps its place in the sub-project list and the side list (struck through), and its tasks are untouched. Each sub-project row has a tick (in place of the colour dot) and a bin; deleting removes the row at once, with Undo in the toast. Records saved before this field read as not done.
- On a wide screen the side list's right edge drags to set its width (`side`, `setSide`, `clampSide` in `ui.svelte.ts`; the handle is in `App.svelte`). The width is kept per device in `dandori.side`, held between 200 and 640 px and never more than 60% of the window. Double-click or Enter on the handle puts back the default (280 px); arrow keys nudge it.
- The side list folds branches; the folds are kept per device in `dandori.folds`. A project with sub-projects starts folded below the top level.

## Roadmap view

- Any project can be shown as a roadmap (`#/roadmap/<id>`, `RoadmapView.svelte`, the Roadmap button on a project page; List goes back). It is the same records as the list page drawn as a tree that flows left to right into the project (the goal). `roadmap.ts` builds it and changes nothing.
- A tile's own sub-projects and tasks are its steps. What feeds the goal directly are branches: one row each, and rows can run in parallel. Inside a row everything is one chain in list order, a tile's steps sitting just before it, and each tile unlocks the next. A tile is done (`completedAt`), available, or locked.
- Tiles below the branches start folded so a big project stays a few short rows (first try on Jordan's real tree drew every level and was unreadable). The count chip on a tile opens and folds it; the choice is kept per device in `dandori.roadOpen`. An opened tile and its steps get a faint band behind them. A title that starts with a short code ("JS-1 · …") shows the code as a tag.
- `needs` on a task or project is the one new field: ids of work that lives elsewhere and has to be done first. A linked record shows as a second tile ("LINKED ×n") and stays one record. Records without the field have no links; nothing outside the roadmap reads it, so the app still works as a plain task list.
- Editing rules, settled with Jordan on a prototype first: pick a tile for Open, Copy, Paste, Delete and the + buttons. Paste links the copied record in front of the picked tile. Drag moves a tile with everything inside it (`placeIn`); Alt-drag links instead (`addNeed`); a finger is asked Move or Link. Delete removes one tile: a link is unlinked, and the record is deleted only when it was the last tile, otherwise it moves to where it is still linked (`dropTile`). A link that would make something wait on itself is refused (`wouldLoop`).
- Today's view (`DayView.svelte`): a panel on a project's roadmap and on its list page (above the notes; hidden there while empty) listing what Jordan is keeping in front of him today, picked from any level inside the project (so the CAE projects roadmap shows every pick under it, a narrower roadmap only its own). It is long-running work, not daily to-dos: nothing gets a due date and the app's Today page does not read it. `viewOn` on a task or project holds the day it was picked (`setView`, `viewOf`), so it syncs. A new day starts empty and offers "Carry over n" for the earlier picks. A picked tile has + Today / − Today in its buttons and a TODAY tag; a folded tile with a pick inside shows a dot; pressing a chip opens the folds and shows the tile. On the list page a chip opens the task, or the sub-project's page.
- Tile titles work best at 2 to 4 words.
- Not built: in progress and blocked states, sections on the roadmap (tasks in sections are drawn with the rest), and ordering a link among a tile's own steps (links always come first).

## Claude's access

- `tools/claude.mjs` reads a local clone of `dandori-data` (snapshot, then every change file) and writes Claude's changes as one stamped file in `ops/claude/`. `read` prints the project tree with open tasks, `dump` prints every record, `write` takes a JSON list of `{e, k, f}` changes. Claude commits and pushes that file to `dandori-data`; the app takes it in on its next sync.
- Claude uses readable ids for what it creates (for example `cae-wb-7` for a project, `cae-wb-7-t1` for a task) so later chats can refer to them.
- Jordan's work CAE project ideas live under the project `CAE projects` (`cae`): projects, then analyses as sub-projects, then tasks. Their notes follow the CAE template described in its own notes.

## Where things are

- `src/lib/`: no screens. `parse.ts` (quick add and date phrases), `recurrence.ts` (repeat engine), `merge.ts` + `hlc.ts` (change records and their stamps), `order.ts` (list positions), `db.ts` (IndexedDB), `store.svelte.ts` (all data and every action; edits go through `commit`), `queries.ts` (the lists pages show), `ui.svelte.ts` (route, open sheets, per-device settings).
- `src/components/` and `src/views/`: Svelte 5 components. Sheets are stacked layers opened by setting a field on `ui`.
- Every edit is already recorded as a change record in the `ops` store, so phase 2 only has to send and receive them.

## State of the build

- Phase 1 is built and published. Not yet done from its list: drag between days.
- Drag to reorder (`sortable.ts`, a Svelte action on any list whose children carry `data-sort-id`): tasks in a project or the Inbox, sub-tasks in a task, and the sub-project list on a project page. A mouse drags after moving a few pixels; a finger presses and holds (350 ms), so a swipe still scrolls. A task carries its sub-tasks; completed tasks stay put. It reorders within one list only: not between sections, not in or out of a parent task, and not on Today or Upcoming, whose order comes from time and priority. The Order buttons in a task remain.
- Phase 2, built: sync (`sync.ts`, run by `syncer.svelte.ts`, set up in Settings) and the Today panel inside Gyokan (`?embed=gyokan`, `gyokan.svelte.ts`, `Reading.svelte`; Gyokan's side is the `kyo` block in its index.html).
- Built ahead of phase 4: long-press (and menu) add from Gyokan, Kikitori, the hub's articles and the hub's game library, and tasks that open their book, video, article or game. Not built: tasks completing themselves from reading or watching.
- Today lists what was finished that day under "Completed today" (`doneOn`, `repeatedOn` in `queries.ts`), repeating tasks included; the list is empty again the next day and nothing is deleted. Kikitori marks videos watched (greyed, kept) from its hold menu, in the library, the feed and My playlists.
- Phase 2, not built yet: the nightly job in `dandori-data` that folds old change files into `snapshot.json` (the app already reads a snapshot) and the inbox folder. Claude's access is `tools/claude.mjs` (see above). Todoist import was dropped: Jordan is starting from scratch.
- Sync has only been run against a stand-in for GitHub in tests, never against the real API, and nothing has been tried on a real iPhone or iPad yet.

## How the Gyokan panel talks to Gyokan

Messages between the frame and its parent, same origin only. Gyokan sends `gyokan:today` (page goals, reading plan and the wording for them); the panel sends `dandori:ready`, `dandori:open-book` {id}, `dandori:open-video` {hash}, `dandori:open-game` {url}, `dandori:replan`, `dandori:shelf`. Gyokan keeps drawing its own 今日 underneath and only swaps the panel in after `dandori:ready`.

## How the media apps hand over tasks

Gyokan (books), Kikitori v2 (videos) and the hub's articles page and game library (jphub) share this site's storage. Each appends `{ kind: 'book' | 'video' | 'article' | 'game', title, date: 'YYYY-MM-DD', url?, thumb?, ref? }` to the localStorage entry `dandori.inbox`; `inbox.ts` empties it (on start, on the `storage` event, on coming to the front) and `addFromInbox` makes tasks with a `link`. The same item is not added twice for one day. A linked task shows an Open button: inside Gyokan it asks the ereader to open the book (`dandori:open-book`), the video (`dandori:open-video` {hash}) or the game's page in the ゲーム tab (`dandori:open-game` {url}, the hub library address of that game); elsewhere it opens the web address.

## Phases

1. Core app on one device. 2. Sync, the 今日 panel in Gyokan, Claude access. 3. Pro parity and switch-over from Todoist. 4. Media integrations, long-press add for books and videos. 5. Extras.
