<script lang="ts">
  import { get } from 'svelte/store';
  import { buildFurniture } from '$lib/atelier/build';
  import { cutList, planCuts } from '$lib/atelier/cutting';
  import { shoppingList } from '$lib/atelier/shopping';
  import { projectProfile } from '$lib/atelier/sync';
  import { TEMPLATES } from '$lib/atelier/templates';
  import { TEMPLATE_IDS, type AtelierBlock, type ParamValue, type TemplateId } from '$lib/atelier/types';
  import { atelierErrors } from '$lib/services/atelierSync';
  import { canvasCamX, canvasCamY, commitItemDetails, currentProject, selectedElementId, selectedElementIds, selectedTool } from '$lib/stores/project';
  import AtelierPreview from './AtelierPreview.svelte';
  import ParamForm from './ParamForm.svelte';
  import ProfileForm from './ProfileForm.svelte';
  import FabricationSheet from './FabricationSheet.svelte';
  import PhotoSurveyDialog from './PhotoSurveyDialog.svelte';
  import { atelierDraft, draftKey, editableTemplate, knownTemplateId, templateDefaults as defaults } from './draft';

  type AtelierItem = { id: string; atelier?: AtelierBlock };

  const draft = get(atelierDraft);
  let templateId = $state<TemplateId>(knownTemplateId(draft.templateId));
  let values = $state<Record<string, ParamValue>>(draft.values);
  let explode = $state(draft.explode);
  let loadedFor: string | null = draft.loadedFor;
  $effect(() => { atelierDraft.set({ templateId, values, explode, loadedFor }); });
  let status = $state('');
  let error = $state('');
  let profileOpen = $state(false);
  let sheetOpen = $state(false);
  let surveyOpen = $state(false);

  const profile = $derived($currentProject ? projectProfile($currentProject) : null);
  const block = $derived<AtelierBlock>({ version: 1, template: { id: templateId, params: values } });
  const result = $derived.by(() => {
    if (!profile) return { build: null, message: '' };
    try { return { build: buildFurniture(block, profile), message: '' }; }
    catch (e) { return { build: null, message: e instanceof Error ? e.message : String(e) }; }
  });
  const plan = $derived(result.build && profile ? planCuts(cutList(result.build), profile) : null);
  const purchases = $derived(result.build && plan && profile ? shoppingList(result.build, plan, profile) : []);
  const total = $derived(purchases.reduce((s, l) => s + (l.unitPrice ?? 0) * l.qty, 0));
  const unpriced = $derived(purchases.some(l => l.unitPrice === undefined));

  /** Meuble atelier selectionne sur l'etage actif, si son bloc est editable ici (gabarit connu). */
  const selected = $derived.by(() => {
    const project = $currentProject, id = $selectedElementId;
    if (!project || !id) return null;
    const floor = project.floors.find(f => f.id === project.activeFloorId);
    const item = floor?.furniture.find(f => f.id === id) as AtelierItem | undefined;
    const editable = item ? editableTemplate(item.atelier) : null;
    return item && editable ? { id: item.id, key: draftKey(item.id, item.atelier), ...editable } : null;
  });

  // A la selection d'un meuble atelier, ou quand son gabarit change (Claude), ses parametres remplissent le formulaire.
  $effect(() => {
    const item = selected;
    if (!item) { if (loadedFor !== null) { loadedFor = null; atelierDraft.update(d => ({ ...d, loadedFor })); } return; }
    if (item.key === loadedFor) return;
    loadedFor = item.key;
    atelierDraft.update(d => ({ ...d, loadedFor }));
    templateId = item.templateId;
    values = item.values;
  });

  function chooseTemplate(id: TemplateId) { templateId = id; values = defaults(id); }

  function insert() {
    const project = get(currentProject);
    if (!project || !result.build) return;
    error = ''; status = '';
    const next = structuredClone(project);
    const floor = next.floors.find(f => f.id === next.activeFloorId);
    if (!floor) return;
    const id = `atelier-${crypto.randomUUID().slice(0, 8)}`;
    floor.furniture.push({ id, catalogId: 'atelier', position: { x: get(canvasCamX), y: get(canvasCamY) }, rotation: 0,
      scale: { x: 1, y: 1, z: 1 }, atelier: { version: 1, template: { id: templateId, params: { ...values } } } } as typeof floor.furniture[number]);
    try {
      commitItemDetails(project, next, 'Atelier: furniture inserted');
      selectedTool.set('select'); selectedElementId.set(id); selectedElementIds.set(new Set());
      status = 'Meuble insere au centre de la vue ; son modele 3D arrive dans un instant.';
    } catch (e) { error = e instanceof Error ? e.message : String(e); }
  }

  function updateSelection() {
    const project = get(currentProject), item = selected;
    if (!project || !item || !result.build) return;
    error = ''; status = '';
    const next = structuredClone(project);
    const target = next.floors.find(f => f.id === next.activeFloorId)?.furniture.find(f => f.id === item.id) as AtelierItem | undefined;
    if (!target?.atelier) return;
    target.atelier = { ...target.atelier, template: { id: templateId, params: { ...values } } };
    try { commitItemDetails(project, next, 'Atelier: furniture updated'); status = 'Meuble mis a jour.'; }
    catch (e) { error = e instanceof Error ? e.message : String(e); }
  }

  const mm = (n: number) => `${(n / 10).toLocaleString('fr-FR')} cm`;
</script>

<div class="space-y-3 text-sm">
  <label class="block">
    <span class="text-xs text-gray-500">Gabarit</span>
    <select class="w-full px-2 py-1 border border-gray-200 rounded" value={templateId} onchange={(e) => chooseTemplate((e.currentTarget as HTMLSelectElement).value as TemplateId)}>
      {#each TEMPLATE_IDS as id (id)}<option value={id}>{TEMPLATES[id].name}</option>{/each}
    </select>
  </label>

  <AtelierPreview build={result.build} {explode} />
  <label class="block">
    <span class="text-xs text-gray-500">Vue eclatee</span>
    <input type="range" min="0" max="1" step="0.05" class="w-full" bind:value={explode} />
  </label>

  {#if result.build}
    <div class="rounded bg-gray-50 p-2 text-xs space-y-1">
      <div><b>Hors tout :</b> {mm(result.build.size.width)} x {mm(result.build.size.depth)} x {mm(result.build.size.height)} (L x P x H)</div>
      <div><b>Pieces :</b> {result.build.pieces.length}</div>
      {#each purchases.filter(l => l.kind === 'stock') as line (line.ref)}
        <div>{line.qty} x {line.label} ({line.store}{line.verified ? '' : ', prix non verifie'})</div>
      {/each}
      <div><b>Achats estimes :</b> {total.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })}{unpriced ? ' (hors articles sans prix)' : ''}</div>
      {#each [...result.build.warnings, ...(plan?.warnings ?? [])] as warning, i (i)}
        <div class="text-amber-700">{warning}</div>
      {/each}
    </div>
  {:else if result.message}
    <p class="text-xs text-red-600">{result.message}</p>
  {/if}

  <ParamForm defs={TEMPLATES[templateId].params} bind:values />

  <div class="flex flex-col gap-2">
    <button type="button" class="px-3 py-2 bg-blue-500 text-white rounded-lg font-medium hover:bg-blue-600 disabled:opacity-50" disabled={!result.build} onclick={insert}>Inserer dans le plan</button>
    <button type="button" class="px-3 py-2 border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-50" disabled={!selected || !result.build} onclick={updateSelection}>Mettre a jour la selection</button>
    <button type="button" class="px-3 py-2 border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-50" disabled={!result.build} onclick={() => (sheetOpen = true)}>Fiche de fabrication</button>
    <button type="button" class="px-3 py-2 border border-gray-200 rounded-lg hover:bg-gray-50" onclick={() => (surveyOpen = true)}>Releve photo</button>
  </div>
  {#if status}<p class="text-xs text-green-700">{status}</p>{/if}
  {#if error}<p class="text-xs text-red-600">{error}</p>{/if}
  {#each $atelierErrors as e (e.itemId + e.message)}
    <p class="text-xs text-red-600">Meuble {e.itemId} : {e.message}</p>
  {/each}

  <div class="border-t border-gray-200 pt-2">
    <button type="button" class="w-full text-left text-xs font-semibold text-gray-500 uppercase" onclick={() => (profileOpen = !profileOpen)}>
      {profileOpen ? '▾' : '▸'} Profil d'atelier
    </button>
    {#if profileOpen}<div class="mt-2"><ProfileForm /></div>{/if}
  </div>
</div>

{#if sheetOpen && profile && result.build}
  <FabricationSheet block={block} profile={profile} onClose={() => (sheetOpen = false)} />
{/if}

{#if surveyOpen}
  <PhotoSurveyDialog onClose={() => (surveyOpen = false)} />
{/if}
