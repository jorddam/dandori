<script lang="ts">
  import type { Priority } from '../lib/types'
  import { COLORS, INBOX } from '../lib/types'
  import { ui } from '../lib/ui.svelte'
  import { addLabel, completeTask, data, deleteTask, duplicateTask, isNote, moveTask, nudgeTask, uncompleteTask, updateTask } from '../lib/store.svelte'
  import { projectTree } from '../lib/queries'
  import { describe } from '../lib/recurrence'
  import { formatDate, formatLong, formatTime } from '../lib/dates'
  import Sheet from './Sheet.svelte'
  import Icon from './Icon.svelte'
  import TaskTree from './TaskTree.svelte'
  import { openLink } from '../lib/gyokan.svelte'

  const d = $derived(data())
  const task = $derived(ui.detail ? d.byId.get(ui.detail) : undefined)
  const parent = $derived(task?.parentId ? d.byId.get(task.parentId) : undefined)
  const kids = $derived(task ? d.children.get(task.id) || [] : [])
  let title = $state(''), desc = $state(''), newLabel = $state('')
  let titleEl: HTMLTextAreaElement | undefined = $state(), descEl: HTMLTextAreaElement | undefined = $state()

  // the fields follow the task (another task opened, or an undo), except while they are being typed in
  $effect(() => { if (task && document.activeElement !== titleEl) title = task.content })
  $effect(() => { if (task && document.activeElement !== descEl) desc = task.description })
  $effect(() => { if (ui.detail && !task) ui.detail = null })
  const fit = (el: HTMLTextAreaElement | undefined) => { if (el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 2 + 'px' } }
  $effect(() => { void title; fit(titleEl) })
  $effect(() => { void desc; fit(descEl) })

  function saveTitle() { if (!task) return; const v = title.replace(/\n/g, ' ').trim(); if (v && v !== task.content) updateTask(task.id, { content: v }); else title = task.content }
  function saveDesc() { if (task && desc !== task.description) updateTask(task.id, { description: desc }) }
  function toggleLabel(id: string) { if (task) updateTask(task.id, { labels: task.labels.includes(id) ? task.labels.filter(l => l !== id) : [...task.labels, id] }) }
  function createLabel() { const n = newLabel.trim().replace(/^@/, ''); if (!n || !task) return; const id = addLabel({ name: n }); if (!task.labels.includes(id)) updateTask(task.id, { labels: [...task.labels, id] }); newLabel = '' }
  function move(v: string) { if (!task) return; const [p, s] = v.split('|'); moveTask(task.id, p, s || null) }
  const places = $derived.by(() => {
    const out = [{ value: INBOX + '|', label: 'Inbox' }]
    for (const s of d.sections.filter(x => x.projectId === INBOX)) out.push({ value: `${INBOX}|${s.id}`, label: `Inbox / ${s.name}` })
    for (const { project, depth } of projectTree(d)) {
      out.push({ value: project.id + '|', label: ' '.repeat(depth) + project.name })
      for (const s of d.sections.filter(x => x.projectId === project.id)) out.push({ value: `${project.id}|${s.id}`, label: ' '.repeat(depth) + `${project.name} / ${s.name}` })
    }
    return out
  })
</script>

{#if task}
  <Sheet onclose={() => (ui.detail = null)} tall>
    {#if parent}<button class="up" onclick={() => (ui.detail = parent.id)}><Icon name="left" size={14} />{parent.content}</button>{/if}
    <div class="top">
      {#if !isNote(task)}
        <button class="check p{task.priority}" role="checkbox" aria-checked={!!task.completedAt} aria-label="Complete"
          onclick={() => { if (task.completedAt) uncompleteTask(task.id); else { completeTask(task.id); if (!task.due?.recur) ui.detail = null } }}><Icon name="check" size={14} /></button>
      {/if}
      <textarea bind:this={titleEl} bind:value={title} rows="1" class="title" onblur={saveTitle} aria-label="Task name"
        onkeydown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }}></textarea>
      <button class="icon-btn" onclick={() => (ui.detail = null)} aria-label="Close"><Icon name="close" /></button>
    </div>
    <textarea bind:this={descEl} bind:value={desc} rows="1" class="desc" placeholder="Description" onblur={saveDesc} aria-label="Description"></textarea>

    <div class="field">
      <span class="name"><Icon name="calendar" size={16} />Date</span>
      <button class="value" onclick={() => (ui.dateFor = { ids: [task.id], initial: task.due })}>
        {#if task.due}
          <span class:late={task.due.date < ui.today}>{formatLong(task.due.date)}{task.due.date === ui.today ? ' (Today)' : ''}{task.due.time ? ', ' + formatTime(task.due.time) : ''}</span>
          {#if task.due.recur}<span class="dim"> · {task.due.text || describe(task.due.recur)}</span>{/if}
        {:else}<span class="dim">No date</span>{/if}
      </button>
    </div>
    {#if task.link}
      <div class="field">
        <span class="name"><Icon name={task.link.kind} size={16} />{task.link.kind === 'book' ? 'Book' : task.link.kind === 'video' ? 'Video' : task.link.kind === 'game' ? 'Game' : 'Article'}</span>
        <button class="value link" onclick={() => openLink(task)}>{task.link.title || task.link.url || 'Open'}</button>
      </div>
    {/if}
    <div class="field">
      <span class="name"><Icon name="flag" size={16} />Priority</span>
      <div class="prios">
        {#each [1, 2, 3, 4] as p (p)}
          <button class:on={task.priority === p} style:--pc="var(--p{p})" onclick={() => updateTask(task.id, { priority: p as Priority })} aria-pressed={task.priority === p}>P{p}</button>
        {/each}
      </div>
    </div>
    {#if !parent}
      <div class="field">
        <span class="name"><Icon name="folder" size={16} />Project</span>
        <select value={`${task.projectId}|${task.sectionId ?? ''}`} onchange={e => move(e.currentTarget.value)} aria-label="Project">
          {#each places as p (p.value)}<option value={p.value}>{p.label}</option>{/each}
        </select>
      </div>
    {/if}
    <div class="field wrap">
      <span class="name"><Icon name="tag" size={16} />Labels</span>
      <div class="labels">
        {#each d.labels as l (l.id)}
          <button class="chip" class:on={task.labels.includes(l.id)} style:color={task.labels.includes(l.id) ? COLORS[l.color] : ''} style:border-color={task.labels.includes(l.id) ? COLORS[l.color] : ''}
            onclick={() => toggleLabel(l.id)} aria-pressed={task.labels.includes(l.id)}>{l.name}</button>
        {/each}
        <input type="text" bind:value={newLabel} placeholder="New label" onkeydown={e => e.key === 'Enter' && createLabel()} onblur={createLabel} enterkeyhint="done" autocapitalize="off" aria-label="New label" />
      </div>
    </div>

    <div class="subs">
      <div class="subhead">Sub-tasks{#if kids.length}<span class="dim">&nbsp;&nbsp;{kids.filter(k => k.completedAt).length}/{kids.length}</span>{/if}</div>
      <TaskTree tasks={kids} showDone />
      <button class="add-line" onclick={() => (ui.quickAdd = { parentId: task.id })}><Icon name="plus" size={18} />Add sub-task</button>
    </div>

    <div class="foot">
      <span class="dim order">Order</span>
      <button class="btn" onclick={() => nudgeTask(task.id, 'up')} aria-label="Move up"><span class="turn up"><Icon name="right" size={16} /></span></button>
      <button class="btn" onclick={() => nudgeTask(task.id, 'down')} aria-label="Move down"><span class="turn down"><Icon name="right" size={16} /></span></button>
      <button class="btn" onclick={() => nudgeTask(task.id, 'top')}>To top</button>
    </div>
    <div class="foot">
      <button class="btn" onclick={() => { const id = duplicateTask(task.id); if (id) ui.detail = id }}><Icon name="copy" size={16} />Duplicate</button>
      <button class="btn danger" onclick={() => { const id = task.id; ui.detail = null; deleteTask(id) }}><Icon name="trash" size={16} />Delete</button>
      <span class="grow"></span>
      <span class="dim added">Added {formatDate(new Date(task.createdAt).toLocaleDateString('en-CA'), ui.today)}</span>
    </div>
  </Sheet>
{/if}

<style>
  .up { display: flex; align-items: center; gap: .3rem; color: var(--dim); font-size: .85rem; margin-bottom: .4rem; max-width: 100%; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .top { display: flex; align-items: flex-start; gap: .6rem; }
  .check { width: 1.5rem; height: 1.5rem; margin-top: .45rem; border-radius: 50%; border: 2px solid var(--pc); flex: none; display: grid; place-items: center; color: transparent; }
  .check.p1 { --pc: var(--p1); } .check.p2 { --pc: var(--p2); } .check.p3 { --pc: var(--p3); } .check.p4 { --pc: var(--p4); }
  .check[aria-checked="true"] { background: var(--pc); color: var(--bg); }
  .title { font-size: 1.15rem; font-weight: 600; border: 0; background: none; padding: .35rem 0; border-radius: 0; flex: 1; overflow: hidden; }
  .desc { border: 0; background: none; padding: .2rem 0 .6rem 2.1rem; border-radius: 0; color: var(--dim); font-size: .95rem; overflow: hidden; }
  .field { display: flex; align-items: center; gap: .75rem; min-height: 3rem; border-top: 1px solid var(--line); }
  .field.wrap { align-items: flex-start; padding: .65rem 0; }
  .name { display: flex; align-items: center; gap: .45rem; color: var(--dim); width: 5.6rem; flex: none; font-size: .9rem; }
  .value { flex: 1; text-align: left; min-height: 2.6rem; }
  .late { color: var(--warn); }
  .link { color: var(--accent); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  select { flex: 1; min-width: 0; border: 0; padding-left: 0; background: none; }
  .prios { display: flex; gap: .35rem; }
  .prios button { min-width: 2.6rem; height: 2rem; border-radius: 8px; border: 1px solid var(--line); color: var(--pc); font-weight: 600; font-size: .85rem; }
  .prios button.on { background: var(--pc); border-color: var(--pc); color: var(--bg); }
  .labels { display: flex; flex-wrap: wrap; gap: .35rem; flex: 1; }
  .labels input { width: 8rem; padding: .15rem .6rem; border-radius: 999px; }
  .subs { border-top: 1px solid var(--line); padding-top: .6rem; }
  .subhead { font-weight: 600; font-size: .9rem; }
  .foot { display: flex; align-items: center; gap: .5rem; margin-top: .8rem; flex-wrap: wrap; }
  .added { font-size: .8rem; }
  .order { font-size: .9rem; width: 5.6rem; }
  .turn { display: grid; }
  .turn.up { transform: rotate(-90deg); }
  .turn.down { transform: rotate(90deg); }
</style>
