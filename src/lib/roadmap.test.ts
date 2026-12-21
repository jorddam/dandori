// The roadmap model and the store actions behind its tiles, run against the in-memory store.
import { beforeAll, describe, expect, it } from 'vitest'
import * as S from './store.svelte'
import { build, linkOwners, needsOf, wouldLoop } from './roadmap'

beforeAll(async () => { await S.boot() })
const tile = (goal: string, key: string) => build(S.data(), goal).tiles.find(t => t.key === key)!

describe('roadmap', () => {
  it('draws branches into the goal and steps as a chain that unlocks in order', () => {
    const goal = S.addProject({ name: 'Goal' }), mini = S.addProject({ name: 'Mini', parentId: goal })
    const a = S.addTask({ content: 'first', projectId: mini }), b = S.addTask({ content: 'second', projectId: mini })
    const lone = S.addTask({ content: 'branch task', projectId: goal })
    const m = build(S.data(), goal)
    expect(m.tiles.map(t => t.key).sort()).toEqual([a, b, goal, lone, mini].sort())
    const to = (k: string) => m.edges.find(e => e.from === k)?.to
    expect(to(a)).toBe(b); expect(to(b)).toBe(mini); expect(to(mini)).toBe(goal); expect(to(lone)).toBe(goal)
    expect(tile(goal, a).state).toBe('ready')
    expect(tile(goal, b).state).toBe('locked')
    expect(tile(goal, lone).state).toBe('ready')           // a branch never waits on another branch
    expect(tile(goal, goal).state).toBe('locked')
    expect(tile(goal, a).col).toBeLessThan(tile(goal, b).col)
    expect(tile(goal, goal).col).toBe(m.cols - 1)
    S.completeTask(a)
    expect(tile(goal, a).state).toBe('done')
    expect(tile(goal, b).state).toBe('ready')
    expect(tile(goal, mini)).toMatchObject({ doneN: 1, total: 2 })
  })

  it('shows a linked record as a second tile and keeps it one record', () => {
    const g1 = S.addProject({ name: 'G1' }), g2 = S.addProject({ name: 'G2' })
    const shared = S.addTask({ content: 'shared', projectId: g1 }), step = S.addTask({ content: 'own step', projectId: g2 })
    expect(S.addNeed(step, shared)).toBe(true)
    expect(needsOf(S.data(), step)).toEqual([shared])
    expect(linkOwners(S.data(), shared)).toEqual([step])
    const link = tile(g2, shared + '@' + step)
    expect(link).toMatchObject({ id: shared, owner: step, places: 2 })
    expect(tile(g2, step).state).toBe('locked')
    S.updateTask(shared, { content: 'renamed once' })
    expect(tile(g1, shared).title).toBe('renamed once')
    expect(tile(g2, shared + '@' + step).title).toBe('renamed once')
    S.completeTask(shared)
    expect(tile(g2, step).state).toBe('ready')
  })

  it('refuses a link that would make something wait on itself', () => {
    const g = S.addProject({ name: 'Loop' }), a = S.addTask({ content: 'a', projectId: g }), b = S.addTask({ content: 'b', projectId: g })
    expect(S.addNeed(a, a)).toBe(false)
    expect(S.addNeed(a, b)).toBe(true)
    expect(wouldLoop(S.data(), b, a)).toBe(true)
    expect(S.addNeed(b, a)).toBe(false)
    const kid = S.addTask({ content: 'kid', parentId: a })
    expect(S.addNeed(kid, a)).toBe(false)                  // a step cannot need the thing it is inside
    expect(S.addNeed(kid, g)).toBe(false)
  })

  it('moves a tile into another item, in the asked place, with its sub-tasks', () => {
    const g = S.addProject({ name: 'Move' }), p = S.addProject({ name: 'Target', parentId: g })
    const x = S.addTask({ content: 'x', projectId: p }), y = S.addTask({ content: 'y', projectId: p })
    const t = S.addTask({ content: 'mover', projectId: g }), kid = S.addTask({ content: 'kid', parentId: t })
    expect(S.placeIn(t, p, y)).toBe(true)
    const d = S.data()
    expect(d.tasks.filter(k => k.projectId === p && !k.parentId).map(k => k.id)).toEqual([x, t, y])
    expect(d.byId.get(kid)!.projectId).toBe(p)
    expect(S.placeIn(t, kid)).toBe(false)                  // not into its own sub-task
    expect(S.placeIn(p, x)).toBe(false)                    // a project cannot live inside a task
    expect(S.placeIn(y, x)).toBe(true)
    expect(S.data().byId.get(y)!.parentId).toBe(x)
  })

  it('deletes a record only with its last tile', () => {
    const g1 = S.addProject({ name: 'D1' }), g2 = S.addProject({ name: 'D2' })
    const t = S.addTask({ content: 'kept', projectId: g1 })
    S.addNeed(g2, t)
    expect(S.dropTile(t, g2)).toBe('unlinked')             // the link goes, the task stays at home
    expect(S.data().byId.has(t)).toBe(true)
    S.addNeed(g2, t)
    expect(S.dropTile(t, null)).toBe('moved')              // its home tile goes: it moves to where it is still needed
    expect(S.data().byId.get(t)!.projectId).toBe(g2)
    expect(needsOf(S.data(), g2)).toEqual([])
    expect(S.dropTile(t, null)).toBe('deleted')
    expect(S.data().byId.has(t)).toBe(false)
  })

  it('reads old records, which have no links, as having none', () => {
    const g = S.addProject({ name: 'Old' })
    expect(needsOf(S.data(), g)).toEqual([])
    expect(build(S.data(), 'no-such-project').tiles).toEqual([])
  })
})
