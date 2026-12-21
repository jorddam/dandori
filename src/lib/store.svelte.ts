// Everything the screens show comes from here, and every edit goes through `commit`, which turns it into change
// records, applies them, saves them, and remembers how to undo them. Sync (phase 2) will send and receive the same records.
import type { Change, Completion, Due, Entity, Id, Label, Link, Op, Priority, Project, Section, Task } from './types'
import { INBOX } from './types'
import { applyOp, applyOps, mergeEntity } from './merge'
import { Clock } from './hlc'
import { after, before, between as betweenOrders } from './order'
import { nextDue } from './recurrence'
import { today as todayISO } from './dates'
import * as db from './db'
import { containerOf, kindOf, linkOwners, needsOf, wouldLoop } from './roadmap'

const ents = new Map<Id, Entity>()
let clock = new Clock('boot')
let rev = $state(0)
export const status = $state({ ready: false, memoryOnly: false, error: '' })

export interface Snapshot {
  tasks: Task[]                       // every task that is not deleted and whose project still exists
  byId: Map<Id, Task>
  children: Map<Id, Task[]>           // sub-tasks by parent, in order
  projects: Project[]                 // not deleted, in order (archived ones included)
  projectById: Map<Id, Project>
  sections: Section[]
  labels: Label[]
  labelById: Map<Id, Label>
  completions: Completion[]
}
const byOrder = (a: { order: string; id: Id }, b: { order: string; id: Id }) => (a.order < b.order ? -1 : a.order > b.order ? 1 : a.id < b.id ? -1 : 1)

function build(): Snapshot {
  const s: Snapshot = { tasks: [], byId: new Map(), children: new Map(), projects: [], projectById: new Map(), sections: [], labels: [], labelById: new Map(), completions: [] }
  for (const e of ents.values()) {
    if (e.deleted) continue
    if (e.type === 'project') { s.projects.push(e); s.projectById.set(e.id, e) }
    else if (e.type === 'section') s.sections.push(e)
    else if (e.type === 'label') { s.labels.push(e); s.labelById.set(e.id, e) }
    else if (e.type === 'completion') s.completions.push(e)
  }
  for (const e of ents.values()) if (e.type === 'task' && !e.deleted && (e.projectId === INBOX || s.projectById.has(e.projectId))) { s.tasks.push(e); s.byId.set(e.id, e) }
  s.tasks.sort(byOrder); s.projects.sort(byOrder); s.sections.sort(byOrder); s.labels.sort(byOrder)
  for (const t of s.tasks) if (t.parentId && s.byId.has(t.parentId)) { const list = s.children.get(t.parentId); if (list) list.push(t); else s.children.set(t.parentId, [t]) }
  return s
}
let snap = build()
/** The current data. Reading it inside a component or a derived value makes that code re-run after every change. */
export function data(): Snapshot { void rev; return snap }

function deviceId(): string {
  try {
    let d = localStorage.getItem('dandori.device')
    if (!d) { d = Math.random().toString(36).slice(2, 8).padEnd(6, '0'); localStorage.setItem('dandori.device', d) }
    return d
  } catch { return 'nostore' }
}

export async function boot(): Promise<void> {
  clock = new Clock(deviceId())
  try {
    for (const e of await db.loadEntities()) { ents.set(e.id, e); for (const f in e._t) clock.observe(e._t[f]) }
  } catch (err) {
    status.memoryOnly = true
    status.error = 'This browser would not open the on-device database, so nothing will be saved. ' + String((err as Error)?.message || err)
  }
  snap = build(); rev++
  status.ready = true
  // ask the browser not to clear this site's storage when the device runs low on space
  try { if (navigator.storage?.persist) void navigator.storage.persist() } catch { /* not supported: nothing to do */ }
}

// ---- changes and undo -----------------------------------------------------------------------------------------------
interface Undo { label: string; inverse: Change[] }
export const undoState = $state<{ current: Undo | null }>({ current: null })
let undoTimer: ReturnType<typeof setTimeout> | undefined

function commit(changes: Change[], label?: string): void {
  if (!changes.length) return
  const ops: Op[] = [], touched = new Map<Id, Entity>(), inverse: Change[] = []
  for (const c of changes) {
    const cur = ents.get(c.k)
    if (!cur) inverse.unshift({ e: c.e, k: c.k, f: { deleted: true } })      // undoing a creation removes the record again
    else { const prev: Record<string, unknown> = {}; for (const f in c.f) prev[f] = (cur as unknown as Record<string, unknown>)[f]; inverse.unshift({ e: c.e, k: c.k, f: prev }) }
    const op: Op = { id: clock.next(), ...c }, next = applyOp(cur, op)
    ents.set(c.k, next); touched.set(c.k, next); ops.push(op)
  }
  snap = build(); rev++
  if (status.memoryOnly) memOutbox.push(...ops)
  else db.save([...touched.values()], ops).catch(err => { status.error = 'Could not save the last change: ' + String(err?.message || err) })
  changed?.()
  // an Undo button only ever refers to the latest change, so any newer change retires it
  clearTimeout(undoTimer)
  undoState.current = label ? { label, inverse } : null
  if (label) undoTimer = setTimeout(() => { undoState.current = null }, 6000)
}
export function undo(): void {
  const u = undoState.current
  if (!u) return
  undoState.current = null; clearTimeout(undoTimer)
  commit(u.inverse)
}
export function dismissUndo(): void { undoState.current = null; clearTimeout(undoTimer) }

// ---- sync hooks: the change records waiting to be sent, and taking in records from other devices ---------------------------
let memOutbox: Op[] = []
let changed: (() => void) | null = null
export function onLocalChange(fn: () => void): void { changed = fn }
export const device = () => clock.device
export async function outbox(): Promise<Op[]> { return status.memoryOnly ? [...memOutbox] : db.loadOps() }
export async function sent(ids: string[]): Promise<void> {
  if (status.memoryOnly) { const gone = new Set(ids); memOutbox = memOutbox.filter(o => !gone.has(o.id)) } else await db.deleteOps(ids)
}
async function took(ids: Set<Id>): Promise<void> {
  if (!ids.size) return
  snap = build(); rev++
  if (!status.memoryOnly) await db.save([...ids].map(id => ents.get(id)!), [])
}
export async function receive(ops: Op[]): Promise<void> {
  for (const o of ops) clock.observe(o.id)
  await took(applyOps(ents, ops))
}
export async function receiveEntities(list: Entity[]): Promise<void> {
  const ids = new Set<Id>()
  for (const r of list) {
    if (!r || typeof r.id !== 'string' || !r._t) continue
    for (const f in r._t) clock.observe(r._t[f])
    const cur = ents.get(r.id), next = mergeEntity(cur, r)
    if (next !== cur) { ents.set(r.id, next); ids.add(r.id) }
  }
  await took(ids)
}

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
const set = (e: Entity['type'], k: Id, f: Record<string, unknown>): Change => ({ e, k, f })

// ---- reading helpers ----------------------------------------------------------------------------------------------
export const isNote = (t: Task) => t.content.startsWith('* ')
export function descendants(id: Id, s: Snapshot = snap): Task[] {
  const out: Task[] = []
  const walk = (p: Id) => { for (const c of s.children.get(p) || []) { out.push(c); walk(c.id) } }
  walk(id)
  return out
}
/** Top-level tasks of a project (or of one of its sections), in order. */
export function roots(projectId: Id, sectionId: Id | null, s: Snapshot = snap): Task[] {
  return s.tasks.filter(t => t.projectId === projectId && (t.sectionId ?? null) === sectionId && !(t.parentId && s.byId.has(t.parentId)))
}
const lastOrder = (list: { order: string }[]) => (list.length ? list[list.length - 1].order : null)
/** Is the task in a project that is still in use? Archived projects keep their tasks out of Today, Upcoming and search. */
export function live(t: Task, s: Snapshot = snap): boolean { return t.projectId === INBOX || !s.projectById.get(t.projectId)?.archived }
export function projectName(id: Id, s: Snapshot = snap): string { return id === INBOX ? 'Inbox' : s.projectById.get(id)?.name ?? '' }
export function childProjects(parentId: Id | null, s: Snapshot = snap): Project[] {
  return s.projects.filter(p => (p.parentId && s.projectById.has(p.parentId) ? p.parentId : null) === parentId)
}
export function openCount(projectId: Id, s: Snapshot = snap): number {
  let n = 0
  for (const t of s.tasks) if (t.projectId === projectId && !t.completedAt && !isNote(t)) n++
  return n
}
/** A project and every project below it, at any depth. */
export function projectAndBelow(id: Id, s: Snapshot = snap): Set<Id> {
  const ids = new Set<Id>([id])
  for (let grew = true; grew;) { grew = false; for (const p of s.projects) if (p.parentId && ids.has(p.parentId) && !ids.has(p.id)) { ids.add(p.id); grew = true } }
  return ids
}
/** Open tasks in a project and in its sub-projects that are still in use: the number a sub-project row shows. */
export function openCountDeep(projectId: Id, s: Snapshot = snap): number {
  const ids = projectAndBelow(projectId, s)
  for (const id of [...ids]) if (id !== projectId && s.projectById.get(id)?.archived) for (const x of projectAndBelow(id, s)) ids.delete(x)
  let n = 0
  for (const t of s.tasks) if (ids.has(t.projectId) && !t.completedAt && !isNote(t)) n++
  return n
}
/** The projects above this one, outermost first: the trail shown over a sub-project's name. */
export function projectPath(id: Id, s: Snapshot = snap): Project[] {
  const out: Project[] = [], seen = new Set<Id>([id])
  for (let p = s.projectById.get(id); p?.parentId && !seen.has(p.parentId);) {
    const up = s.projectById.get(p.parentId)
    if (!up) break
    out.unshift(up); seen.add(up.id); p = up
  }
  return out
}
/** The first line of a project's notes, shown under its name in lists. */
export const projectSummary = (p: Project) => (p.description ?? '').split('\n', 1)[0].replace(/^#+\s*/, '').trim()

// ---- tasks ----------------------------------------------------------------------------------------------------------
export interface NewTask {
  content: string; description?: string; projectId?: Id; sectionId?: Id | null; parentId?: Id | null
  priority?: Priority; labels?: Id[]; due?: Due | null; link?: Link | null
}
export function addTask(t: NewTask): Id {
  const id = newId(), parent = t.parentId ? snap.byId.get(t.parentId) : undefined
  const projectId = parent ? parent.projectId : t.projectId ?? INBOX, sectionId = parent ? parent.sectionId : t.sectionId ?? null
  const siblings = parent ? snap.children.get(parent.id) || [] : roots(projectId, sectionId)
  commit([set('task', id, {
    content: t.content, description: t.description ?? '', projectId, sectionId, parentId: parent ? parent.id : null,
    order: after(lastOrder(siblings)), priority: t.priority ?? 4, labels: t.labels ?? [], due: t.due ?? null, link: t.link ?? null,
    completedAt: null, createdAt: Date.now(), collapsed: false, deleted: false,
  })])
  return id
}
export function updateTask(id: Id, f: Partial<Task>, label?: string): void { if (snap.byId.has(id)) commit([set('task', id, f as Record<string, unknown>)], label) }

export function completeTask(id: Id): void {
  const t = snap.byId.get(id)
  if (!t || t.completedAt) return
  const now = Date.now(), day = todayISO(), kids = descendants(id)
  const next = t.due?.recur ? nextDue(t.due.recur, t.due.date, day) : null
  if (t.due && next) {
    // A repeating task moves to its next date. The completion is filed under the date it was due,
    // so completing the same occurrence on two devices counts once.
    commit([
      set('completion', `c:${id}:${t.due.date}`, { taskId: id, date: t.due.date, at: now, deleted: false }),
      set('task', id, { due: { ...t.due, date: next } }),
      ...kids.filter(k => k.completedAt).map(k => set('task', k.id, { completedAt: null })),   // its sub-tasks start over
    ], 'Completed')
    return
  }
  commit([
    set('completion', `c:${id}:${now}`, { taskId: id, date: t.due?.date ?? null, at: now, deleted: false }),
    set('task', id, { completedAt: now }),
    ...kids.filter(k => !k.completedAt).map(k => set('task', k.id, { completedAt: now })),
  ], 'Completed')
}
export function uncompleteTask(id: Id): void {
  const t = snap.byId.get(id)
  if (!t || !t.completedAt) return
  // the record of this completion goes too: a reopened task was not done after all
  const changes = [set('task', id, { completedAt: null }), ...snap.completions.filter(c => c.taskId === id && c.at === t.completedAt).map(c => set('completion', c.id, { deleted: true }))]
  // a sub-task cannot be open inside a completed parent
  for (let p = t.parentId ? snap.byId.get(t.parentId) : undefined; p; p = p.parentId ? snap.byId.get(p.parentId) : undefined) if (p.completedAt) changes.push(set('task', p.id, { completedAt: null }))
  commit(changes)
}
export function deleteTask(id: Id): void {
  const t = snap.byId.get(id)
  if (t) commit([t, ...descendants(id)].map(x => set('task', x.id, { deleted: true })), 'Task deleted')
}
export function duplicateTask(id: Id): Id | null {
  const t = snap.byId.get(id)
  if (!t) return null
  const map = new Map<Id, Id>([[id, newId()]]), all = [t, ...descendants(id)]
  for (const x of all) if (!map.has(x.id)) map.set(x.id, newId())
  const siblings = t.parentId ? snap.children.get(t.parentId) || [] : roots(t.projectId, t.sectionId)
  const i = siblings.findIndex(x => x.id === id), nextSib = siblings[i + 1]
  commit(all.map(x => set('task', map.get(x.id)!, {
    content: x.content, description: x.description, projectId: x.projectId, sectionId: x.sectionId,
    parentId: x.id === id ? x.parentId : map.get(x.parentId!) ?? null,
    order: x.id === id ? betweenOrders(t.order, nextSib?.order ?? null) : x.order,
    priority: x.priority, labels: [...x.labels], due: x.due ? { ...x.due } : null, link: x.link ? { ...x.link } : null, completedAt: null, createdAt: Date.now(), collapsed: x.collapsed, deleted: false,
  })), 'Task duplicated')
  return map.get(id)!
}

/** Moves a task, with its sub-tasks, to another project or section. It becomes a top-level task there. */
export function moveTask(id: Id, projectId: Id, sectionId: Id | null): void {
  const t = snap.byId.get(id)
  if (!t || (t.projectId === projectId && (t.sectionId ?? null) === sectionId && !t.parentId)) return
  commit([
    set('task', id, { projectId, sectionId, parentId: null, order: after(lastOrder(roots(projectId, sectionId))) }),
    ...descendants(id).map(k => set('task', k.id, { projectId, sectionId })),
  ], `Moved to ${projectName(projectId)}`)
}
export function setDue(ids: Id[], due: Due | null, label = 'Date changed'): void {
  commit(ids.filter(id => snap.byId.has(id)).map(id => set('task', id, { due })), label)
}
/** Moves a list of tasks to one day, keeping each task's time and repeat rule. */
export function reschedule(ids: Id[], date: string): void {
  const changes: Change[] = []
  for (const id of ids) { const t = snap.byId.get(id); if (t) changes.push(set('task', id, { due: t.due ? { ...t.due, date } : { date } })) }
  commit(changes, changes.length === 1 ? 'Rescheduled' : `${changes.length} tasks rescheduled`)
}
/** Moves a task one place up or down among its open neighbours, or to the top of its list. */
export function nudgeTask(id: Id, to: 'up' | 'down' | 'top'): void {
  const t = snap.byId.get(id)
  if (!t) return
  const list = (t.parentId && snap.byId.has(t.parentId) ? snap.children.get(t.parentId) || [] : roots(t.projectId, t.sectionId)).filter(x => !x.completedAt || x.id === id)
  const i = list.findIndex(x => x.id === id)
  let order: string | null = null
  if (to === 'top' && i > 0) order = before(list[0].order)
  else if (to === 'up' && i > 0) order = betweenOrders(list[i - 2]?.order ?? null, list[i - 1].order)
  else if (to === 'down' && i >= 0 && i < list.length - 1) order = betweenOrders(list[i + 1].order, list[i + 2]?.order ?? null)
  if (order) commit([set('task', id, { order })])
}
/** A position for `id` between its new neighbours in `ids`. When the neighbours have no room between them (two rows that
 *  were given the same position on different devices), the whole list gets fresh positions instead. */
function dropChanges(e: 'task' | 'project', id: Id, ids: Id[], orderOf: (x: Id) => string | undefined): Change[] {
  const k = ids.indexOf(id)
  if (k < 0) return []
  const prev = k > 0 ? orderOf(ids[k - 1]) ?? null : null, next = k < ids.length - 1 ? orderOf(ids[k + 1]) ?? null : null
  if (prev == null || next == null || prev < next) {
    const order = betweenOrders(prev, next)
    return order === orderOf(id) ? [] : [set(e, id, { order })]
  }
  const out: Change[] = []
  let last: string | null = null
  for (const x of ids) { last = after(last); if (orderOf(x) !== last) out.push(set(e, x, { order: last })) }
  return out
}
/** Puts a dragged task in its new place. `ids` is its list of open neighbours, itself included, in the new order. */
export function placeTask(id: Id, ids: Id[]): void { commit(dropChanges('task', id, ids, x => snap.byId.get(x)?.order)) }
/** Puts a dragged project in its new place among its siblings. */
export function placeProject(id: Id, ids: Id[]): void { commit(dropChanges('project', id, ids, x => snap.projectById.get(x)?.order)) }
export function nudgeSection(id: Id, to: 'up' | 'down'): void {
  const s = snap.sections.find(x => x.id === id)
  if (!s) return
  const list = snap.sections.filter(x => x.projectId === s.projectId), i = list.findIndex(x => x.id === id)
  const order = to === 'up' && i > 0 ? betweenOrders(list[i - 2]?.order ?? null, list[i - 1].order)
    : to === 'down' && i < list.length - 1 ? betweenOrders(list[i + 1].order, list[i + 2]?.order ?? null) : null
  if (order) commit([set('section', id, { order })])
}
export function toggleCollapsed(id: Id): void { const t = snap.byId.get(id); if (t) commit([set('task', id, { collapsed: !t.collapsed })]) }

// ---- things sent over from the media apps ---------------------------------------------------------------------------------
export interface InboxItem { kind: Link['kind']; title: string; date: string; url?: string; thumb?: string; ref?: Record<string, unknown> }
/** The same book, video or article gives the same key, whichever app or day it was added from. */
export const linkKey = (l: Link) => l.kind + ':' + (l.kind === 'book' ? [l.ref?.title, l.ref?.author, l.ref?.total].join('|') : l.url || JSON.stringify(l.ref ?? l.title))
/** Turns items a media app left for us into tasks. An item already on the list for that day is not added twice. */
export function addFromInbox(items: InboxItem[]): { added: number; skipped: number } {
  let added = 0, skipped = 0
  for (const it of items) {
    if (!it || typeof it.title !== 'string' || !it.title.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(it.date || '') || !['book', 'video', 'article', 'game'].includes(it.kind)) continue
    const link: Link = { kind: it.kind, title: it.title, ...(it.url ? { url: it.url } : {}), ...(it.thumb ? { thumb: it.thumb } : {}), ...(it.ref ? { ref: it.ref } : {}) }
    const key = linkKey(link)
    if (snap.tasks.some(t => !t.completedAt && t.link && t.due?.date === it.date && linkKey(t.link) === key)) { skipped++; continue }
    addTask({ content: it.title.trim(), due: { date: it.date }, link }); added++
  }
  return { added, skipped }
}

// ---- projects, sections, labels ---------------------------------------------------------------------------------------
export function addProject(f: { name: string; color?: string; parentId?: Id | null; favorite?: boolean; description?: string }): Id {
  const id = newId()
  commit([set('project', id, { name: f.name, color: f.color ?? 'grey', parentId: f.parentId ?? null, favorite: !!f.favorite, archived: false, completedAt: null,
    order: after(lastOrder(childProjects(f.parentId ?? null))), createdAt: Date.now(), description: f.description ?? '', deleted: false })])
  return id
}
/** Moves a project one place up or down among the projects that share its parent, or to the top of them. Order is priority. */
export function nudgeProject(id: Id, to: 'up' | 'down' | 'top'): void {
  const p = snap.projectById.get(id)
  if (!p) return
  const up = p.parentId && snap.projectById.has(p.parentId) ? p.parentId : null
  const list = childProjects(up).filter(x => x.archived === p.archived), i = list.findIndex(x => x.id === id)
  let order: string | null = null
  if (to === 'top' && i > 0) order = before(list[0].order)
  else if (to === 'up' && i > 0) order = betweenOrders(list[i - 2]?.order ?? null, list[i - 1].order)
  else if (to === 'down' && i >= 0 && i < list.length - 1) order = betweenOrders(list[i + 1].order, list[i + 2]?.order ?? null)
  if (order) commit([set('project', id, { order })])
}
export function updateProject(id: Id, f: Partial<Project>, label?: string): void { if (snap.projectById.has(id)) commit([set('project', id, f as Record<string, unknown>)], label) }
/** Marks a project done, or open again. Nothing else changes: it keeps its place in every list and its tasks are left alone. */
export function setProjectDone(id: Id, done: boolean): void {
  const p = snap.projectById.get(id)
  if (p && !!p.completedAt !== done) commit([set('project', id, { completedAt: done ? Date.now() : null })], done ? 'Marked done' : 'Marked not done')
}
export function deleteProject(id: Id): void {
  const ids = projectAndBelow(id)
  commit([
    ...[...ids].map(p => set('project', p, { deleted: true })),
    ...snap.sections.filter(s => ids.has(s.projectId)).map(s => set('section', s.id, { deleted: true })),
    ...snap.tasks.filter(t => ids.has(t.projectId)).map(t => set('task', t.id, { deleted: true })),
  ], 'Project deleted')
}
// ---- roadmap: links to work that lives elsewhere, and moving tiles between trees ---------------------------------------------
/** Makes `id` something `ownerId` needs first: the same record then shows as a tile in the owner's tree too. */
export function addNeed(ownerId: Id, id: Id, beforeId: Id | null = null): boolean {
  const e = kindOf(snap, ownerId)
  if (!e || !kindOf(snap, id) || wouldLoop(snap, ownerId, id)) return false
  const list = needsOf(snap, ownerId).filter(x => x !== id), at = beforeId ? list.indexOf(beforeId) : -1
  if (at < 0) list.push(id); else list.splice(at, 0, id)
  commit([set(e, ownerId, { needs: list })], 'Linked')
  return true
}
/** Puts items in the roadmap's view for a day, or takes them out (day = null). Only a mark: no dates or order change. */
export function setView(ids: Id[], day: string | null): void {
  const changes: Change[] = []
  for (const id of ids) { const e = kindOf(snap, id); if (e && (ents.get(id) as { viewOn?: string | null }).viewOn !== day) changes.push(set(e, id, { viewOn: day })) }
  commit(changes, day ? "Added to today's view" : "Removed from today's view")
}
export function removeNeed(ownerId: Id, id: Id): void {
  const e = kindOf(snap, ownerId)
  if (e && needsOf(snap, ownerId).includes(id)) commit([set(e, ownerId, { needs: needsOf(snap, ownerId).filter(x => x !== id) })], 'Link removed')
}
/** Can `id` be moved to live inside `parentId`? A project cannot go inside a task, and nothing can go inside itself. */
export function canPlaceIn(id: Id, parentId: Id): boolean {
  const k = kindOf(snap, id), pk = kindOf(snap, parentId)
  if (!k || !pk || id === parentId || (k === 'project' && pk === 'task')) return false
  for (let up: Id | null = parentId; up; up = containerOf(snap, up)) if (up === id) return false
  return true
}
function moveChanges(id: Id, parentId: Id, beforeId: Id | null): Change[] | null {
  if (!canPlaceIn(id, parentId)) return null
  const spot = (list: { id: Id; order: string }[]) => {
    const rest = list.filter(x => x.id !== id), at = beforeId ? rest.findIndex(x => x.id === beforeId) : -1
    return at < 0 ? after(lastOrder(rest)) : betweenOrders(at > 0 ? rest[at - 1].order : null, rest[at].order)
  }
  if (kindOf(snap, id) === 'project') return [set('project', id, { parentId, order: spot(childProjects(parentId)) })]
  const into = snap.byId.get(parentId)
  const projectId = into ? into.projectId : parentId, sectionId = into ? into.sectionId : null
  return [
    set('task', id, { projectId, sectionId, parentId: into ? into.id : null, order: spot(into ? snap.children.get(into.id) || [] : roots(projectId, null)) }),
    ...descendants(id).map(k => set('task', k.id, { projectId, sectionId })),
  ]
}
/** Moves a task or project to live inside another, before `beforeId` there or at the end. A task takes its sub-tasks along. */
export function placeIn(id: Id, parentId: Id, beforeId: Id | null = null, label = 'Moved'): boolean {
  const changes = moveChanges(id, parentId, beforeId)
  if (changes) commit(changes, label || undefined)
  return !!changes
}
/** Takes one tile off a roadmap. A link is only unlinked. The record itself is deleted only when this was its last tile:
 *  while something else still links to it, it moves to live there instead, so the task is never lost by removing one tile. */
export function dropTile(id: Id, owner: Id | null): 'unlinked' | 'moved' | 'deleted' | 'blocked' {
  if (owner) { removeNeed(owner, id); return 'unlinked' }
  const owners = linkOwners(snap, id)
  if (owners.length) {
    for (const o of owners) {
      const move = moveChanges(id, o, null), e = kindOf(snap, o)
      if (move && e) { commit([...move, set(e, o, { needs: needsOf(snap, o).filter(x => x !== id) })], 'Moved to where it is still needed'); return 'moved' }
    }
    return 'blocked'
  }
  if (kindOf(snap, id) === 'project') deleteProject(id); else deleteTask(id)
  return 'deleted'
}


export function addSection(projectId: Id, name: string): Id {
  const id = newId()
  commit([set('section', id, { name, projectId, order: after(lastOrder(snap.sections.filter(s => s.projectId === projectId))), collapsed: false, deleted: false })])
  return id
}
export function updateSection(id: Id, f: Partial<Section>): void { commit([set('section', id, f as Record<string, unknown>)]) }
export function deleteSection(id: Id): void {
  commit([set('section', id, { deleted: true }), ...snap.tasks.filter(t => t.sectionId === id).map(t => set('task', t.id, { deleted: true }))], 'Section deleted')
}
export function addLabel(f: { name: string; color?: string; favorite?: boolean }): Id {
  const existing = snap.labels.find(l => l.name.toLowerCase() === f.name.toLowerCase())
  if (existing) return existing.id
  const id = newId()
  commit([set('label', id, { name: f.name, color: f.color ?? 'grey', favorite: !!f.favorite, order: after(lastOrder(snap.labels)), deleted: false })])
  return id
}
export function updateLabel(id: Id, f: Partial<Label>): void { commit([set('label', id, f as Record<string, unknown>)]) }
export function deleteLabel(id: Id): void {
  commit([set('label', id, { deleted: true }), ...snap.tasks.filter(t => t.labels.includes(id)).map(t => set('task', t.id, { labels: t.labels.filter(l => l !== id) }))], 'Label deleted')
}

// ---- backup ---------------------------------------------------------------------------------------------------------
/** Everything on this device as one file. Until sync exists this is the only copy outside the browser. */
export function exportBackup(): string {
  return JSON.stringify({ app: 'dandori', version: 1, exported: new Date().toISOString(), entities: [...ents.values()] })
}
export async function importBackup(text: string): Promise<number> {
  const d = JSON.parse(text)
  if (d?.app !== 'dandori' || !Array.isArray(d.entities)) throw new Error('That file is not a Dandori backup.')
  const list = d.entities as Entity[]
  ents.clear()
  for (const e of list) if (e && typeof e.id === 'string' && e._t) { ents.set(e.id, e); for (const f in e._t) clock.observe(e._t[f]) }
  if (!status.memoryOnly) await db.replaceAll([...ents.values()], [])
  snap = build(); rev++
  return ents.size
}
