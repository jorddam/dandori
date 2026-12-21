// Applying change records. Each field keeps the stamp of the change that set it, and a change only lands on a field
// when its stamp is newer. Applied in any order, any number of times, the same set of changes gives the same records.
import type { Entity, EntityType, Id, Op } from './types'
import { INBOX } from './types'

export function blank(type: EntityType, id: Id): Entity {
  const base = { id, deleted: false, _t: {} as Record<string, string> }
  switch (type) {
    case 'task': return { ...base, type, content: '', description: '', projectId: INBOX, sectionId: null, parentId: null, order: 'V', priority: 4, labels: [], due: null, link: null, completedAt: null, createdAt: 0, collapsed: false }
    case 'project': return { ...base, type, name: '', color: 'grey', parentId: null, order: 'V', favorite: false, archived: false, createdAt: 0, description: '', completedAt: null }
    case 'section': return { ...base, type, name: '', projectId: INBOX, order: 'V', collapsed: false }
    case 'label': return { ...base, type, name: '', color: 'grey', favorite: false, order: 'V' }
    case 'completion': return { ...base, type, taskId: '', date: null, at: 0 }
  }
}

/** Returns the record after the change (a new object), or the same object when nothing in the change was newer. */
export function applyOp(current: Entity | undefined, op: Op): Entity {
  const base = current ?? blank(op.e, op.k)
  let next: Record<string, unknown> | null = null
  for (const field of Object.keys(op.f)) {
    if (field === 'id' || field === 'type' || field === '_t') continue
    const seen = base._t[field]
    if (seen && seen >= op.id) continue
    next ??= { ...base, _t: { ...base._t } }
    next[field] = op.f[field];
    (next._t as Record<string, string>)[field] = op.id
  }
  return next ? (next as unknown as Entity) : current ?? base
}

export function applyOps(map: Map<Id, Entity>, ops: Op[]): Set<Id> {
  const touched = new Set<Id>()
  for (const op of ops) {
    const before = map.get(op.k), after = applyOp(before, op)
    if (after !== before) { map.set(op.k, after); touched.add(op.k) }
  }
  return touched
}

/** Folds another copy of a record into ours, field by field, newest stamp winning: how a snapshot is taken in. */
export function mergeEntity(local: Entity | undefined, remote: Entity): Entity {
  if (!local) return remote
  let next: Record<string, unknown> | null = null
  for (const field of Object.keys(remote._t || {})) {
    const theirs = remote._t[field], ours = local._t[field]
    if (ours && ours >= theirs) continue
    next ??= { ...local, _t: { ...local._t } }
    next[field] = (remote as unknown as Record<string, unknown>)[field];
    (next._t as Record<string, string>)[field] = theirs
  }
  return next ? (next as unknown as Entity) : local
}
