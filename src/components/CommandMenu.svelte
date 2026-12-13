<script lang="ts">
  import { ui, go } from '../lib/ui.svelte'
  import { data } from '../lib/store.svelte'
  import { search } from '../lib/queries'
  import Icon from './Icon.svelte'

  // Cmd or Ctrl+K: type to jump to a list, a project, a label or a task
  interface Item { label: string; icon: string; run: () => void }
  let q = $state(''), index = $state(0)
  let input: HTMLInputElement | undefined = $state()
  $effect(() => { input?.focus() })
  const d = $derived(data())
  const items = $derived.by(() => {
    const all: Item[] = [
      { label: 'Add task', icon: 'plus', run: () => (ui.quickAdd = {}) },
      { label: 'Inbox', icon: 'inbox', run: () => go('#/inbox') },
      { label: 'Today', icon: 'today', run: () => go('#/today') },
      { label: 'Upcoming', icon: 'upcoming', run: () => go('#/upcoming') },
      { label: 'Add project', icon: 'folder', run: () => (ui.edit = { kind: 'project' }) },
      { label: 'Settings', icon: 'settings', run: () => go('#/settings') },
      ...d.projects.filter(p => !p.archived).map(p => ({ label: p.name, icon: 'folder', run: () => go('#/project/' + p.id) })),
      ...d.labels.map(l => ({ label: '@' + l.name, icon: 'tag', run: () => go('#/label/' + l.id) })),
    ]
    const w = q.trim().toLowerCase()
    const hits = w ? all.filter(i => i.label.toLowerCase().includes(w)) : all.slice(0, 6)
    const tasks = w ? search(d, w).slice(0, 8).map(t => ({ label: t.content, icon: 'check', run: () => (ui.detail = t.id) })) : []
    return [...hits, ...tasks]
  })
  $effect(() => { void q; index = 0 })
  function key(e: KeyboardEvent) {
    if (e.key === 'ArrowDown') { e.preventDefault(); index = Math.min(items.length - 1, index + 1) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); index = Math.max(0, index - 1) }
    else if (e.key === 'Enter' && items[index]) { e.preventDefault(); pick(items[index]) }
  }
  function pick(i: Item) { ui.command = false; i.run() }
</script>

<div class="backdrop" onclick={() => (ui.command = false)} role="presentation"></div>
<div class="box" role="dialog" aria-modal="true" aria-label="Go to">
  <input bind:this={input} bind:value={q} onkeydown={key} type="text" placeholder="Go to a list, a project or a task…" autocomplete="off" aria-label="Search" />
  <div class="list">
    {#each items as item, i (i + item.label)}
      <button class:on={i === index} onclick={() => pick(item)} onmousemove={() => (index = i)}><Icon name={item.icon} size={18} /><span>{item.label}</span></button>
    {:else}
      <p class="dim">Nothing matches.</p>
    {/each}
  </div>
</div>

<style>
  .backdrop { position: fixed; inset: 0; background: rgba(0, 0, 0, .5); z-index: 50; }
  .box { position: fixed; z-index: 51; top: 12vh; left: 50%; transform: translateX(-50%); width: min(34rem, 92vw); background: var(--panel); border: 1px solid var(--line);
    border-radius: 14px; overflow: hidden; box-shadow: 0 12px 40px rgba(0, 0, 0, .5); }
  input { border: 0; border-bottom: 1px solid var(--line); border-radius: 0; padding: .9rem 1rem; }
  .list { max-height: 50vh; overflow-y: auto; padding: .3rem; }
  button { display: flex; align-items: center; gap: .7rem; width: 100%; padding: .55rem .7rem; border-radius: 8px; text-align: left; }
  button.on { background: var(--raise); }
  button span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  p { padding: .8rem; }
</style>
