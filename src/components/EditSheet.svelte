<script lang="ts">
  import { COLORS } from '../lib/types'
  import { ui, go } from '../lib/ui.svelte'
  import { addLabel, addProject, addSection, data, updateLabel, updateProject, updateSection } from '../lib/store.svelte'
  import { projectTree } from '../lib/queries'
  import Sheet from './Sheet.svelte'

  // one small form for a project, a label or a section; with an id it edits, without it adds
  const req = ui.edit!
  const d = data()
  const existing = req.id ? (req.kind === 'project' ? d.projectById.get(req.id) : req.kind === 'label' ? d.labelById.get(req.id) : d.sections.find(s => s.id === req.id)) : undefined
  let name = $state(existing?.name ?? '')
  let color = $state(existing && 'color' in existing ? existing.color : 'grey')
  let favorite = $state(existing && 'favorite' in existing ? existing.favorite : false)
  let parentId = $state<string>(existing && existing.type === 'project' ? existing.parentId ?? '' : req.parentId ?? '')
  let input: HTMLInputElement | undefined = $state()
  $effect(() => { input?.focus() })

  // a project cannot be moved inside itself or one of its own sub-projects
  const parents = $derived.by(() => {
    const all = projectTree(d)
    if (!req.id) return all
    const i = all.findIndex(x => x.project.id === req.id)
    if (i < 0) return all
    let j = i + 1
    while (j < all.length && all[j].depth > all[i].depth) j++
    return [...all.slice(0, i), ...all.slice(j)]
  })
  const title = (req.id ? 'Edit ' : 'Add ') + req.kind

  function save() {
    const n = name.trim()
    if (!n) { input?.focus(); return }
    if (req.kind === 'project') {
      if (req.id) updateProject(req.id, { name: n, color, favorite, parentId: parentId || null })
      else go('#/project/' + addProject({ name: n, color, favorite, parentId: parentId || null }))
    } else if (req.kind === 'label') {
      if (req.id) updateLabel(req.id, { name: n.replace(/\s+/g, '_'), color, favorite }); else addLabel({ name: n.replace(/\s+/g, '_'), color, favorite })
    } else if (req.id) updateSection(req.id, { name: n }); else if (req.projectId) addSection(req.projectId, n)
    ui.edit = null
  }
</script>

<Sheet {title} onclose={() => (ui.edit = null)}>
  <input bind:this={input} bind:value={name} type="text" placeholder="Name" onkeydown={e => e.key === 'Enter' && save()} enterkeyhint="done" aria-label="Name" />
  {#if req.kind !== 'section'}
    <div class="swatches" role="radiogroup" aria-label="Colour">
      {#each Object.entries(COLORS) as [key, hex] (key)}
        <button class:on={color === key} style:background={hex} onclick={() => (color = key)} role="radio" aria-checked={color === key} aria-label={key}></button>
      {/each}
    </div>
    {#if req.kind === 'project'}
      <label class="line"><span>Inside</span>
        <select bind:value={parentId}>
          <option value="">No parent</option>
          {#each parents as p (p.project.id)}<option value={p.project.id}>{' '.repeat(p.depth)}{p.project.name}</option>{/each}
        </select>
      </label>
    {/if}
    <label class="line check"><input type="checkbox" bind:checked={favorite} /><span>Show in favourites</span></label>
  {/if}
  <div class="actions"><button class="btn ghost" onclick={() => (ui.edit = null)}>Cancel</button><button class="btn primary" onclick={save}>{req.id ? 'Save' : 'Add'}</button></div>
</Sheet>

<style>
  .swatches { display: flex; flex-wrap: wrap; gap: .6rem; margin: 1rem 0 .4rem; }
  .swatches button { width: 2rem; height: 2rem; border-radius: 50%; }
  .swatches button.on { box-shadow: 0 0 0 2px var(--panel), 0 0 0 4px var(--text); }
  .line { display: flex; align-items: center; gap: .75rem; margin-top: .8rem; }
  .line span { color: var(--dim); }
  .line select { flex: 1; }
  .check input { width: 1.2rem; height: 1.2rem; accent-color: var(--accent); }
  .check span { color: var(--text); }
  .actions { display: flex; justify-content: flex-end; gap: .5rem; margin-top: 1.2rem; }
</style>
