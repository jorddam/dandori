<script lang="ts">
  import { COLORS } from '../lib/types'
  import { prefs, savePrefs, notify } from '../lib/ui.svelte'
  import { data, exportBackup, importBackup, status } from '../lib/store.svelte'
  import { buildLabel } from '../lib/build'
  import { today } from '../lib/dates'
  import { connect, DEFAULT_REPO, disconnect, syncNow, syncStatus } from '../lib/syncer.svelte'

  const d = $derived(data())
  let file: HTMLInputElement | undefined = $state()
  let armed = $state(false)
  let repo = $state(DEFAULT_REPO), token = $state(''), trying = $state(false), problem = $state('')
  async function link() { trying = true; problem = await connect(repo, token); trying = false; if (!problem) { token = ''; notify('Sync is on') } }
  const when = $derived(syncStatus.at ? new Date(syncStatus.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '')
  function download() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([exportBackup()], { type: 'application/json' }))
    a.download = `dandori-backup-${today()}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }
  async function restore() {
    const f = file?.files?.[0]
    if (!f) return
    try { notify(`Restored ${await importBackup(await f.text())} records`) } catch (e) { status.error = String((e as Error).message || e) }
    armed = false
    if (file) file.value = ''
  }
</script>

<div class="page">
  <header><h1>Settings</h1></header>

  <section class="group"><div class="head">Look</div>
    <div class="row"><span class="grow">Theme</span>
      <div class="seg">
        {#each ['dark', 'light'] as t (t)}<button class:on={prefs.theme === t} onclick={() => { prefs.theme = t as 'dark' | 'light'; savePrefs() }}>{t === 'dark' ? 'Dark' : 'Light'}</button>{/each}
      </div>
    </div>
    <div class="row"><span class="grow">Accent</span>
      <div class="swatches">
        {#each Object.entries(COLORS).filter(([k]) => k !== 'grey') as [key, hex] (key)}
          <button class:on={prefs.accent === key} style:background={hex} onclick={() => { prefs.accent = key; savePrefs() }} aria-label={key} aria-pressed={prefs.accent === key}></button>
        {/each}
      </div>
    </div>
  </section>

  <section class="group"><div class="head">Sync</div>
    {#if syncStatus.on}
      <div class="row"><span class="grow">{syncStatus.error ? 'Sync has a problem' : syncStatus.busy ? 'Syncing…' : when ? 'Synced at ' + when : 'Sync is on'}
        <small>{syncStatus.repo}{syncStatus.borrowed ? ' · using the ereader\'s token' : ''}</small></span>
        <button class="btn" onclick={() => void syncNow()} disabled={syncStatus.busy}>Sync now</button></div>
      {#if syncStatus.error}<p class="note bad">{syncStatus.error}</p>{/if}
      {#if !syncStatus.borrowed}<div class="row"><span class="grow">This device</span><button class="btn ghost" onclick={disconnect}>Turn sync off here</button></div>{/if}
    {:else}
      <p class="note">Sync keeps this device in step with your others through your private GitHub repository. Paste a token that can read and write that repository.</p>
      <label class="stack"><span>Repository</span><input type="text" bind:value={repo} autocapitalize="off" autocomplete="off" spellcheck="false" /></label>
      <label class="stack"><span>Token</span><input type="password" bind:value={token} placeholder="github_pat_…" autocomplete="off" /></label>
      {#if problem}<p class="note bad">{problem}</p>{/if}
      <div class="row"><span class="grow"></span><button class="btn primary" onclick={link} disabled={trying || !token.trim()}>{trying ? 'Checking…' : 'Turn sync on'}</button></div>
    {/if}
  </section>

  <section class="group"><div class="head">Your data</div>
    <p class="note">{syncStatus.on ? 'Your tasks are on this device and in your private repository.' : 'Tasks are kept on this device only until sync is turned on. A backup file is the only other copy.'}</p>
    <div class="row"><span class="grow">{d.tasks.length} tasks, {d.projects.length} projects, {d.labels.length} labels</span></div>
    <div class="row"><span class="grow">Backup</span><button class="btn" onclick={download}>Save a backup file</button></div>
    <div class="row"><span class="grow">Restore</span>
      {#if armed}
        <button class="btn danger" onclick={() => file?.click()}>Choose file: replaces everything here</button>
      {:else}<button class="btn" onclick={() => (armed = true)}>Restore from a backup</button>{/if}
      <input bind:this={file} type="file" accept="application/json,.json" onchange={restore} hidden />
    </div>
  </section>

  <section class="group"><div class="head">Keys</div>
    <p class="note keys"><kbd>Q</kbd> add a task · <kbd>/</kbd> search · <kbd>⌘K</kbd> go to anything · <kbd>G</kbd> then <kbd>I</kbd> <kbd>T</kbd> <kbd>U</kbd> Inbox, Today, Upcoming · <kbd>Z</kbd> undo · <kbd>Esc</kbd> close</p>
  </section>

  <p class="note build">段取り Dandori · build {buildLabel()}{status.memoryOnly ? ' · not saving: storage unavailable' : ''}</p>
</div>

<style>
  .row { display: flex; align-items: center; gap: .75rem; min-height: 3.2rem; border-bottom: 1px solid var(--line); flex-wrap: wrap; padding: .4rem 0; }
  .seg { display: flex; border: 1px solid var(--line); border-radius: 10px; overflow: hidden; }
  .seg button { padding: .45rem .9rem; }
  .seg button.on { background: var(--accent); color: var(--on-accent); font-weight: 600; }
  .swatches { display: flex; gap: .45rem; flex-wrap: wrap; }
  .swatches button { width: 1.7rem; height: 1.7rem; border-radius: 50%; }
  .swatches button.on { box-shadow: 0 0 0 2px var(--bg), 0 0 0 4px var(--text); }
  .note { color: var(--dim); font-size: .9rem; padding: .7rem 0; }
  .keys { line-height: 2; }
  .note.bad { color: var(--warn); }
  .row small { display: block; color: var(--dim); font-size: .8rem; }
  .stack { display: block; margin: .5rem 0; }
  .stack span { display: block; color: var(--dim); font-size: .85rem; margin-bottom: .25rem; }
  kbd { background: var(--raise); border: 1px solid var(--line); border-radius: 5px; padding: .05rem .4rem; font: inherit; font-size: .8rem; color: var(--text); }
  .build { margin-top: 1.5rem; font-size: .8rem; }
</style>
