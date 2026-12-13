# 段取り Dandori

A personal task app that runs in the browser: https://jorddam.github.io/dandori/

Open it on a phone, tablet or computer and add it to the Home Screen or Dock.

## How it is put together

- **This repository** holds the app. Every push to `main` is tested, built and published to GitHub Pages by `.github/workflows/deploy.yml`.
- **`dandori-data`** (private) holds the tasks. Each device keeps a full local copy and syncs its changes through that repository.
- Nothing else runs anywhere: no server, no outside service.

## Working on it

```
npm install
npm run dev      # local preview
npm test         # unit tests
npm run check    # type checks
npm run build    # what gets published
```

## Status

Phase 1 of 5 is built: tasks, sub-tasks, projects, sections, labels, priorities, quick add with natural-language dates and repeats, Inbox, Today, Upcoming, search, undo, and offline use, all on one device. Tasks are stored in the browser only until sync (phase 2) is built; Settings can save and restore a backup file.

Still to come: sync between devices, Todoist import, filters, board and calendar layouts, and the links to Gyokan and Kikitori.
