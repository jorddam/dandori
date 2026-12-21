#!/usr/bin/env node
// Claude's access to Dandori. Claude is one more device: it reads the data repository the same way the app does
// (snapshot.json, then every change file) and writes its own change records to ops/claude/, never anywhere else.
// The app picks those files up on its next sync. Run with a local clone of jorddam/dandori-data:
//
//   node tools/claude.mjs read  <data-dir>            the project tree with notes summaries and open tasks
//   node tools/claude.mjs dump  <data-dir>            every record as JSON, after applying all changes
//   node tools/claude.mjs write <data-dir> <changes>  stamps a JSON list of {e, k, f} changes and writes one file
//
// The field rules below mirror src/lib/merge.ts and src/lib/hlc.ts; keep them in step if those change.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const DEVICE = 'claude'

function load(dir) {
  const ents = new Map()
  let latest = ''
  const take = r => {
    const cur = ents.get(r.id)
    if (!cur) { ents.set(r.id, r); return }
    const next = { ...cur, _t: { ...cur._t } }
    for (const f of Object.keys(r._t || {})) if (!cur._t[f] || cur._t[f] < r._t[f]) { next[f] = r[f]; next._t[f] = r._t[f] }
    ents.set(r.id, next)
  }
  const snap = join(dir, 'snapshot.json')
  if (existsSync(snap)) for (const r of JSON.parse(readFileSync(snap, 'utf8')).entities || []) { take(r); for (const s of Object.values(r._t || {})) if (s > latest) latest = s }
  const opsDir = join(dir, 'ops'), files = []
  if (existsSync(opsDir)) for (const dev of readdirSync(opsDir, { withFileTypes: true })) if (dev.isDirectory())
    for (const f of readdirSync(join(opsDir, dev.name))) if (f.endsWith('.json')) files.push(join(opsDir, dev.name, f))
  for (const file of files) for (const op of JSON.parse(readFileSync(file, 'utf8')).ops || []) {
    if (op.id > latest) latest = op.id
    const cur = ents.get(op.k) ?? { id: op.k, type: op.e, deleted: false, _t: {} }
    let next = null
    for (const f of Object.keys(op.f)) {
      if (f === 'id' || f === 'type' || f === '_t') continue
      if (cur._t[f] && cur._t[f] >= op.id) continue
      next ??= { ...cur, _t: { ...cur._t } }
      next[f] = op.f[f]; next._t[f] = op.id
    }
    if (next) ents.set(op.k, next); else if (!ents.has(op.k)) ents.set(op.k, cur)
  }
  return { ents, latest }
}

function outline(ents) {
  const live = [...ents.values()].filter(e => !e.deleted)
  const byOrder = (a, b) => (a.order < b.order ? -1 : a.order > b.order ? 1 : a.id < b.id ? -1 : 1)
  const projects = live.filter(e => e.type === 'project').sort(byOrder), ids = new Set(projects.map(p => p.id))
  const tasks = live.filter(e => e.type === 'task' && !e.completedAt).sort(byOrder)
  const lines = []
  const show = (projectId, pad) => { for (const t of tasks.filter(t => t.projectId === projectId)) lines.push(`${pad}  - [${t.id}] ${t.content}${t.due ? ' (' + t.due.date + ')' : ''}${t.needs?.length ? ' needs=' + t.needs.join(',') : ''}`) }
  const walk = (parent, depth) => {
    for (const p of projects.filter(p => (p.parentId && ids.has(p.parentId) ? p.parentId : null) === parent)) {
      const pad = '  '.repeat(depth), summary = (p.description || '').split('\n', 1)[0]
      lines.push(`${pad}${p.archived ? '(archived) ' : ''}${p.completedAt ? '(done) ' : ''}${p.name} [${p.id}] order=${p.order}${p.needs?.length ? ' needs=' + p.needs.join(',') : ''}${summary ? ' — ' + summary : ''}`)
      show(p.id, pad)
      walk(p.id, depth + 1)
    }
  }
  lines.push('Inbox'); show('inbox', '')
  walk(null, 0)
  return lines.join('\n')
}

/** A stamp after both the clock and everything already in the repository, as the app's Clock would make it. */
function stamps(latest, n) {
  let t = Date.now(), c = 0
  const lt = latest ? parseInt(latest.slice(0, 9), 36) : 0
  if (lt >= t) { t = lt; c = parseInt(latest.slice(10, 14), 36) + 1 }
  return Array.from({ length: n }, (_, i) => `${t.toString(36).padStart(9, '0')}-${(c + i).toString(36).padStart(4, '0')}-${DEVICE}`)
}

const [cmd, dir, file] = process.argv.slice(2)
if (!dir || !['read', 'dump', 'write'].includes(cmd)) { console.error('usage: node tools/claude.mjs read|dump|write <data-dir> [changes.json]'); process.exit(1) }
const { ents, latest } = load(dir)
if (cmd === 'read') console.log(outline(ents))
else if (cmd === 'dump') console.log(JSON.stringify([...ents.values()], null, 1))
else {
  const changes = JSON.parse(readFileSync(file, 'utf8'))
  if (!Array.isArray(changes) || !changes.length || !changes.every(c => c && typeof c.e === 'string' && typeof c.k === 'string' && c.f && typeof c.f === 'object'))
    throw new Error('changes must be a non-empty list of {e, k, f}')
  const ids = stamps(latest, changes.length), ops = changes.map((c, i) => ({ id: ids[i], e: c.e, k: c.k, f: c.f }))
  const out = join(dir, 'ops', DEVICE)
  mkdirSync(out, { recursive: true })
  const path = join(out, ids[ids.length - 1] + '.json')
  writeFileSync(path, JSON.stringify({ v: 1, device: DEVICE, ops }))
  console.log(`wrote ${ops.length} changes to ${path}`)
}
