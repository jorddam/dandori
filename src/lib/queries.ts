// The lists the pages show, worked out from the current data.
import type { Id, Task } from './types'
import { addDays, today as dayOf } from './dates'
import { isNote, live, type Snapshot } from './store.svelte'

/** Order inside one day: timed tasks first by time, then by priority, then by their own order. */
export function byDay(a: Task, b: Task): number {
  const ta = a.due?.time ?? '99', tb = b.due?.time ?? '99'
  return ta < tb ? -1 : ta > tb ? 1 : a.priority - b.priority || (a.order < b.order ? -1 : a.order > b.order ? 1 : 0)
}
const open = (s: Snapshot) => s.tasks.filter(t => !t.completedAt && t.due && !isNote(t) && live(t, s))
export function overdue(s: Snapshot, today: string): Task[] {
  return open(s).filter(t => t.due!.date < today).sort((a, b) => (a.due!.date < b.due!.date ? -1 : a.due!.date > b.due!.date ? 1 : byDay(a, b)))
}
export function onDay(s: Snapshot, date: string): Task[] { return open(s).filter(t => t.due!.date === date).sort(byDay) }
export function todayCount(s: Snapshot, today: string): number { return open(s).filter(t => t.due!.date <= today).length }
export function days(from: string, n: number): string[] { return Array.from({ length: n }, (_, i) => addDays(from, i)) }
export function withLabel(s: Snapshot, labelId: Id, done: boolean): Task[] {
  return s.tasks.filter(t => t.labels.includes(labelId) && live(t, s) && (done || !t.completedAt))
}
export function search(s: Snapshot, q: string, done = false): Task[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return []
  return s.tasks.filter(t => (done || !t.completedAt) && live(t, s) && words.every(w => t.content.toLowerCase().includes(w) || t.description.toLowerCase().includes(w))).slice(0, 200)
}

/** Projects as an indented list, parents before their children. Archived projects are left out unless asked for. */
export function projectTree(s: Snapshot, archived = false): { project: Snapshot['projects'][number]; depth: number }[] {
  const out: { project: Snapshot['projects'][number]; depth: number }[] = []
  const walk = (parent: Id | null, depth: number) => {
    for (const p of s.projects) {
      const up = p.parentId && s.projectById.has(p.parentId) ? p.parentId : null
      if (up === parent && p.archived === archived) { out.push({ project: p, depth }); walk(p.id, depth + 1) }
    }
  }
  walk(null, 0)
  // an archived project whose parent is still in use would be skipped by the walk above
  if (archived) for (const p of s.projects) if (p.archived && !out.some(x => x.project.id === p.id)) out.push({ project: p, depth: 0 })
  return out
}

/** Tasks finished on the given day, latest first: what the Today page shows under "Completed today". */
export function doneOn(s: Snapshot, date: string): Task[] {
  return s.tasks.filter(t => t.completedAt && dayOf(new Date(t.completedAt)) === date && live(t, s)).sort((a, b) => b.completedAt! - a.completedAt!)
}
/** Repeating tasks ticked off on the given day. They are open again with their next date, so they are listed from the completion records. */
export function repeatedOn(s: Snapshot, date: string): Task[] {
  const seen = new Set<Id>(), out: Task[] = []
  for (const c of [...s.completions].sort((a, b) => b.at - a.at)) {
    const t = s.byId.get(c.taskId)
    if (t && !t.completedAt && !seen.has(t.id) && dayOf(new Date(c.at)) === date && live(t, s)) { seen.add(t.id); out.push(t) }
  }
  return out
}
