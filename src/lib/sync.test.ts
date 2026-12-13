import { describe, expect, it } from 'vitest'
import { Sync, SyncError, type SyncHost, type SyncState } from './sync'
import { applyOps, mergeEntity } from './merge'
import { Clock } from './hlc'
import type { Entity, Op, Task } from './types'

/** A stand-in for the three GitHub calls the app makes, keeping files in memory. */
class FakeGitHub {
  files = new Map<string, string>()
  version = 0; calls = 0; unchanged = 0; token = 'good'; loseNextAnswer = false
  fetch = async (url: string, init: RequestInit = {}): Promise<Response> => {
    this.calls++
    const h = (init.headers || {}) as Record<string, string>, path = url.split('/repos/me/data/')[1]
    if (h.Authorization !== 'Bearer ' + this.token) return new Response('', { status: 401 })
    if (path.startsWith('contents/') && init.method === 'PUT') {
      const p = path.slice(9)
      if (this.files.has(p)) return new Response('', { status: 422 })
      this.files.set(p, new TextDecoder().decode(Uint8Array.from(atob(JSON.parse(String(init.body)).content), c => c.charCodeAt(0)))); this.version++
      if (this.loseNextAnswer) { this.loseNextAnswer = false; throw new Error('connection dropped') }
      return new Response('{}', { status: 201 })
    }
    if (path.startsWith('git/trees/')) {
      const etag = `"v${this.version}"`
      if (h['If-None-Match'] === etag) { this.unchanged++; return new Response(null, { status: 304 }) }
      return new Response(JSON.stringify({ tree: [...this.files.keys()].map(p => ({ path: p, type: 'blob', sha: 'sha:' + p + ':' + this.files.get(p)!.length })) }), { status: 200, headers: { etag } })
    }
    if (path.startsWith('git/blobs/')) return new Response(this.files.get(path.slice(10).split(':')[1])!, { status: 200 })
    return new Response('', { status: 404 })
  }
}
/** One device: its records, its unsent changes, its sync bookmarks. */
function device(name: string, hub: FakeGitHub, token = 'good') {
  const map = new Map<string, Entity>(), clock = new Clock(name)
  let out: Op[] = [], state: SyncState = { cursors: {} }
  const host: SyncHost = {
    device: name, outbox: async () => [...out], sent: async ids => { out = out.filter(o => !ids.includes(o.id)) },
    receive: async ops => { ops.forEach(o => clock.observe(o.id)); applyOps(map, ops) },
    receiveEntities: async list => { for (const r of list) map.set(r.id, mergeEntity(map.get(r.id), r)) },
    loadState: () => JSON.parse(JSON.stringify(state)), saveState: s => { state = JSON.parse(JSON.stringify(s)) },
  }
  const edit = (k: string, f: Record<string, unknown>) => { const op: Op = { id: clock.next(), e: 'task', k, f }; applyOps(map, [op]); out.push(op) }
  return { map, edit, sync: new Sync({ repo: 'me/data', token }, host, hub.fetch), task: (k: string) => map.get(k) as Task, waiting: () => out.length }
}

describe('sync', () => {
  it('carries a task from one device to another', async () => {
    const hub = new FakeGitHub(), a = device('ipad', hub), b = device('phone', hub)
    a.edit('t1', { content: 'Read ZOO', priority: 2 })
    expect(await a.sync.run()).toEqual({ sent: 1, read: 0 })
    expect(a.waiting()).toBe(0)
    expect((await b.sync.run()).read).toBe(1)
    expect(b.task('t1').content).toBe('Read ZOO')
    expect([...hub.files.keys()].every(p => p.startsWith('ops/ipad/'))).toBe(true)
  })

  it('keeps both edits made offline on two devices, and both end up the same', async () => {
    const hub = new FakeGitHub(), a = device('ipad', hub), b = device('phone', hub)
    a.edit('t1', { content: 'Draft', priority: 4 }); await a.sync.run(); await b.sync.run()
    a.edit('t1', { content: 'Renamed on the iPad' })
    b.edit('t1', { priority: 1 })
    await a.sync.run(); await b.sync.run(); await a.sync.run()
    expect(a.task('t1')).toEqual(b.task('t1'))
    expect([a.task('t1').content, a.task('t1').priority]).toEqual(['Renamed on the iPad', 1])
  })

  it('does not read the same file twice, and a check with nothing new costs nothing', async () => {
    const hub = new FakeGitHub(), a = device('ipad', hub), b = device('phone', hub)
    a.edit('t1', { content: 'one' }); await a.sync.run()
    expect((await b.sync.run()).read).toBe(1)
    expect((await b.sync.run()).read).toBe(0)
    expect(hub.unchanged).toBe(1)
    a.edit('t2', { content: 'two' }); await a.sync.run()
    expect((await b.sync.run()).read).toBe(1)
    expect(b.map.size).toBe(2)
  })

  it('is not confused when a save went through but its answer was lost', async () => {
    const hub = new FakeGitHub(), a = device('ipad', hub), b = device('phone', hub)
    a.edit('t1', { content: 'sent once' })
    hub.loseNextAnswer = true
    await expect(a.sync.push()).rejects.toThrow(SyncError)
    expect(a.waiting()).toBe(1)
    a.edit('t1', { priority: 2 })
    expect(await a.sync.push()).toBe(2)
    expect(a.waiting()).toBe(0)
    await b.sync.run()
    expect([b.task('t1').content, b.task('t1').priority]).toEqual(['sent once', 2])
  })

  it('takes in a snapshot, and again only when it changes', async () => {
    const hub = new FakeGitHub(), b = device('phone', hub)
    const old = { id: 't9', type: 'task', content: 'from the snapshot', deleted: false, _t: { content: '000000001-0000-ipad' } } as unknown as Task
    hub.files.set('snapshot.json', JSON.stringify({ entities: [old] })); hub.version++
    await b.sync.run()
    expect(b.task('t9').content).toBe('from the snapshot')
    b.edit('t9', { content: 'edited here' })
    await b.sync.run()
    expect(b.task('t9').content).toBe('edited here')
  })

  it('says so when the token is refused', async () => {
    const hub = new FakeGitHub(), a = device('ipad', hub, 'expired')
    a.edit('t1', { content: 'x' })
    await expect(a.sync.run()).rejects.toThrow(/token/)
    expect(a.waiting()).toBe(1)
  })
})
