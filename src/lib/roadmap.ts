// The roadmap: one project drawn as a tree of tiles that flows left to right into the project itself (the goal).
// Nothing here changes data. A tile's own sub-projects and tasks are its steps; `needs` adds links to work that lives
// somewhere else, so one task can be a step in several trees while staying a single record.
//   - what feeds the goal directly are branches: each gets one row, and rows can be worked in parallel
//   - inside a branch everything is one chain, in list order: a tile's steps sit just before it, and each tile unlocks the next
//   - a tile below the branches starts folded, so a big project reads as a few short rows; opening one spreads its steps into the row
import type { Id, Project, Task } from './types'
import type { Snapshot } from './store.svelte'

export type Kind = 'project' | 'task'
export interface Tile {
  key: string                // the id for a tile at its home; "id@owner" for a link shown inside another item
  id: Id
  kind: Kind
  title: string
  color: string | null       // a project's colour
  done: boolean
  state: 'done' | 'ready' | 'locked'
  owner: Id | null           // set on a link: the item whose `needs` holds it
  parent: Id | null          // what the tile sits in: its project or parent task at home, its owner for a link
  goal: boolean
  col: number
  row: number
  doneN: number              // finished steps inside it, through every level, drawn or folded away
  total: number
  open: boolean              // its steps are drawn in the row
  foldable: boolean          // it has steps, so it can be opened and folded
  places: number             // how many tiles this record has across every tree: home plus links
}
export interface Edge { from: string; to: string; done: boolean; locked: boolean }
/** The stretch of a row taken by an opened tile and its steps, so the page can draw them as one group. */
export interface Band { key: string; row: number; from: number; to: number }
export interface Roadmap { tiles: Tile[]; edges: Edge[]; bands: Band[]; cols: number; rows: number }
/** Is this tile opened? `depth` is 1 for a branch. */
export type Opened = (id: Id, depth: number) => boolean
const branchesOpen: Opened = (_id, depth) => depth <= 1

const note = (t: Task) => t.content.startsWith('* ')
export function entity(s: Snapshot, id: Id): Project | Task | undefined { return s.projectById.get(id) ?? s.byId.get(id) }
export const kindOf = (s: Snapshot, id: Id): Kind | null => (s.projectById.has(id) ? 'project' : s.byId.has(id) ? 'task' : null)
const finished = (s: Snapshot, id: Id) => !!entity(s, id)?.completedAt

/** The links of an item that still point at something, each once. */
export function needsOf(s: Snapshot, id: Id): Id[] {
  const out: Id[] = []
  for (const n of entity(s, id)?.needs ?? []) if (n !== id && entity(s, n) && !out.includes(n)) out.push(n)
  return out
}
/** An item's own steps, in order: a project's sub-projects and then its top-level tasks, or a task's sub-tasks. */
export function stepsOf(s: Snapshot, id: Id, showDone = true): Id[] {
  if (s.projectById.has(id)) return [
    ...s.projects.filter(p => p.parentId === id && !p.archived).map(p => p.id),
    ...s.tasks.filter(t => t.projectId === id && !(t.parentId && s.byId.has(t.parentId)) && !note(t) && (showDone || !t.completedAt)).map(t => t.id),
  ]
  return (s.children.get(id) || []).filter(t => !note(t) && (showDone || !t.completedAt)).map(t => t.id)
}
/** A title that starts with a short code ("JS-1 · Study 01") split into the code and the words, so the code can be shown as a tag. */
export function splitCode(title: string): { code: string; text: string } {
  const m = /^([A-Z][A-Z0-9]{0,4}(?:-\d+)?)\s*[·:]\s*(.+)$/.exec(title)
  return m ? { code: m[1], text: m[2] } : { code: '', text: title }
}
/** Everything inside a project, through every level, that has been put in a day's view: [id, the day], in tree order. */
export function viewOf(s: Snapshot, goalId: Id): [Id, string][] {
  const out: [Id, string][] = [], seen = new Set<Id>([goalId])
  const walk = (id: Id, depth: number) => {
    if (depth > 12) return
    for (const c of stepsOf(s, id)) {
      if (seen.has(c)) continue
      seen.add(c)
      const day = entity(s, c)?.viewOn
      if (day) out.push([c, day])
      walk(c, depth + 1)
    }
  }
  walk(goalId, 0)
  return out
}
/** Where an item lives: its parent task, else its project; for a project, the project above it. */
export function containerOf(s: Snapshot, id: Id): Id | null {
  const t = s.byId.get(id)
  if (t) return t.parentId && s.byId.has(t.parentId) ? t.parentId : t.projectId
  const p = s.projectById.get(id)
  return p?.parentId && s.projectById.has(p.parentId) ? p.parentId : null
}
/** Every item that links to this one. */
export function linkOwners(s: Snapshot, id: Id): Id[] {
  const out: Id[] = []
  for (const e of [...s.projects, ...s.tasks]) if (e.id !== id && e.needs?.includes(id)) out.push(e.id)
  return out
}
/** Would "owner needs id" make something wait on itself? True when owner is id, or is already inside or before id. */
export function wouldLoop(s: Snapshot, owner: Id, id: Id): boolean {
  if (owner === id) return true
  const seen = new Set<Id>()
  const reach = (x: Id): boolean => {
    if (x === owner) return true
    if (seen.has(x)) return false
    seen.add(x)
    return [...needsOf(s, x), ...stepsOf(s, x)].some(reach)
  }
  return reach(id)
}

export function build(s: Snapshot, goalId: Id, showDone = true, opened: Opened = branchesOpen): Roadmap {
  const tiles = new Map<string, Tile>(), bands: Band[] = [], edges: Edge[] = []
  if (!s.projectById.has(goalId)) return { tiles: [], edges, bands, cols: 0, rows: 0 }
  const tile = (key: string, id: Id, owner: Id | null, parent: Id | null): Tile => {
    const e = entity(s, id)!, kind: Kind = e.type === 'project' ? 'project' : 'task'
    const t: Tile = { key, id, kind, title: e.type === 'project' ? e.name : e.content, color: e.type === 'project' ? e.color : null, done: !!e.completedAt,
      state: 'locked', owner, parent, goal: id === goalId && !owner, col: 0, row: 0, doneN: 0, total: 0, open: false, foldable: false, places: 1 + linkOwners(s, id).length }
    tiles.set(key, t)
    return t
  }
  // what is drawn in front of an item: its links, then its own steps. `path` holds what is above it, so a tree never draws itself inside itself
  const feeders = (id: Id, path: Set<Id>) => [
    ...needsOf(s, id).filter(n => !path.has(n) && (showDone || !finished(s, n))).map(n => ({ id: n, key: n + '@' + id, link: true })),
    ...stepsOf(s, id, showDone).filter(c => !path.has(c)).map(c => ({ id: c, key: c, link: false })),
  ]
  // every step inside an item, through every level, whether or not it is drawn: the count on a folded tile has to be honest
  const inside = (id: Id, path: Set<Id>, depth: number): [number, number] => {
    let done = 0, total = 0
    if (depth > 8) return [0, 0]
    for (const x of feeders(id, path)) {
      total++; if (finished(s, x.id)) done++
      if (!x.link) { const [d, n] = inside(x.id, new Set([...path, x.id]), depth + 1); done += d; total += n }
    }
    return [done, total]
  }
  // lays an item's row out as one chain: for each step, whatever is inside it (when opened), then the step itself
  const line = (id: Id, path: Set<Id>, depth: number, out: Tile[]) => {
    for (const x of feeders(id, path)) {
      const t = tile(x.key, x.id, x.link ? id : null, id), start = out.length
      if (!x.link && depth <= 8) {
        const p = new Set([...path, x.id])
        ;[t.doneN, t.total] = inside(x.id, p, depth)
        t.foldable = t.total > 0
        t.open = t.foldable && opened(x.id, depth)
        if (t.open) line(x.id, p, depth + 1, out)
      }
      out.push(t)
      if (t.open && depth > 1) bands.push({ key: t.key, row: 0, from: start, to: out.length - 1 })
    }
  }
  const goal = tile(goalId, goalId, null, containerOf(s, goalId))
  const top = new Set([goalId])
  ;[goal.doneN, goal.total] = inside(goalId, top, 1)
  goal.open = true
  const rows: Tile[][] = []
  for (const b of feeders(goalId, top)) {
    const t = tile(b.key, b.id, b.link ? goalId : null, goalId), out: Tile[] = [], n0 = bands.length
    if (!b.link) {
      const p = new Set([goalId, b.id])
      ;[t.doneN, t.total] = inside(b.id, p, 2)
      t.foldable = t.total > 0
      t.open = t.foldable && opened(b.id, 1)
      if (t.open) line(b.id, p, 2, out)
    }
    out.push(t)
    for (const band of bands.slice(n0)) band.row = rows.length
    rows.push(out)
  }
  // columns count back from the goal, so every row ends against it on the right
  const longest = Math.max(0, ...rows.map(r => r.length))
  rows.forEach((r, y) => {
    const shift = longest - r.length
    r.forEach((t, i) => {
      t.row = y; t.col = shift + i
      t.state = t.done ? 'done' : i === 0 || r[i - 1].done ? 'ready' : 'locked'
      edges.push({ from: t.key, to: i === r.length - 1 ? goalId : r[i + 1].key, done: t.done, locked: t.state === 'locked' })
    })
    for (const band of bands) if (band.row === y) { band.from += shift; band.to += shift }
  })
  goal.col = longest; goal.row = rows.length ? (rows.length - 1) / 2 : 0
  goal.state = goal.done ? 'done' : rows.every(r => r[r.length - 1].done) ? 'ready' : 'locked'
  return { tiles: [...tiles.values()], edges, bands, cols: longest + 1, rows: Math.max(1, rows.length) }
}
