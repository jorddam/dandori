// The store, run without a browser. With no database to open it keeps everything in memory, which is all these tests need.
import { beforeAll, describe, expect, it } from 'vitest'
import * as S from './store.svelte'
import { addDays, today } from './dates'
import type { Completion } from './types'
import { doneOn, repeatedOn } from './queries'

const T = today()
const task = (id: string) => S.data().byId.get(id)!
beforeAll(async () => { await S.boot() })

describe('store', () => {
  it('starts in memory when there is no database', () => expect(S.status.memoryOnly).toBe(true))

  it('adds tasks in order and edits them', () => {
    const a = S.addTask({ content: 'first' }), b = S.addTask({ content: 'second' })
    expect(task(a).order < task(b).order).toBe(true)
    expect(task(a).projectId).toBe('inbox')
    S.updateTask(a, { priority: 1 })
    expect(task(a).priority).toBe(1)
  })

  it('completes a task and undoes it', () => {
    const a = S.addTask({ content: 'one-off', due: { date: T } })
    S.completeTask(a)
    expect(task(a).completedAt).toBeTruthy()
    expect(S.undoState.current?.label).toBe('Completed')
    S.undo()
    expect(task(a).completedAt).toBeNull()
    expect(S.data().completions.some(c => c.taskId === a)).toBe(false)
  })

  it('moves a repeating task forward and files the completion under the date it was due', () => {
    const y = addDays(T, -1)
    const a = S.addTask({ content: 'daily', due: { date: y, recur: { freq: 'day', interval: 1 } } })
    S.completeTask(a)
    expect(task(a).completedAt).toBeNull()
    expect(task(a).due?.date).toBe(T)
    const c = S.data().completions.find(x => x.taskId === a) as Completion
    expect(c.id).toBe(`c:${a}:${y}`)
    S.completeTask(a)
    expect(task(a).due?.date).toBe(addDays(T, 1))
    expect(S.data().completions.filter(x => x.taskId === a).length).toBe(2)
  })

  it('finishes a repeating task for good after its last day', () => {
    const a = S.addTask({ content: 'ends', due: { date: T, recur: { freq: 'day', interval: 1, until: T } } })
    S.completeTask(a)
    expect(task(a).completedAt).toBeTruthy()
  })

  it('completes sub-tasks with their parent, and reopens the parent when a sub-task is reopened', () => {
    const p = S.addTask({ content: 'parent' }), k1 = S.addTask({ content: 'k1', parentId: p }), k2 = S.addTask({ content: 'k2', parentId: k1 })
    expect(S.descendants(p).map(t => t.id)).toEqual([k1, k2])
    S.completeTask(p)
    expect([task(p), task(k1), task(k2)].every(t => t.completedAt)).toBe(true)
    S.uncompleteTask(k2)
    expect([task(p), task(k1), task(k2)].every(t => !t.completedAt)).toBe(true)
  })

  it('starts the sub-tasks of a repeating task over', () => {
    const p = S.addTask({ content: 'weekly', due: { date: T, recur: { freq: 'week', interval: 1 } } }), k = S.addTask({ content: 'step', parentId: p })
    S.completeTask(k)
    S.completeTask(p)
    expect(task(k).completedAt).toBeNull()
    expect(task(p).due?.date).toBe(addDays(T, 7))
  })

  it('deletes a task with its sub-tasks, and undo brings all of them back', () => {
    const p = S.addTask({ content: 'doomed' }), k = S.addTask({ content: 'child', parentId: p })
    S.deleteTask(p)
    expect(S.data().byId.has(p) || S.data().byId.has(k)).toBe(false)
    S.undo()
    expect(S.data().byId.has(p) && S.data().byId.has(k)).toBe(true)
  })

  it('moves a task and its sub-tasks to a project section', () => {
    const proj = S.addProject({ name: 'Reading' }), sec = S.addSection(proj, 'Novels')
    const p = S.addTask({ content: 'outer' }), a = S.addTask({ content: 'mover', parentId: p }), k = S.addTask({ content: 'kid', parentId: a })
    S.moveTask(a, proj, sec)
    expect([task(a).projectId, task(a).sectionId, task(a).parentId]).toEqual([proj, sec, null])
    expect([task(k).projectId, task(k).sectionId, task(k).parentId]).toEqual([proj, sec, a])
    expect(S.roots(proj, sec).map(t => t.id)).toEqual([a])
  })

  it('puts a new sub-task in its parent\'s project', () => {
    const proj = S.addProject({ name: 'Home' }), p = S.addTask({ content: 'p', projectId: proj }), k = S.addTask({ content: 'k', parentId: p, projectId: 'inbox' })
    expect(task(k).projectId).toBe(proj)
  })

  it('duplicates a task with its sub-tasks, right after the original', () => {
    const a = S.addTask({ content: 'orig', labels: [], priority: 2 }), k = S.addTask({ content: 'kid', parentId: a }), z = S.addTask({ content: 'after' })
    const copy = S.duplicateTask(a)!
    expect(copy).not.toBe(a)
    expect(task(copy).priority).toBe(2)
    const kids = S.data().children.get(copy)!
    expect(kids.length).toBe(1)
    expect(kids[0].id).not.toBe(k)
    expect(task(a).order < task(copy).order && task(copy).order < task(z).order).toBe(true)
  })

  it('reorders among neighbours', () => {
    const proj = S.addProject({ name: 'Order' })
    const [a, b, c] = ['a', 'b', 'c'].map(content => S.addTask({ content, projectId: proj }))
    const names = () => S.roots(proj, null).map(t => t.content).join('')
    S.nudgeTask(c, 'up'); expect(names()).toBe('acb')
    S.nudgeTask(a, 'down'); expect(names()).toBe('cab')
    S.nudgeTask(b, 'top'); expect(names()).toBe('bca')
    S.nudgeTask(b, 'up'); expect(names()).toBe('bca')
  })

  it('reschedules keeping the time and the repeat rule', () => {
    const a = S.addTask({ content: 'timed', due: { date: addDays(T, -3), time: '09:00', recur: { freq: 'week', interval: 1 } } })
    S.reschedule([a], T)
    expect(task(a).due).toEqual({ date: T, time: '09:00', recur: { freq: 'week', interval: 1 } })
  })

  it('deletes a project with its sections, sub-projects and tasks, and undo restores them', () => {
    const proj = S.addProject({ name: 'Temp' }), sub = S.addProject({ name: 'Inner', parentId: proj }), sec = S.addSection(proj, 'S')
    const a = S.addTask({ content: 'in temp', projectId: proj, sectionId: sec }), b = S.addTask({ content: 'in inner', projectId: sub })
    S.deleteProject(proj)
    expect(S.data().projectById.has(proj) || S.data().projectById.has(sub) || S.data().byId.has(a) || S.data().byId.has(b)).toBe(false)
    S.undo()
    expect(S.data().projectById.has(sub) && S.data().byId.has(a) && S.data().byId.has(b)).toBe(true)
  })

  it('keeps one label per name and strips a deleted label from its tasks', () => {
    const l = S.addLabel({ name: 'deep' })
    expect(S.addLabel({ name: 'Deep' })).toBe(l)
    const a = S.addTask({ content: 'labelled', labels: [l] })
    S.deleteLabel(l)
    expect(task(a).labels).toEqual([])
  })

  it('takes in a book, a video and an article from the media apps, once per day each', () => {
    const video = { kind: 'video' as const, title: 'ep.014', date: T, url: 'https://jorddam.github.io/kikitori/v2/#/play/abc', ref: { hash: '#/play/abc' } }
    const book = { kind: 'book' as const, title: 'ZOO', date: T, ref: { id: 'b1', title: 'ZOO', author: '乙一', total: 9000 } }
    expect(S.addFromInbox([video, book, { kind: 'article', title: '記事', date: addDays(T, 1), url: 'https://example.com/a' }])).toEqual({ added: 3, skipped: 0 })
    const t = S.data().tasks.find(x => x.link?.kind === 'video')!
    expect([t.content, t.due?.date, t.link?.ref?.hash]).toEqual(['ep.014', T, '#/play/abc'])
    expect(S.addFromInbox([video, { ...book, ref: { ...book.ref, id: 'other-device-id' } }])).toEqual({ added: 0, skipped: 2 })
    expect(S.addFromInbox([{ ...video, date: addDays(T, 1) }]).added).toBe(1)
    S.completeTask(t.id)
    expect(S.addFromInbox([video]).added).toBe(1)
    expect(S.addFromInbox([{ kind: 'video', title: '', date: T }, { kind: 'x', title: 'bad', date: T } as never, { kind: 'book', title: 'no date', date: 'soon' }])).toEqual({ added: 0, skipped: 0 })
  })

  it('takes in a game from the hub\'s library, once per day', () => {
    const game = { kind: 'game' as const, title: 'DEATH STRANDING', date: T, url: 'https://jorddam.github.io/jphub/library/?t=games&w=g12', ref: { id: 'g12', appid: 1850570 } }
    expect(S.addFromInbox([game])).toEqual({ added: 1, skipped: 0 })
    const t = S.data().tasks.find(x => x.link?.kind === 'game')!
    expect([t.content, t.due?.date, t.link?.url]).toEqual(['DEATH STRANDING', T, game.url])
    expect(S.addFromInbox([game])).toEqual({ added: 0, skipped: 1 })
    expect(S.addFromInbox([{ ...game, date: addDays(T, 1) }]).added).toBe(1)
  })

  it('lists what was finished today, one-off and repeating, and nothing from other days', () => {
    const a = S.addTask({ content: 'done today' }), old = S.addTask({ content: 'done last week' }), r = S.addTask({ content: 'daily habit', due: { date: T, recur: { freq: 'day', interval: 1 } } })
    S.completeTask(a); S.completeTask(old); S.completeTask(r)
    S.updateTask(old, { completedAt: Date.now() - 7 * 86400000 })
    expect(doneOn(S.data(), T).map(t => t.content)).toContain('done today')
    expect(doneOn(S.data(), T).map(t => t.content)).not.toContain('done last week')
    expect(repeatedOn(S.data(), T).map(t => t.content)).toContain('daily habit')
    expect(doneOn(S.data(), addDays(T, 1))).toEqual([])
    S.uncompleteTask(a)
    expect(doneOn(S.data(), T).map(t => t.content)).not.toContain('done today')
    expect(repeatedOn(S.data(), T).map(t => t.content)).not.toContain('done today')
    expect(S.data().completions.some(c => c.taskId === a)).toBe(false)
  })

  it('nests projects, lists them in order under their parent, and reorders only among siblings', () => {
    const top = S.addProject({ name: 'Area' })
    const a = S.addProject({ name: 'A', parentId: top, description: 'Planned · Static\n\n## Notes' })
    const b = S.addProject({ name: 'B', parentId: top }), c = S.addProject({ name: 'C', parentId: top })
    const a1 = S.addProject({ name: 'A1', parentId: a })
    const kids = () => S.childProjects(top).map(p => p.name)
    expect(kids()).toEqual(['A', 'B', 'C'])
    S.nudgeProject(c, 'top')
    expect(kids()).toEqual(['C', 'A', 'B'])
    S.nudgeProject(c, 'down')
    expect(kids()).toEqual(['A', 'C', 'B'])
    S.nudgeProject(a1, 'up')                     // alone among its siblings: nothing moves
    expect(S.childProjects(a).map(p => p.name)).toEqual(['A1'])
    expect(S.projectPath(a1).map(p => p.name)).toEqual(['Area', 'A'])
    expect(S.projectSummary(S.data().projectById.get(a)!)).toBe('Planned · Static')
  })

  it('counts open tasks through every level of sub-projects, leaving archived ones out', () => {
    const top = S.addProject({ name: 'Deep' }), mid = S.addProject({ name: 'Mid', parentId: top }), low = S.addProject({ name: 'Low', parentId: mid })
    S.addTask({ content: 'x', projectId: top }); S.addTask({ content: 'y', projectId: mid }); S.addTask({ content: 'z', projectId: low })
    const done = S.addTask({ content: 'done', projectId: low }); S.completeTask(done)
    expect(S.openCount(top)).toBe(1)
    expect(S.openCountDeep(top)).toBe(3)
    S.updateProject(mid, { archived: true })
    expect(S.openCountDeep(top)).toBe(1)
  })

  it('marks a sub-project done without moving or hiding it, and delete always removes it', () => {
    const top = S.addProject({ name: 'Top' }), a = S.addProject({ name: 'A', parentId: top }), b = S.addProject({ name: 'B', parentId: top })
    const t = S.addTask({ content: 'still open', projectId: a })
    S.setProjectDone(a, true)
    expect(S.childProjects(top).map(p => p.name)).toEqual(['A', 'B'])
    expect(!!S.data().projectById.get(a)!.completedAt).toBe(true)
    expect(S.data().byId.get(t)!.completedAt).toBe(null)
    S.undo()
    expect(S.data().projectById.get(a)!.completedAt).toBe(null)
    S.setProjectDone(a, true); S.setProjectDone(a, false)
    expect(S.data().projectById.get(a)!.completedAt).toBe(null)
    S.setProjectDone(b, true); S.deleteProject(b)
    expect(S.childProjects(top).map(p => p.name)).toEqual(['A'])
  })
  it('reads a project saved before notes existed as having none', () => {
    const p = S.addProject({ name: 'Old' })
    S.updateProject(p, { description: undefined as unknown as string })
    expect(S.projectSummary(S.data().projectById.get(p)!)).toBe('')
  })

  it('puts a dragged task between its new neighbours, and spreads a list whose positions collided', () => {
    const p = S.addProject({ name: 'Drag' })
    const [a, b, c] = ['a', 'b', 'c'].map(n => S.addTask({ content: n, projectId: p }))
    const names = () => S.roots(p, null).map(t => t.content).join('')
    S.placeTask(c, [c, a, b]); expect(names()).toBe('cab')
    S.placeTask(c, [a, c, b]); expect(names()).toBe('acb')
    S.placeTask(a, [c, b, a]); expect(names()).toBe('cba')
    S.updateTask(a, { order: 'V' }); S.updateTask(b, { order: 'V' }); S.updateTask(c, { order: 'V' })
    S.placeTask(b, [a, b, c]); expect(names()).toBe('abc')
  })

  it('puts a dragged sub-project in its new place among its siblings', () => {
    const top = S.addProject({ name: 'Drag area' })
    const [x, y, z] = ['x', 'y', 'z'].map(n => S.addProject({ name: n, parentId: top }))
    S.placeProject(z, [z, x, y])
    expect(S.childProjects(top).map(q => q.name).join('')).toBe('zxy')
  })

  it('round-trips through a backup', async () => {
    const before = S.data().tasks.length, file = S.exportBackup()
    S.addTask({ content: 'made after the backup' })
    await S.importBackup(file)
    expect(S.data().tasks.length).toBe(before)
    await expect(S.importBackup('{"app":"other"}')).rejects.toThrow()
  })
})
