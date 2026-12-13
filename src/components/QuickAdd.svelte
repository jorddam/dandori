<script lang="ts">
  import type { Due, Priority } from '../lib/types'
  import { COLORS, INBOX } from '../lib/types'
  import { ui, notify } from '../lib/ui.svelte'
  import { addLabel, addTask, data, projectName } from '../lib/store.svelte'
  import { parseQuickAdd } from '../lib/parse'
  import { describe } from '../lib/recurrence'
  import { formatDate, formatTime } from '../lib/dates'
  import Sheet from './Sheet.svelte'
  import Icon from './Icon.svelte'

  const defaults = ui.quickAdd!
  let text = $state('')
  let description = $state('')
  let showDesc = $state(false)
  let ignoreDate = $state(false)                       // the user tapped the date chip away: treat the words as plain text
  let pickedDue = $state<Due | null | undefined>(undefined)
  let pickedPriority = $state<Priority | undefined>(undefined)
  let caret = $state(0)
  let input: HTMLInputElement | undefined = $state()

  const d = $derived(data())
  const parent = $derived(defaults.parentId ? d.byId.get(defaults.parentId) : undefined)
  const ctx = $derived({ today: ui.today, now: ui.now, projects: d.projects.filter(p => !p.archived), sections: d.sections, labels: d.labels })
  const parsed = $derived(parseQuickAdd(text, ctx, { skipDate: ignoreDate || pickedDue !== undefined }))
  const projectId = $derived(parent ? parent.projectId : parsed.projectId ?? defaults.projectId ?? INBOX)
  const sectionId = $derived(parent ? parent.sectionId : parsed.sectionId ?? (parsed.projectId && parsed.projectId !== defaults.projectId ? null : defaults.sectionId ?? null))
  const due = $derived<Due | null>(pickedDue !== undefined ? pickedDue : parsed.due !== undefined ? parsed.due : defaults.date ? { date: defaults.date } : null)
  const priority = $derived<Priority>(parsed.priority ?? pickedPriority ?? 4)
  const sectionName = $derived(sectionId ? d.sections.find(s => s.id === sectionId)?.name : '')

  // while typing "#", "@" or "/" offer the matching projects, labels or sections
  const token = $derived.by(() => {
    const m = /(^|\s)([#@/])([^\s]*)$/.exec(text.slice(0, caret))
    return m ? { sigil: m[2], q: m[3].toLowerCase(), start: caret - m[3].length - 1 } : null
  })
  const offers = $derived.by(() => {
    if (!token) return []
    const pool: { name: string }[] = token.sigil === '#' ? [{ name: 'Inbox' }, ...ctx.projects] : token.sigil === '@' ? d.labels : d.sections.filter(s => s.projectId === projectId)
    const hits = pool.filter(x => x.name.toLowerCase().includes(token.q))
    return hits.length === 1 && hits[0].name.toLowerCase() === token.q ? [] : hits.slice(0, 6)
  })
  function offer(name: string) {
    if (!token) return
    const head = text.slice(0, token.start) + token.sigil + name + ' '
    text = head + text.slice(caret).replace(/^\s+/, '')
    queueMicrotask(() => { input?.focus(); input?.setSelectionRange(head.length, head.length); caret = head.length })
  }
  function insert(sigil: string) {
    const at = input?.selectionStart ?? text.length, pre = text.slice(0, at)
    const head = pre + (pre && !/\s$/.test(pre) ? ' ' : '') + sigil
    text = head + text.slice(at)
    queueMicrotask(() => { input?.focus(); input?.setSelectionRange(head.length, head.length); caret = head.length })
  }
  function dropDate() { if (pickedDue !== undefined) pickedDue = defaults.date ? null : undefined; else if (parsed.due !== undefined) ignoreDate = true; else pickedDue = null }
  function submit() {
    const content = parsed.content.trim()
    if (!content) { input?.focus(); return }
    const labels = [...parsed.labels, ...parsed.newLabels.map(name => addLabel({ name }))]
    addTask({ content, description: description.trim(), projectId, sectionId, parentId: parent?.id ?? null, priority, labels, due: due ? JSON.parse(JSON.stringify(due)) : null })
    text = ''; description = ''; pickedDue = undefined; pickedPriority = undefined; ignoreDate = false; caret = 0
    notify('Task added')
    input?.focus()
  }
  const track = () => { caret = input?.selectionStart ?? text.length }
  $effect(() => { input?.focus() })
</script>

<Sheet onclose={() => (ui.quickAdd = null)}>
  {#if parent}<p class="under"><Icon name="sub" size={14} />Sub-task of “{parent.content}”</p>{/if}
  <input bind:this={input} bind:value={text} oninput={track} onkeyup={track} onclick={track} onkeydown={e => { if (e.key === 'Enter') { e.preventDefault(); submit() } }}
    type="text" class="line" placeholder={parent ? 'Sub-task name' : 'Read ZOO tomorrow 8pm p2 #Reading'} enterkeyhint="done" autocomplete="off" aria-label="Task" />
  {#if offers.length}
    <div class="offers">
      {#each offers as o (o.name)}<button class="chip" onclick={() => offer(o.name)}>{token?.sigil}{o.name}</button>{/each}
    </div>
  {/if}
  {#if showDesc}<textarea bind:value={description} rows="2" placeholder="Description" aria-label="Description"></textarea>{/if}
  <div class="chips">
    {#if due}
      <span class="chip on"><Icon name="calendar" size={13} />{formatDate(due.date, ui.today)}{due.time ? ' ' + formatTime(due.time) : ''}
        {#if due.recur}· {due.text || describe(due.recur)}{/if}<button onclick={dropDate} aria-label="Remove date">×</button></span>
    {/if}
    {#if priority < 4}<span class="chip" style:color="var(--p{priority})"><Icon name="flag" size={13} />P{priority}</span>{/if}
    {#if !parent && (projectId !== INBOX || sectionName)}
      <span class="chip"><span class="dot" style:background={COLORS[d.projectById.get(projectId)?.color ?? 'grey']}></span>{projectName(projectId, d)}{sectionName ? ' / ' + sectionName : ''}</span>
    {/if}
    {#each parsed.labels as id (id)}<span class="chip"><Icon name="tag" size={13} />{d.labelById.get(id)?.name}</span>{/each}
    {#each parsed.newLabels as n (n)}<span class="chip"><Icon name="tag" size={13} />{n} · new</span>{/each}
  </div>
  <div class="bar">
    <button class="icon-btn" aria-label="Pick a date" onclick={() => (ui.dateFor = { ids: [], initial: due, onpick: x => { pickedDue = x } })}><Icon name="calendar" /></button>
    {#each [1, 2, 3] as p (p)}
      <button class="icon-btn" class:lit={priority === p} style:color="var(--p{p})" aria-label="Priority {p}" aria-pressed={priority === p}
        onclick={() => (pickedPriority = pickedPriority === p ? undefined : (p as Priority))}><Icon name="flag" /></button>
    {/each}
    {#if !parent}<button class="icon-btn txt" aria-label="Choose a project" onclick={() => insert('#')}>#</button>{/if}
    <button class="icon-btn txt" aria-label="Add a label" onclick={() => insert('@')}>@</button>
    <button class="icon-btn" class:lit={showDesc} aria-label="Add a description" onclick={() => (showDesc = !showDesc)}><Icon name="section" /></button>
    <span class="grow"></span>
    <button class="btn primary" onclick={submit} disabled={!parsed.content.trim()}>Add</button>
  </div>
</Sheet>

<style>
  .line { font-size: 1.05rem; border: 0; padding: .4rem 0; background: none; border-radius: 0; }
  textarea { margin-top: .4rem; font-size: .95rem; }
  .under { display: flex; align-items: center; gap: .4rem; color: var(--dim); font-size: .85rem; margin-bottom: .2rem; }
  .offers, .chips { display: flex; flex-wrap: wrap; gap: .35rem; margin-top: .5rem; }
  .chips:empty { display: none; }
  .chip button { color: inherit; padding: 0 0 0 .2rem; font-size: 1rem; line-height: 1; }
  .bar { display: flex; align-items: center; gap: .1rem; margin-top: .7rem; margin-left: -.5rem; }
  .icon-btn.lit { background: var(--raise); }
  .icon-btn:not(.lit)[aria-pressed="false"] { opacity: .55; }
  .txt { font-weight: 700; font-size: 1.1rem; }
</style>
