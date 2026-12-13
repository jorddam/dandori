<script lang="ts">
  import { COLORS } from '../lib/types'
  import { data } from '../lib/store.svelte'
  import { search } from '../lib/queries'
  import Icon from '../components/Icon.svelte'
  import TaskRow from '../components/TaskRow.svelte'

  let q = $state(''), done = $state(false)
  let input: HTMLInputElement | undefined = $state()
  $effect(() => { input?.focus() })
  const d = $derived(data())
  const w = $derived(q.trim().toLowerCase())
  const tasks = $derived(search(d, w, done))
  const projects = $derived(w ? d.projects.filter(p => p.name.toLowerCase().includes(w)) : [])
  const labels = $derived(w ? d.labels.filter(l => l.name.toLowerCase().includes(w)) : [])
</script>

<div class="page">
  <header><h1>Search</h1></header>
  <input bind:this={input} bind:value={q} type="search" placeholder="Tasks, projects and labels" autocomplete="off" enterkeyhint="search" aria-label="Search" />
  <label class="opt"><input type="checkbox" bind:checked={done} />Include completed tasks</label>

  {#if w}
    {#if projects.length || labels.length}
      <div class="links">
        {#each projects as p (p.id)}<a class="chip" href="#/project/{p.id}"><span class="dot" style:background={COLORS[p.color]}></span>{p.name}</a>{/each}
        {#each labels as l (l.id)}<a class="chip" href="#/label/{l.id}" style:color={COLORS[l.color]}><Icon name="tag" size={13} />{l.name}</a>{/each}
      </div>
    {/if}
    {#each tasks as t (t.id)}<TaskRow task={t} showProject />{:else}
      {#if !projects.length && !labels.length}<div class="empty"><b>Nothing found</b>No task, project or label contains “{q.trim()}”.</div>{/if}
    {/each}
  {/if}
</div>

<style>
  .opt { display: flex; align-items: center; gap: .5rem; color: var(--dim); font-size: .9rem; margin: .7rem 0 .3rem; }
  .opt input { width: 1.1rem; height: 1.1rem; accent-color: var(--accent); }
  .links { display: flex; flex-wrap: wrap; gap: .4rem; margin: .6rem 0; }
  .links a { text-decoration: none; color: var(--text); }
</style>
