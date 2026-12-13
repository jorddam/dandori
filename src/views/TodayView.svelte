<script lang="ts">
  import { ui } from '../lib/ui.svelte'
  import { data, reschedule } from '../lib/store.svelte'
  import { onDay, overdue } from '../lib/queries'
  import { formatLong } from '../lib/dates'
  import Icon from '../components/Icon.svelte'
  import TaskRow from '../components/TaskRow.svelte'

  const d = $derived(data())
  const late = $derived(overdue(d, ui.today))
  const now = $derived(onDay(d, ui.today))
</script>

<div class="page">
  <header><h1>Today<small>{formatLong(ui.today)}</small></h1></header>

  {#if late.length}
    <section class="group">
      <div class="head"><span class="grow">Overdue <span class="count">{late.length}</span></span>
        <button class="link" onclick={() => reschedule(late.map(t => t.id), ui.today)}>Move to today</button></div>
      {#each late as t (t.id)}<TaskRow task={t} showProject />{/each}
    </section>
  {/if}

  {#if now.length || late.length}
    <section class="group">
      {#if late.length}<div class="head"><span class="grow">Today <span class="count">{now.length || ''}</span></span></div>{/if}
      {#each now as t (t.id)}<TaskRow task={t} showProject hideDate />{/each}
    </section>
  {:else}
    <div class="empty"><b>Nothing due today</b>Enjoy the clear day, or add something below.</div>
  {/if}
  <button class="add-line" onclick={() => (ui.quickAdd = { date: ui.today })}><Icon name="plus" size={18} />Add task</button>
</div>
