// The roadmap: one project drawn as a tree of tiles that flows left to right into the project itself (the goal).
// Nothing here changes data. A tile's own sub-projects and tasks are its steps; `needs` adds links to work that lives
// somewhere else, so one task can be a step in several trees while staying a single record.
//   - what feeds the goal directly are branches: they can be worked in parallel
//   - what feeds anything else is a chain: each step unlocks the next, in list order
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
  doneN: number              // finished tiles among the steps drawn under it
  total: number
  places: number             // how many tiles this record has across every tree: home plus links
}
export interface Edge { from: string; to: string; done: boolean; locked: boolean }
export interface Roadmap { tiles: Tile[]; edges: Edge[]; cols: number; rows: number }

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

export function build(s: Snapshot, goalId: Id, showDone = true): Roadmap {
  const tiles = new Map<string, Tile>(), succ = new Map<string, string>(), pred = new Map<string, string[]>(), under = new Map<string, string[]>()
  const join = (a: string, b: string) => { succ.set(a, b); const l = pred.get(b); if (l) l.push(a); else pred.set(b, [a]) }
  const tile = (key: string, id: Id, owner: Id | null, parent: Id | null) => {
    const e = entity(s, id)!, kind: Kind = e.type === 'project' ? 'project' : 'task'
    tiles.set(key, { key, id, kind, title: e.type === 'project' ? e.name : e.content, color: e.type === 'project' ? e.color : null, done: !!e.completedAt,
      state: 'locked', owner, parent, goal: id === goalId && !owner, col: 0, row: 0, doneN: 0, total: 0, places: 1 + linkOwners(s, id).length })
  }
  // walks an item's steps; `path` holds what is above it, so a tree can never draw itself inside itself
  const walk = (id: Id, key: string, path: Set<Id>, depth: number): string[] => {
    const below: string[] = []
    if (depth > 8) return below
    const seq = [
      ...needsOf(s, id).filter(n => !path.has(n) && (showDone || !finished(s, n))).map(n => ({ id: n, key: n + '@' + id, link: true })),
      ...stepsOf(s, id, showDone).filter(c => !path.has(c)).map(c => ({ id: c, key: c, link: false })),
    ]
    seq.forEach((x, i) => {
      tile(x.key, x.id, x.link ? id : null, id)
      join(x.key, id === goalId || i === seq.length - 1 ? key : seq[i + 1].key)
      below.push(x.key)
      if (!x.link) below.push(...walk(x.id, x.key, new Set([...path, x.id]), depth + 1))
    })
    under.set(key, below)
    return below
  }
  if (!s.projectById.has(goalId)) return { tiles: [], edges: [], cols: 0, rows: 0 }
  tile(goalId, goalId, null, containerOf(s, goalId))
  walk(goalId, goalId, new Set([goalId]), 0)

  for (const t of tiles.values()) {
    t.state = t.done ? 'done' : (pred.get(t.key) || []).every(p => tiles.get(p)!.done) ? 'ready' : 'locked'
    const b = under.get(t.key) || []
    t.total = b.length; t.doneN = b.filter(k => tiles.get(k)!.done).length
  }
  // columns: distance from the goal, so everything lines up against it on the right
  const dist = new Map<string, number>()
  const far = (k: string): number => { const d = dist.get(k); if (d != null) return d; const n = succ.has(k) ? 1 + far(succ.get(k)!) : 0; dist.set(k, n); return n }
  let maxD = 0
  for (const k of tiles.keys()) maxD = Math.max(maxD, far(k))
  // rows: a chain stays on one row; every other thing feeding a tile gets a row of its own below
  const row = new Map<string, number>()
  let next = 0
  const place = (k: string, r: number) => { row.set(k, r); (pred.get(k) || []).forEach((p, i) => place(p, i === 0 ? r : next++)) }
  const branches = pred.get(goalId) || []
  for (const b of branches) place(b, next++)
  row.set(goalId, branches.length ? branches.reduce((a, b) => a + row.get(b)!, 0) / branches.length : 0)
  for (const t of tiles.values()) { t.col = maxD - dist.get(t.key)!; t.row = row.get(t.key) ?? 0 }
  const edges: Edge[] = [...succ].map(([from, to]) => ({ from, to, done: tiles.get(from)!.done, locked: tiles.get(from)!.state === 'locked' }))
  return { tiles: [...tiles.values()], edges, cols: maxD + 1, rows: Math.max(1, next) }
}
