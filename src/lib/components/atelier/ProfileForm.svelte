<script lang="ts">
  import { get } from 'svelte/store';
  import { allStock } from '$lib/atelier/catalog';
  import { JOINERY_INFO, missingTools, TOOL_LABELS } from '$lib/atelier/joinery';
  import { projectProfile } from '$lib/atelier/sync';
  import type { AtelierProfile, JoineryMode, ToolId } from '$lib/atelier/types';
  import { commitItemDetails, currentProject } from '$lib/stores/project';

  const profile = $derived($currentProject ? projectProfile($currentProject) : null);
  const stores = [...new Set(allStock().map(s => s.store))].sort();
  const modes = Object.keys(JOINERY_INFO) as JoineryMode[];
  const tools = Object.keys(TOOL_LABELS) as ToolId[];
  let error = $state('');

  function save(patch: Partial<AtelierProfile>) {
    const project = get(currentProject);
    if (!project || !profile) return;
    error = '';
    const next = structuredClone(project) as typeof project & { atelierProfile?: AtelierProfile };
    next.atelierProfile = { ...profile, ...patch };
    try { commitItemDetails(project, next, 'Atelier: workshop profile changed'); }
    catch (e) { error = e instanceof Error ? e.message : String(e); }
  }

  function toggleTool(tool: ToolId, on: boolean) {
    if (!profile) return;
    save({ tools: on ? [...profile.tools, tool] : profile.tools.filter(t => t !== tool) });
  }

  const int = (raw: string, min: number, max: number) => Math.min(max, Math.max(min, Math.round(Number(raw) || 0)));
</script>

{#if profile}
  <div class="space-y-3 text-sm">
    <fieldset>
      <legend class="text-xs text-gray-500 mb-1">Decoupe des panneaux</legend>
      <label class="mr-3"><input type="radio" name="atelier-cutting" checked={profile.cutting === 'store'} onchange={() => save({ cutting: 'store' })} /> En magasin</label>
      <label><input type="radio" name="atelier-cutting" checked={profile.cutting === 'home'} onchange={() => save({ cutting: 'home' })} /> Moi-meme</label>
    </fieldset>

    <label class="block">
      <span class="text-xs text-gray-500">Magasin prefere</span>
      <select class="w-full px-2 py-1 border border-gray-200 rounded" value={profile.store} onchange={(e) => save({ store: (e.currentTarget as HTMLSelectElement).value })}>
        {#each stores as store (store)}<option value={store}>{store}</option>{/each}
      </select>
    </label>

    <fieldset>
      <legend class="text-xs text-gray-500 mb-1">Outils disponibles</legend>
      {#each tools as tool (tool)}
        <label class="block"><input type="checkbox" checked={profile.tools.includes(tool)} onchange={(e) => toggleTool(tool, (e.currentTarget as HTMLInputElement).checked)} /> {TOOL_LABELS[tool]}</label>
      {/each}
    </fieldset>

    <fieldset>
      <legend class="text-xs text-gray-500 mb-1">Assemblage</legend>
      {#each modes as mode (mode)}
        {@const missing = missingTools(mode, profile)}
        <label class="block {missing.length ? 'text-gray-400' : ''}" title={JOINERY_INFO[mode].pros + ' ' + JOINERY_INFO[mode].cons}>
          <input type="radio" name="atelier-joinery" disabled={missing.length > 0} checked={profile.joinery === mode} onchange={() => save({ joinery: mode })} />
          {JOINERY_INFO[mode].label}
          {#if missing.length}<span class="block pl-5 text-xs">Demande : {missing.map(t => TOOL_LABELS[t]).join(', ')}</span>{/if}
        </label>
      {/each}
    </fieldset>

    <div class="grid grid-cols-2 gap-2">
      <label class="block"><span class="text-xs text-gray-500">Trait de scie (mm)</span>
        <input type="number" min="0" max="10" class="w-full px-2 py-1 border border-gray-200 rounded" value={profile.kerf}
          onchange={(e) => save({ kerf: int((e.currentTarget as HTMLInputElement).value, 0, 10) })} /></label>
      <label class="block"><span class="text-xs text-gray-500">Bande mini (mm)</span>
        <input type="number" min="0" max="1000" step="10" class="w-full px-2 py-1 border border-gray-200 rounded" value={profile.minStripWidth}
          onchange={(e) => save({ minStripWidth: int((e.currentTarget as HTMLInputElement).value, 0, 1000) })} /></label>
    </div>
    {#if error}<p class="text-xs text-red-600">{error}</p>{/if}
  </div>
{/if}
