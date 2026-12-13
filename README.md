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

Built so far: the core app (tasks, sub-tasks, projects, sections, labels, priorities, quick add with natural-language dates and repeats, Inbox, Today, Upcoming, search, undo, offline use), sync between devices through `dandori-data` (turned on in Settings with a GitHub token), and the Today panel shown inside the Gyokan ereader.

Still to come: Claude's access, filters, board and calendar layouts, and the links to books and videos.
