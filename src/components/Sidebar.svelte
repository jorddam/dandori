<script lang="ts">
  import { COLORS, INBOX } from '../lib/types'
  import { ui, isFolded, toggleFold, foldRev } from '../lib/ui.svelte'
  import { data, openCount, openCountDeep } from '../lib/store.svelte'
  import { projectTree, todayCount } from '../lib/queries'
  import Icon from './Icon.svelte'

  const d = $derived(data())
  // the tree with folded branches left out; each row knows whether it has sub-projects to fold
  const tree = $derived.by(() => {
    void foldRev.n
    const all = projectTree(d), out: { project: (typeof all)[number]['project']; depth: number; kids: boolean; folded: boolean }[] = []
    let hideBelow = Infinity
    all.forEach((x, i) => {
      if (x.depth > hideBelow) return
      hideBelow = Infinity
      const kids = all[i + 1]?.depth > x.depth, folded = kids && isFolded(x.project.id, x.depth)
      out.push({ ...x, kids, folded })
      if (folded) hideBelow = x.depth
    })
    return out
  })
  const archived = $derived(projectTree(d, true))
  const favProjects = $derived(d.projects.filter(p => p.favorite && !p.archived))
  const favLabels = $derived(d.labels.filter(l => l.favorite))
  let showArchived = $state(false)
  const at = (name: string, id?: string) => ui.route.name === name && (id === undefined || ui.route.id === id)
  const inboxN = $derived(openCount(INBOX, d)), todayN = $derived(todayCount(d, ui.today))
</script>

<nav class="side" aria-label="Lists">
  <a href="#/inbox" class:at={at('inbox')}><Icon name="inbox" /><span class="grow">Inbox</span>{#if inboxN}<i>{inboxN}</i>{/if}</a>
  <a href="#/today" class:at={at('today')}><Icon name="today" /><span class="grow">Today</span>{#if todayN}<i>{todayN}</i>{/if}</a>
  <a href="#/upcoming" class:at={at('upcoming')}><Icon name="upcoming" /><span class="grow">Upcoming</span></a>
  <a href="#/search" class:at={at('search')}><Icon name="search" /><span class="grow">Search</span></a>

  {#if favProjects.length || favLabels.length}
    <h3>Favourites</h3>
    {#each favProjects as p (p.id)}
      <a href="#/project/{p.id}" class:at={at('project', p.id)}><span class="dot" style:background={COLORS[p.color]}></span><span class="grow">{p.name}</span>{#if openCount(p.id, d)}<i>{openCount(p.id, d)}</i>{/if}</a>
    {/each}
    {#each favLabels as l (l.id)}
      <a href="#/label/{l.id}" class:at={at('label', l.id)}><span style:color={COLORS[l.color]}><Icon name="tag" size={18} /></span><span class="grow">{l.name}</span></a>
    {/each}
  {/if}

  <h3>Projects<button class="icon-btn" onclick={() => (ui.edit = { kind: 'project' })} aria-label="Add project"><Icon name="plus" size={18} /></button></h3>
  {#each tree as { project: p, depth, kids, folded } (p.id)}
    {@const n = folded ? openCountDeep(p.id, d) : openCount(p.id, d)}
    <div class="prow" style:padding-left="{depth * 1.1}rem">
      {#if kids}
        <button class="twist" class:shut={folded} onclick={() => toggleFold(p.id, depth)} aria-label={folded ? 'Show sub-projects' : 'Hide sub-projects'} aria-expanded={!folded}><Icon name="down" size={15} /></button>
      {:else}<span class="twist"></span>{/if}
      <a href="#/project/{p.id}" class:at={at('project', p.id)} class:done={!!p.completedAt} title={p.name}>
        <span class="dot" style:background={COLORS[p.color]}></span><span class="grow">{p.name}</span>{#if n}<i>{n}</i>{/if}
      </a>
    </div>
  {:else}
    <p class="hint">No projects yet.</p>
  {/each}
  {#if archived.length}
    <button class="fold" onclick={() => (showArchived = !showArchived)}><Icon name={showArchived ? 'down' : 'right'} size={16} />Archived ({archived.length})</button>
    {#if showArchived}
      {#each archived as { project: p } (p.id)}
        <a href="#/project/{p.id}" class:at={at('project', p.id)} class="old"><span class="dot" style:background={COLORS[p.color]}></span><span class="grow">{p.name}</span></a>
      {/each}
    {/if}
  {/if}

  <h3>Labels<button class="icon-btn" onclick={() => (ui.edit = { kind: 'label' })} aria-label="Add label"><Icon name="plus" size={18} /></button></h3>
  {#each d.labels as l (l.id)}
    <a href="#/label/{l.id}" class:at={at('label', l.id)}><span style:color={COLORS[l.color]}><Icon name="tag" size={18} /></span><span class="grow">{l.name}</span></a>
  {:else}
    <p class="hint">Type @name in a task to make one.</p>
  {/each}

  <h3>App</h3>
  <a href="#/settings" class:at={at('settings')}><Icon name="settings" /><span class="grow">Settings</span></a>
</nav>

<style>
  .side { display: flex; flex-direction: column; gap: 1px; padding: .5rem; }
  a, .fold { display: flex; align-items: center; gap: .7rem; padding: .55rem .6rem; border-radius: 10px; color: var(--text); text-decoration: none; min-height: 2.6rem; }
  a:hover { background: var(--raise); }
  a.at { background: var(--raise); color: var(--accent); }
  a i { font-style: normal; color: var(--dim); font-size: .85rem; }
  a.old { color: var(--dim); }
  a.done:not(.at) { color: var(--dim); }
  a.done .grow { text-decoration: line-through; }
  .grow { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  h3 { display: flex; align-items: center; justify-content: space-between; color: var(--dim); font-size: .8rem; font-weight: 600; text-transform: uppercase; letter-spacing: .05em;
    padding: 0 .2rem 0 .6rem; margin-top: 1rem; min-height: 2.5rem; }
  .hint { color: var(--dim); font-size: .85rem; padding: .2rem .6rem; }
  .fold { color: var(--dim); font-size: .9rem; width: 100%; }
  .dot { margin: 0 .25rem; }
  .prow { display: flex; align-items: center; }
  .prow a { flex: 1; min-width: 0; padding-left: .2rem; }
  .twist { width: 1.5rem; height: 2.6rem; display: grid; place-items: center; color: var(--dim); flex: none; transition: transform .15s; }
  .twist.shut { transform: rotate(-90deg); }
</style>
