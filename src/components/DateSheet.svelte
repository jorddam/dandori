<script lang="ts">
  import type { Due } from '../lib/types'
  import { ui } from '../lib/ui.svelte'
  import { setDue } from '../lib/store.svelte'
  import { parseDue } from '../lib/parse'
  import { describe } from '../lib/recurrence'
  import { addDays, addMonths, daysInMonth, formatDate, formatLong, formatTime, MONTHS, parts, weekday } from '../lib/dates'
  import Sheet from './Sheet.svelte'
  import Icon from './Icon.svelte'

  const req = ui.dateFor!
  let draft = $state<Due | null>(req.initial ? JSON.parse(JSON.stringify(req.initial)) : null)
  let text = $state('')
  let bad = $state(false)
  let month = $state((req.initial?.date ?? ui.today).slice(0, 7) + '-01')

  const cells = $derived.by(() => {
    const p = parts(month), out: (string | null)[] = Array(weekday(month)).fill(null)
    for (let i = 1; i <= daysInMonth(p.y, p.m); i++) out.push(addDays(month, i - 1))
    return out
  })
  const summary = $derived(!draft ? 'No date' : formatLong(draft.date) + (draft.date === ui.today || draft.date === addDays(ui.today, 1) ? ` (${formatDate(draft.date, ui.today)})` : '')
    + (draft.time ? ', ' + formatTime(draft.time) : ''))

  function typed() {
    const t = text.trim(), r = t ? parseDue(t, { today: ui.today, now: ui.now }) : undefined
    bad = !!t && r === undefined
    if (r !== undefined) { draft = r; if (r) month = r.date.slice(0, 7) + '-01' }
  }
  function pick(date: string) { draft = draft ? { ...draft, date } : { date }; text = ''; bad = false }
  function setTime(v: string) {
    if (!v) { if (draft) { const { time: _drop, ...rest } = draft; draft = rest } return }
    draft = draft ? { ...draft, time: v } : { date: ui.today, time: v }
  }
  function dropRepeat() { if (draft) { const { recur: _r, text: _t, ...rest } = draft; draft = rest } }
  function apply(due: Due | null) {
    ui.dateFor = null
    const clean = due ? JSON.parse(JSON.stringify(due)) as Due : null
    if (req.onpick) req.onpick(clean); else setDue(req.ids, clean)
  }
  const sat = $derived(addDays(ui.today, (6 - weekday(ui.today) + 7) % 7))
  const mon = $derived(addDays(ui.today, ((8 - weekday(ui.today)) % 7) || 7))
</script>

<Sheet title="Date" onclose={() => (ui.dateFor = null)}>
  <input type="text" bind:value={text} oninput={typed} onkeydown={e => e.key === 'Enter' && !bad && apply(draft)} placeholder="tomorrow 8pm, every other tue, jan 3…"
    autocapitalize="off" autocomplete="off" autocorrect="off" enterkeyhint="done" aria-label="Type a date" class:bad />
  <p class="summary">
    <Icon name="calendar" size={16} /><span class="grow">{summary}</span>
    {#if draft?.recur}<span class="chip on"><Icon name="repeat" size={13} />{draft.text || describe(draft.recur)}<button onclick={dropRepeat} aria-label="Stop repeating">×</button></span>{/if}
  </p>
  <div class="quick">
    <button class="btn" onclick={() => pick(ui.today)}>Today</button>
    <button class="btn" onclick={() => pick(addDays(ui.today, 1))}>Tomorrow</button>
    <button class="btn" onclick={() => pick(sat)}>Weekend</button>
    <button class="btn" onclick={() => pick(mon)}>Next week</button>
  </div>
  <div class="cal">
    <div class="calhead">
      <button class="icon-btn" onclick={() => (month = addMonths(month, -1))} aria-label="Previous month"><Icon name="left" /></button>
      <b>{MONTHS[parts(month).m - 1]} {parts(month).y}</b>
      <button class="icon-btn" onclick={() => (month = addMonths(month, 1))} aria-label="Next month"><Icon name="right" /></button>
    </div>
    <div class="grid">
      {#each ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as n, i (i)}<span class="wd">{n}</span>{/each}
      {#each cells as c, i (i)}
        {#if c}<button class="day" class:past={c < ui.today} class:today={c === ui.today} class:sel={draft?.date === c} onclick={() => pick(c)}>{parts(c).d}</button>{:else}<span></span>{/if}
      {/each}
    </div>
  </div>
  <label class="time"><span>Time</span><input type="time" value={draft?.time ?? ''} onchange={e => setTime(e.currentTarget.value)} />
    {#if draft?.time}<button class="btn ghost" onclick={() => setTime('')}>Clear</button>{/if}</label>
  <div class="actions">
    <button class="btn ghost" onclick={() => apply(null)}>No date</button>
    <button class="btn primary" onclick={() => apply(draft)}>Save</button>
  </div>
</Sheet>

<style>
  input.bad { border-color: var(--warn); }
  .summary { display: flex; align-items: center; gap: .5rem; margin: .7rem 0; min-height: 1.8rem; }
  .summary .chip button { color: inherit; padding: 0 .1rem 0 .2rem; font-size: 1rem; line-height: 1; }
  .quick { display: grid; grid-template-columns: repeat(4, 1fr); gap: .4rem; }
  .quick .btn { padding: 0 .3rem; font-size: .9rem; }
  .cal { margin-top: .8rem; }
  .calhead { display: flex; align-items: center; justify-content: space-between; }
  .grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px; text-align: center; }
  .wd { color: var(--dim); font-size: .75rem; padding: .2rem 0; }
  .day { height: 2.4rem; border-radius: 10px; }
  .day:hover { background: var(--raise); }
  .day.past { color: var(--dim); }
  .day.today { box-shadow: inset 0 0 0 1.5px var(--accent); }
  .day.sel { background: var(--accent); color: var(--on-accent); font-weight: 600; }
  .time { display: flex; align-items: center; gap: .7rem; margin-top: .8rem; }
  .time input { width: auto; flex: 1; min-height: 2.5rem; }
  .actions { display: flex; justify-content: space-between; margin-top: 1rem; }
</style>
