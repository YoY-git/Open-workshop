<script lang="ts">
  import { locale } from '$lib/i18n';
  import { furnitureName, customModelName } from '$lib/i18n/furnitureNames';
  import { activeFloor, canvasCamX, canvasCamY, currentProject, selectedElementId, viewMode } from '$lib/stores/project';
  import { FAMILIES, LIBRARY, entrySize, type LibraryEntry } from '$lib/atelier/library/entries';
  import { placementPoint, type LibraryFields } from '$lib/atelier/library';
  import type { FurnitureItem } from '$lib/models/types';
  import { downloadLibraryBackup, storageErrorMessage } from '$lib/services/datastore';
  import { duplicate, endCarry, orbitCenter, placeLibraryEntry, startCarry, putAway, rotateQuarter, selectFurniture, setHidden, showAll } from './libraryActions';

  type Item = FurnitureItem & LibraryFields;

  let search = $state('');
  let collapsed: Record<string, boolean> = $state({});
  let openEntries: Record<string, boolean> = $state({});
  let othersOpen = $state(false);
  let backupError = $state('');

  // Les plans ne vivent que dans ce navigateur : une sauvegarde reguliere est la seule copie de secours.
  async function backupPlans() {
    try { await downloadLibraryBackup(); backupError = ''; }
    catch (error) { backupError = storageErrorMessage(error); }
  }

  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  // Copies : le plan modifie ses meubles en place, une copie fait voir chaque changement (masque, rotation).
  let items = $derived(($activeFloor?.furniture ?? []).map(f => ({ ...f })) as Item[]);
  let byEntry = $derived.by(() => {
    const m = new Map<string, Item[]>();
    for (const it of items) if (it.atelierLib) m.set(it.atelierLib, [...(m.get(it.atelierLib) ?? []), it]);
    return m;
  });
  let others = $derived(items.filter(it => !it.atelierLib));
  let hiddenIds = $derived(items.filter(it => it.atelierHidden).map(it => it.id));
  let families = $derived(FAMILIES.map(f => ({
    ...f,
    entries: LIBRARY.filter(e => e.family === f.id && (!search || norm(e.name).includes(norm(search)))),
  })).filter(f => f.entries.length));

  const dims = (e: LibraryEntry) => {
    const s = entrySize(e);
    return [s.width, s.depth, s.height].filter(v => v !== undefined).map(v => Math.round(v! * 10) / 10).join(' x ');
  };
  const swatch = (e: LibraryEntry) => 'catalogId' in e.shape ? (e.shape.color ?? '#9ca3af')
    : String(e.shape.atelier.template?.params.color ?? (e.family === 'a-construire' ? '#c8a27a' : '#9ca3af'));
  const otherName = (it: Item) => it.atelier?.name ?? customModelName(it, $currentProject) ?? furnitureName(it.catalogId, $locale);

  function dragStart(e: DragEvent, entry: LibraryEntry) {
    e.dataTransfer?.setData('application/o3d-type', 'atelier-library');
    e.dataTransfer?.setData('application/o3d-id', entry.id);
    // Pas d'image de glisser du navigateur : le plan et la 3D dessinent le meuble lui-meme sous la souris.
    if (e.dataTransfer) e.dataTransfer.setDragImage(blank, 0, 0);
    startCarry(entry.id);
  }
  const blank = typeof document !== 'undefined' ? Object.assign(document.createElement('canvas'), { width: 1, height: 1 }) : undefined!;
</script>

{#snippet itemTools(it: Item, label: string)}
  <div class="flex items-center gap-1 py-0.5 pl-2 text-[11px] rounded {$selectedElementId === it.id ? 'bg-blue-50' : ''}">
    <button class="flex-1 text-left truncate {it.atelierHidden ? 'text-gray-400 italic' : 'text-gray-700'} hover:text-blue-600"
      title="Selectionner sur le plan" onclick={() => selectFurniture(it.id)}>{label}</button>
    <button class="px-1 hover:bg-gray-100 rounded" title={it.atelierHidden ? 'Afficher' : 'Masquer'}
      onclick={() => setHidden(it.id, !it.atelierHidden)}>{it.atelierHidden ? '🙈' : '👁'}</button>
    <button class="px-1 hover:bg-gray-100 rounded" title="Tourner de 90 degres" onclick={() => rotateQuarter(it.id)}>↻</button>
    {#if it.atelierLib}
      <button class="px-1 hover:bg-gray-100 rounded" title="Dupliquer" onclick={() => duplicate(it.id)}>⧉</button>
      <button class="px-1 hover:bg-red-50 text-red-500 rounded" title="Ranger (retirer du plan, reste dans la bibliotheque)"
        onclick={() => putAway(it.id)}>✕</button>
    {/if}
  </div>
{/snippet}

<div class="space-y-2">
  <div role="note" class="rounded border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] text-amber-900 leading-snug">
    Vos plans restent dans ce navigateur, sur cet appareil : ni compte ni serveur. Un nettoyage du navigateur ou une
    navigation privee les efface. Sauvegardez regulierement :
    <button type="button" class="font-semibold underline" onclick={backupPlans}>telecharger tous mes plans</button>
    (a restaurer depuis l'accueil, "Restore a library backup").
    {#if backupError}<span class="block text-red-700">{backupError}</span>{/if}
  </div>
  <div class="text-[11px] text-gray-500 leading-snug">
    Glisse un meuble sur le plan ou dans la 3D (ou ＋ : centre de la vue). Les objets ⤓ se posent sur la table ou le bar.
    Etirer un rangement a construire aux poignees recalcule le meuble. Bord
    <span class="text-green-600 font-semibold">vert</span> : cotes mesurees ;
    <span class="text-orange-500 font-semibold">orange</span> : estimees (cm, l x p x h). Nom en gras : sur le plan.
  </div>
  <input class="w-full px-2 py-1 border border-gray-200 rounded text-sm" placeholder="Chercher un meuble" bind:value={search} />
  {#if hiddenIds.length}
    <button class="w-full text-[11px] px-2 py-1 rounded bg-amber-50 text-amber-800 hover:bg-amber-100"
      onclick={() => showAll(hiddenIds)}>🙈 {hiddenIds.length} masque{hiddenIds.length > 1 ? 's' : ''} : tout afficher</button>
  {/if}

  {#each families as fam (fam.id)}
    <div>
      <button class="w-full flex items-center gap-1 text-xs font-semibold text-gray-700 py-1"
        onclick={() => (collapsed[fam.id] = !collapsed[fam.id])}>
        <span class="w-3 text-gray-400">{collapsed[fam.id] && !search ? '▸' : '▾'}</span>
        <span>{fam.icon}</span><span class="flex-1 text-left">{fam.label}</span>
        <span class="text-[10px] font-normal text-gray-400">{fam.entries.length}</span>
      </button>
      {#if !collapsed[fam.id] || search}
        <div class="space-y-1">
          {#each fam.entries as entry (entry.id)}
            {@const placed = byEntry.get(entry.id) ?? []}
            <div class="border border-gray-200 border-l-4 rounded hover:border-blue-300 {entry.status === 'mesure' ? 'border-l-green-500' : 'border-l-orange-400'}">
              <div class="flex items-center gap-1.5 pl-1.5 pr-1 py-1 cursor-grab" draggable="true" role="listitem"
                ondragstart={(e) => dragStart(e, entry)} ondragend={endCarry}
                title={`${entry.name}${entry.note ? ` : ${entry.note}` : ''} (${entry.status === 'mesure' ? 'cotes mesurees' : 'cotes estimees sur photo'}${placed.length ? '' : ', en reserve'})`}>
                <span class="w-3.5 h-3.5 rounded-sm border border-gray-300 shrink-0" style="background-color: {swatch(entry)}"></span>
                <button class="flex-1 min-w-0 text-left" onclick={() => (openEntries[entry.id] = !openEntries[entry.id])}>
                  <div class="text-xs leading-tight {placed.length ? 'text-gray-900 font-medium' : 'text-gray-600'}">{entry.name}</div>
                  <div class="text-[10px] text-gray-400 whitespace-nowrap">
                    {dims(entry)}{#if entry.posable}<span class="ml-1" title="Se pose sur une table ou le bar">⤓</span>{/if}
                  </div>
                </button>
                {#if placed.length}
                  <span class="text-[10px] px-1 rounded bg-blue-100 text-blue-700" title="Exemplaires sur le plan (clic sur le nom : les voir)">×{placed.length}</span>
                {/if}
                <button class="text-sm px-1 text-blue-600 hover:bg-blue-50 rounded" title="Poser au centre de la vue"
                  onclick={() => placeLibraryEntry(entry.id, placementPoint($viewMode, orbitCenter(), { x: $canvasCamX, y: $canvasCamY }))}>＋</button>
              </div>
              {#if openEntries[entry.id] && placed.length}
                <div class="border-t border-gray-100 py-0.5">
                  {#each placed as it, i (it.id)}
                    {@render itemTools(it, `${entry.name} ${placed.length > 1 ? i + 1 : ''}`)}
                  {/each}
                </div>
              {/if}
            </div>
          {/each}
        </div>
      {/if}
    </div>
  {/each}

  {#if others.length}
    <div class="pt-1 border-t border-gray-100">
      <button class="w-full flex items-center gap-1 text-xs font-semibold text-gray-700 py-1" onclick={() => (othersOpen = !othersOpen)}>
        <span class="w-3 text-gray-400">{othersOpen ? '▾' : '▸'}</span>
        <span>📐</span><span class="flex-1 text-left">Autres elements du plan</span>
        <span class="text-[10px] font-normal text-gray-400">{others.length}</span>
      </button>
      {#if othersOpen}
        {#each others as it (it.id)}
          {@render itemTools(it, otherName(it))}
        {/each}
      {/if}
    </div>
  {/if}
</div>
