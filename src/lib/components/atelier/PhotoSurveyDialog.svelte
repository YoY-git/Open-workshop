<script lang="ts">
  import { get } from 'svelte/store';
  import { planSurvey, type SurveyReport } from '$lib/atelier/survey/apply';
  import type { Pt } from '$lib/atelier/survey/homography';
  import { averageColor, findWallCorner, refineCorner, toGray } from '$lib/atelier/survey/image';
  import { parseSurvey, pointsFor, readSurveys, SURVEY_ELEMENT_TYPES, writeSurvey, type Corner, type Survey, type SurveyElement, type SurveyElementType, type SurveyPhoto } from '$lib/atelier/survey/model';
  import { placements, surveyChecks, surveyIssues } from '$lib/atelier/survey/wall';
  import { checkPhotoStorage, photoPreview, prepareItemPhoto } from '$lib/services/itemPhotos';
  import { commitItemDetails, currentProject } from '$lib/stores/project';
  import { getSnapshots } from '$lib/stores/versionHistory';
  import { hitPoint, innerRect, photoStep, REFERENCE_COLOR, readDepth, readMeasure, SHOOTING_TIPS, surveyFingerprint, TYPE_COLORS, TYPE_LABELS, unsampled } from './surveyUi';

  let { onClose }: { onClose: () => void } = $props();

  const CORNERS: Corner[] = ['BG', 'BD', 'HD', 'HG'];
  const CORNER_LABELS: Record<Corner, string> = { BG: 'bas gauche', BD: 'bas droit', HD: 'haut droit', HG: 'haut gauche' };
  const WINDOW_TYPES = ['standard', 'fixed', 'casement', 'sliding', 'bay'];
  const DOOR_TYPES = ['single', 'double', 'sliding', 'french', 'pocket', 'bifold', 'opening', 'garage'];

  let pieces = $state<string[]>([]);
  let survey = $state<Survey | null>(null);
  let index = $state(0);
  let selected = $state<{ kind: 'ref'; i: number } | { kind: 'el'; id: string } | null>(null);
  let adding = $state<{ type: SurveyElementType; points: Pt[] } | null>(null);
  let dragging: { kind: 'ref'; i: number } | { kind: 'el'; id: string; pi: number } | null = null;
  let undoRefine = $state<{ i: number; img: Pt } | null>(null);
  let busy = $state(false);
  let status = $state('');
  let errors = $state<string[]>([]);
  let report = $state<SurveyReport | null>(null);
  /** Empreinte du dernier etat charge ou enregistre ; action en attente de confirmation si le releve a change. */
  let baseline = $state('');
  let leaving = $state<{ label: string; run: () => void } | null>(null);
  const markClean = () => { baseline = surveyFingerprint($state.snapshot(survey) as Survey | null); };
  /** Lance `run` tout de suite si rien n'est perdu, sinon demande confirmation dans la boite. */
  function guard(label: string, run: () => void) {
    if (!survey || surveyFingerprint($state.snapshot(survey) as Survey) === baseline) run();
    else leaving = { label, run };
  }
  let sizes = $state<Record<string, { w: number; h: number }>>({});
  const pixels = new Map<string, ImageData>();

  const stored = $derived($currentProject ? readSurveys($currentProject) : []);
  const photo = $derived<SurveyPhoto | null>(survey?.photos[index] ?? null);
  const size = $derived(photo ? sizes[photo.file] : undefined);
  const floor = $derived($currentProject && survey ? $currentProject.floors.find(f => f.id === survey!.floorId) ?? null : null);
  const analysis = $derived.by(() => {
    if (!$currentProject || !survey) return null;
    const s = $state.snapshot(survey) as Survey, { items, issues } = placements($currentProject, s);
    return { checks: surveyChecks(items), issues: [...issues, ...surveyIssues($currentProject, s, items)] };
  });
  const selectedElement = $derived.by(() => {
    const s = selected;
    return s?.kind === 'el' && photo ? photo.elements.find(e => e.id === s.id) ?? null : null;
  });

  fetch('/agent-bridge/releves').then(r => (r.ok ? r.json() : { pieces: [] })).then(d => (pieces = d.pieces ?? [])).catch(() => (pieces = []));

  function reset() { index = 0; selected = null; adding = null; report = null; errors = []; status = ''; undoRefine = null; pixels.clear(); sizes = {}; }

  function openStored(s: Survey) { reset(); survey = structuredClone(s); markClean(); }

  async function loadDraft(piece: string) {
    busy = true; errors = []; status = 'Chargement...';
    try {
      const res = await fetch(`/agent-bridge/releves?piece=${encodeURIComponent(piece)}`);
      if (!res.ok) throw new Error(`Brouillon introuvable pour ${piece}.`);
      const parsed = parseSurvey(await res.json());
      if (!parsed.survey) { errors = parsed.errors; status = ''; return; }
      const next = parsed.survey;
      for (const p of next.photos) {
        const img = await fetch(`/agent-bridge/releves?piece=${encodeURIComponent(piece)}&file=${encodeURIComponent(`vues/${p.file}`)}`);
        if (!img.ok) throw new Error(`Photo vues/${p.file} introuvable : lancer le script de preparation.`);
        const blob = await img.blob();
        const prepared = await prepareItemPhoto(new File([blob], p.file, { type: blob.type }));
        p.image = { name: `releve-${next.id}-${p.file}`, data: prepared.data };
      }
      const previous = stored.find(s => s.id === next.id);
      if (previous?.applied) next.applied = previous.applied;
      if (previous?.ceilingHeight && next.ceilingHeight === undefined) next.ceilingHeight = previous.ceilingHeight;
      reset();
      survey = next;
      markClean();
    } catch (e) {
      errors = [e instanceof Error ? e.message : String(e)]; status = '';
    } finally { busy = false; }
  }

  function onImageLoad(file: string, img: HTMLImageElement) {
    sizes = { ...sizes, [file]: { w: img.naturalWidth, h: img.naturalHeight } };
    const p = survey?.photos.find(q => q.file === file);
    if (p) for (const el of unsampled(p)) sampleColor(p, el);
  }

  function imageData(p: SurveyPhoto): ImageData | null {
    const s = sizes[p.file];
    if (!s || !p.image) return null;
    const known = pixels.get(p.file);
    if (known) return known;
    const img = document.querySelector(`img[data-survey-file="${CSS.escape(p.file)}"]`) as HTMLImageElement | null;
    if (!img) return null;
    const canvas = document.createElement('canvas');
    canvas.width = s.w; canvas.height = s.h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, s.w, s.h);
    pixels.set(p.file, data);
    return data;
  }

  function sampleColor(p: SurveyPhoto, el: SurveyElement) {
    if (el.type !== 'wall-color' && el.type !== 'radiator' && el.type !== 'object') return;
    const data = imageData(p), s = sizes[p.file];
    if (!data || !s || el.points.length < 2) return;
    el.color = averageColor(data, el.type === 'wall-color'
      ? { x0: Math.min(el.points[0].x, el.points[1].x) * s.w, y0: Math.min(el.points[0].y, el.points[1].y) * s.h,
          x1: Math.max(el.points[0].x, el.points[1].x) * s.w, y1: Math.max(el.points[0].y, el.points[1].y) * s.h }
      : innerRect(el.points[0], el.points[1], s.w, s.h));
  }

  function toNorm(event: PointerEvent): Pt {
    const box = (event.currentTarget as SVGSVGElement).getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)), y: Math.min(1, Math.max(0, (event.clientY - box.top) / box.height)) };
  }

  function newId(type: SurveyElementType): string {
    const used = new Set(survey!.photos.flatMap(p => p.elements.map(e => e.id)));
    let k = 1;
    while (used.has(`${type}-${k}`)) k++;
    return `${type}-${k}`;
  }

  function onPointerDown(event: PointerEvent) {
    if (!photo) return;
    const p = toNorm(event);
    if (photo.reference.length < 4 && !adding) {
      photo.reference.push({ img: p, corner: CORNERS.find(c => !photo!.reference.some(r => r.corner === c)) ?? 'BG' });
      selected = { kind: 'ref', i: photo.reference.length - 1 };
      return;
    }
    if (adding) {
      adding.points.push(p);
      if (adding.points.length === pointsFor(adding.type)) {
        const el: SurveyElement = { id: newId(adding.type), type: adding.type, points: adding.points, label: TYPE_LABELS[adding.type] };
        photo.elements.push(el);
        sampleColor(photo, photo.elements[photo.elements.length - 1]);
        selected = { kind: 'el', id: el.id };
        adding = null;
      }
      return;
    }
    const tol = 0.015;
    const r = hitPoint(photo.reference.map(x => x.img), p, tol);
    if (r >= 0) { dragging = { kind: 'ref', i: r }; selected = { kind: 'ref', i: r }; }
    else for (const el of photo.elements) {
      const pi = hitPoint(el.points, p, tol);
      if (pi >= 0) { dragging = { kind: 'el', id: el.id, pi }; selected = { kind: 'el', id: el.id }; break; }
    }
    if (dragging) (event.currentTarget as SVGSVGElement).setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: PointerEvent) {
    if (!dragging || !photo) return;
    const p = toNorm(event);
    if (dragging.kind === 'ref') photo.reference[dragging.i].img = p;
    else { const d = dragging, el = photo.elements.find(e => e.id === d.id); if (el) el.points[d.pi] = p; }
  }

  function onPointerUp() {
    if (dragging?.kind === 'el' && photo) { const d = dragging, el = photo.elements.find(e => e.id === d.id); if (el) sampleColor(photo, el); }
    dragging = null;
  }

  function refine() {
    if (!photo || selected?.kind !== 'ref') return;
    const data = imageData(photo), s = sizes[photo.file], ref = photo.reference[selected.i];
    if (!data || !s) return;
    // Coin du mur : intersection de ses aretes (sol ou plafond, mur voisin) ; point `at` : coin le plus net a 12 px.
    // Pixel i couvre [i, i + 1] dans la boite, centre en i pour la recherche : decalage d'un demi-pixel.
    const gray = toGray(data), pt = { x: ref.img.x * s.w - 0.5, y: ref.img.y * s.h - 0.5 };
    const found = ref.corner ? findWallCorner(gray, pt, ref.corner) : refineCorner(gray, pt);
    if (!found) {
      status = ref.corner ? 'Aretes du mur introuvables pres de ce point : placer le coin a la main (zoom).' : 'Pas de coin net pres de ce point : le placer a la main.';
      return;
    }
    undoRefine = { i: selected.i, img: { ...ref.img } };
    ref.img = { x: (found.x + 0.5) / s.w, y: (found.y + 0.5) / s.h };
    status = ref.corner ? "Coin affine sur les aretes du mur : verifier a l'oeil." : 'Coin affine.';
  }

  function cancelRefine() {
    if (!photo || !undoRefine) return;
    photo.reference[undoRefine.i].img = undoRefine.img;
    undoRefine = null;
  }

  function setRefMode(i: number, mode: 'corner' | 'at') {
    if (!photo) return;
    const ref = photo.reference[i];
    photo.reference[i] = mode === 'corner' ? { img: ref.img, corner: ref.corner ?? 'BG' } : { img: ref.img, at: ref.at ?? { u: 0, v: 0 } };
  }

  function removeElement(id: string) {
    if (!photo) return;
    photo.elements = photo.elements.filter(e => e.id !== id);
    selected = null;
  }

  function setMeasured(el: SurveyElement, key: 'left' | 'width' | 'height' | 'bottom', raw: string) {
    const v = readMeasure(raw);
    const m = { ...(el.measured ?? {}) };
    if (v === undefined) delete m[key]; else m[key] = v;
    el.measured = Object.keys(m).length ? m : undefined;
  }

  async function storageCheck(before: NonNullable<typeof $currentProject>, after: NonNullable<typeof $currentProject>) {
    const history = await getSnapshots(before.id);
    const estimate = await navigator.storage?.estimate?.().catch(() => undefined);
    checkPhotoStorage(before, after, history, estimate);
  }

  async function save() {
    const project = get(currentProject);
    if (!project || !survey) return;
    busy = true; errors = [];
    try {
      const next = writeSurvey(project, $state.snapshot(survey) as Survey);
      await storageCheck(project, next);
      commitItemDetails(project, next, 'Atelier: photo survey saved');
      markClean();
      status = 'Releve enregistre dans le projet.';
    } catch (e) { errors = [e instanceof Error ? e.message : String(e)]; } finally { busy = false; }
  }

  async function place(force: string[] = []) {
    const project = get(currentProject);
    if (!project || !survey) return;
    busy = true; errors = []; report = null;
    try {
      const r = planSurvey(project, $state.snapshot(survey) as Survey, { force });
      if (!r.ok) { errors = r.issues; return; }
      await storageCheck(project, r.project);
      commitItemDetails(project, r.project, 'Atelier: photo survey applied');
      const saved = readSurveys(r.project).find(s => s.id === survey!.id);
      if (saved) survey.applied = saved.applied;
      markClean();
      report = r.report;
      status = `Place dans le plan : ${r.report.created.length} cree(s), ${r.report.updated.length} mis a jour, ${r.report.removed.length} retire(s).`;
    } catch (e) { errors = [e instanceof Error ? e.message : String(e)]; } finally { busy = false; }
  }

  const fmt = (n: number | undefined) => (n === undefined ? '' : (Math.round(n * 10) / 10).toString());

  // Mini-plan de l'etage : cadre des murs.
  const plan = $derived.by(() => {
    if (!floor || !floor.walls.length) return null;
    const xs = floor.walls.flatMap(w => [w.start.x, w.end.x]), ys = floor.walls.flatMap(w => [w.start.y, w.end.y]);
    const x0 = Math.min(...xs) - 40, y0 = Math.min(...ys) - 40;
    return { x0, y0, w: Math.max(...xs) + 40 - x0, h: Math.max(...ys) + 40 - y0 };
  });

  function portal(node: HTMLElement) {
    document.body.appendChild(node);
    return { destroy() { node.remove(); } };
  }
  function onKey(event: KeyboardEvent) {
    if (event.key !== 'Escape') return;
    if (leaving) leaving = null; else if (adding) adding = null; else guard('Fermer', onClose);
  }
</script>

<svelte:window onkeydown={onKey} />

<div use:portal class="fixed inset-0 z-[1000] bg-black/40 flex justify-center overflow-y-auto py-4" role="dialog" aria-modal="true" aria-label="Releve photo">
  <section class="bg-white w-[1400px] max-w-[98vw] h-fit rounded-lg shadow-xl p-5 text-sm text-gray-800 space-y-4">
    <header class="flex items-center justify-between gap-4">
      <h2 class="text-lg font-semibold">Releve photo{survey ? ` : ${survey.name}` : ''}</h2>
      <div class="flex gap-2">
        {#if survey}
          <button type="button" class="px-3 py-1.5 border border-gray-200 rounded hover:bg-gray-50" onclick={() => guard('Autre releve', () => { survey = null; reset(); })}>Autre releve</button>
        {/if}
        <button type="button" class="px-3 py-1.5 border border-gray-200 rounded hover:bg-gray-50" onclick={() => guard('Fermer', onClose)}>Fermer</button>
      </div>
    </header>
    {#if leaving}
      <div class="flex flex-wrap items-center gap-3 bg-amber-50 border border-amber-300 rounded p-3" role="alertdialog" aria-label="Modifications non enregistrees">
        <p class="flex-1">Le releve a change depuis le dernier enregistrement (points, validations, cotes) : "{leaving.label}" le perd.
          "Enregistrer" ou "Placer dans le plan" le gardent dans le projet.</p>
        <button type="button" class="px-3 py-1.5 border border-red-300 text-red-700 rounded hover:bg-red-50" onclick={() => { const go = leaving!.run; leaving = null; go(); }}>Abandonner les modifications</button>
        <button type="button" class="px-3 py-1.5 bg-blue-500 text-white rounded hover:bg-blue-600" onclick={() => (leaving = null)}>Rester</button>
      </div>
    {/if}

    {#if !survey}
      <div class="grid grid-cols-2 gap-6">
        <div>
          <h3 class="font-semibold mb-2">Brouillons du dossier releves/</h3>
          {#each pieces as piece (piece)}
            <button type="button" class="block w-full text-left px-3 py-2 border border-gray-200 rounded mb-1 hover:bg-gray-50 disabled:opacity-50" disabled={busy} onclick={() => loadDraft(piece)}>{piece}</button>
          {:else}
            <p class="text-gray-500">Aucun brouillon (releves/&lt;piece&gt;/brouillon.json, serveur lance par npm run atelier:dev).</p>
          {/each}
        </div>
        <div>
          <h3 class="font-semibold mb-2">Releves enregistres dans le projet</h3>
          {#each stored as s (s.id)}
            <button type="button" class="block w-full text-left px-3 py-2 border border-gray-200 rounded mb-1 hover:bg-gray-50" onclick={() => openStored(s)}>{s.name} ({s.photos.length} photo(s))</button>
          {:else}
            <p class="text-gray-500">Aucun.</p>
          {/each}
        </div>
      </div>
      <details class="text-gray-600"><summary class="cursor-pointer">Conseils de prise de vue</summary>
        <ul class="list-disc ml-5 mt-1">{#each SHOOTING_TIPS as tip}<li>{tip}</li>{/each}</ul>
      </details>
    {:else}
      <div class="flex flex-wrap items-center gap-4">
        <label>Hauteur sous plafond mesuree (cm)
          <input type="number" class="w-24 ml-1 px-2 py-1 border border-gray-200 rounded" min="150" max="400" value={survey.ceilingHeight ?? ''}
            onchange={(e) => { const v = Number((e.currentTarget as HTMLInputElement).value); survey!.ceilingHeight = Number.isFinite(v) && v >= 150 && v <= 400 ? v : undefined; }} />
        </label>
        <button type="button" class="px-3 py-1.5 border border-gray-200 rounded hover:bg-gray-50 disabled:opacity-50" disabled={busy || !pieces.includes(survey.id)} onclick={() => guard('Recharger le brouillon', () => loadDraft(survey!.id))}>Recharger le brouillon</button>
        <details class="text-gray-600"><summary class="cursor-pointer">Conseils de prise de vue</summary>
          <ul class="list-disc ml-5 mt-1">{#each SHOOTING_TIPS as tip}<li>{tip}</li>{/each}</ul>
        </details>
      </div>
      {#if survey.measures.length}
        <div class="text-xs bg-amber-50 border border-amber-200 rounded p-2">
          <span class="font-semibold">A mesurer en priorite (Claude) :</span>
          {#each survey.measures as m}<span class="ml-2">{m.what}{m.why ? ` (${m.why})` : ''} ;</span>{/each}
        </div>
      {/if}

      <nav class="flex flex-wrap gap-2">
        {#each survey.photos as p, i (p.file)}
          <button type="button" class="px-2 py-1 rounded border {i === index ? 'border-blue-500 bg-blue-50' : 'border-gray-200'}"
            onclick={() => { index = i; selected = null; adding = null; undoRefine = null; }}>
            {p.file} <span class="text-xs text-gray-500">{p.view === 'wall' ? ({ reference: 'reference', elements: 'a valider', ready: 'validee' })[photoStep(p)] : p.view}</span>
          </button>
        {/each}
      </nav>

      {#if photo}
        <div class="grid grid-cols-[1fr_340px] gap-4">
          <div>
            {#if photo.image}
              <div class="relative select-none">
                <img src={photoPreview(photo.image.data)} alt={photo.file} data-survey-file={photo.file} class="w-full block" draggable="false"
                  onload={(e) => onImageLoad(photo!.file, e.currentTarget as HTMLImageElement)} />
                {#if size}
                  <svg class="absolute inset-0 w-full h-full {adding || photo.reference.length < 4 ? 'cursor-crosshair' : 'cursor-default'}" viewBox="0 0 {size.w} {size.h}" preserveAspectRatio="none"
                    role="application" onpointerdown={onPointerDown} onpointermove={onPointerMove} onpointerup={onPointerUp}>
                    {#if photo.reference.length >= 2}
                      <polygon points={photo.reference.map(r => `${r.img.x * size!.w},${r.img.y * size!.h}`).join(' ')} fill="none" stroke={REFERENCE_COLOR} stroke-width={size.w / 600} stroke-dasharray="{size.w / 150}" />
                    {/if}
                    {#each photo.reference as r, i}
                      <circle cx={r.img.x * size.w} cy={r.img.y * size.h} r={size.w / (selected?.kind === 'ref' && selected.i === i ? 110 : 160)} fill={REFERENCE_COLOR} stroke="#000" stroke-width={size.w / 1200} />
                      <text x={r.img.x * size.w + size.w / 120} y={r.img.y * size.h - size.w / 120} font-size={size.w / 60} fill={REFERENCE_COLOR} stroke="#000" stroke-width={size.w / 2400}>{r.corner ?? `${r.at?.u}, ${r.at?.v}`}</text>
                    {/each}
                    {#each photo.elements as el (el.id)}
                      {@const c = TYPE_COLORS[el.type]}
                      {#if el.points.length === 2}
                        <rect x={Math.min(el.points[0].x, el.points[1].x) * size.w} y={Math.min(el.points[0].y, el.points[1].y) * size.h}
                          width={Math.abs(el.points[0].x - el.points[1].x) * size.w} height={Math.abs(el.points[0].y - el.points[1].y) * size.h}
                          fill={el.color ?? 'none'} fill-opacity="0.25" stroke={c} stroke-width={size.w / (selectedElement?.id === el.id ? 300 : 600)} />
                      {/if}
                      {#each el.points as pt}
                        <circle cx={pt.x * size.w} cy={pt.y * size.h} r={size.w / 170} fill={c} stroke="#fff" stroke-width={size.w / 1200} />
                      {/each}
                      <text x={el.points[0].x * size.w + size.w / 100} y={el.points[0].y * size.h + size.w / 50} font-size={size.w / 70} fill={c} stroke="#fff" stroke-width={size.w / 3000}>{el.label}</text>
                    {/each}
                    {#if adding}
                      {#each adding.points as pt}<circle cx={pt.x * size.w} cy={pt.y * size.h} r={size.w / 170} fill={TYPE_COLORS[adding.type]} />{/each}
                    {/if}
                  </svg>
                {/if}
              </div>
            {:else}
              <p class="text-red-600">Photo absente : recharger le brouillon.</p>
            {/if}
            <p class="text-xs text-gray-500 mt-1">
              {#if photo.reference.length < 4 && !adding}Cliquer le coin {CORNER_LABELS[CORNERS.find(c => !photo!.reference.some(r => r.corner === c)) ?? 'BG']} du mur (ou un point connu).
              {:else if adding}{TYPE_LABELS[adding.type]} : cliquer {pointsFor(adding.type) === 1 ? 'son centre' : 'deux coins opposes (au nu du mur)'} ; Echap pour annuler.
              {:else}Glisser un point pour l'ajuster.{/if}
            </p>
          </div>

          <aside class="space-y-3">
            {#if photo.view === 'wall'}
              <div>
                <h3 class="font-semibold">Mur de cette photo</h3>
                {#if plan && floor}
                  <svg class="w-full border border-gray-200 rounded mt-1" viewBox="{plan.x0} {plan.y0} {plan.w} {plan.h}">
                    {#each floor.walls as w (w.id)}
                      <line x1={w.start.x} y1={w.start.y} x2={w.end.x} y2={w.end.y} stroke={w.id === photo.wallId ? '#2563eb' : '#9ca3af'}
                        stroke-width={w.id === photo.wallId ? Math.max(w.thickness, plan.w / 60) : Math.max(w.thickness, plan.w / 150)} class="cursor-pointer"
                        role="button" tabindex="-1" onclick={() => (photo!.wallId = w.id)} onkeydown={() => {}} />
                      {#if w.id === photo.wallId}
                        <circle cx={w.start.x} cy={w.start.y} r={plan.w / 40} fill="#dc2626" />
                        <text x={w.start.x + plan.w / 30} y={w.start.y - plan.w / 30} font-size={plan.w / 15} fill="#dc2626">A</text>
                      {/if}
                    {/each}
                  </svg>
                {:else}
                  <p class="text-red-600 text-xs">Etage {survey.floorId} absent du plan.</p>
                {/if}
                <div class="flex gap-2 mt-1">
                  <button type="button" class="flex-1 px-2 py-1 rounded border {photo.startOnLeft !== false ? 'border-blue-500 bg-blue-50' : 'border-gray-200'}" onclick={() => (photo!.startOnLeft = true)}>A a gauche sur la photo</button>
                  <button type="button" class="flex-1 px-2 py-1 rounded border {photo.startOnLeft === false ? 'border-blue-500 bg-blue-50' : 'border-gray-200'}" onclick={() => (photo!.startOnLeft = false)}>A a droite</button>
                </div>
              </div>
            {:else}
              <p class="text-gray-500">Vue {photo.view} : chargee, appliquee au plan 4b (sol et meubles).</p>
            {/if}

            {#if selected?.kind === 'ref' && photo.reference[selected.i]}
              {@const ref = photo.reference[selected.i]}
              {@const ri = selected.i}
              <div class="border border-gray-200 rounded p-2 space-y-1">
                <h3 class="font-semibold">Point de reference {ri + 1}</h3>
                <select class="w-full px-2 py-1 border border-gray-200 rounded" value={ref.corner ? 'corner' : 'at'} onchange={(e) => setRefMode(ri, (e.currentTarget as HTMLSelectElement).value as 'corner' | 'at')}>
                  <option value="corner">Coin du mur</option><option value="at">Point connu (cm sur le mur)</option>
                </select>
                {#if ref.corner}
                  <select class="w-full px-2 py-1 border border-gray-200 rounded" value={ref.corner} onchange={(e) => (ref.corner = (e.currentTarget as HTMLSelectElement).value as Corner)}>
                    {#each CORNERS as c}<option value={c}>{CORNER_LABELS[c]}</option>{/each}
                  </select>
                {:else if ref.at}
                  <div class="flex gap-2">
                    <label class="flex-1">u (depuis le coin gauche)<input type="number" class="w-full px-2 py-1 border border-gray-200 rounded" value={ref.at.u} onchange={(e) => (ref.at!.u = Number((e.currentTarget as HTMLInputElement).value))} /></label>
                    <label class="flex-1">v (depuis le sol)<input type="number" class="w-full px-2 py-1 border border-gray-200 rounded" value={ref.at.v} onchange={(e) => (ref.at!.v = Number((e.currentTarget as HTMLInputElement).value))} /></label>
                  </div>
                {/if}
                <div class="flex gap-2">
                  <button type="button" class="flex-1 px-2 py-1 border border-gray-200 rounded hover:bg-gray-50" onclick={refine}>Affiner le coin</button>
                  <button type="button" class="flex-1 px-2 py-1 border border-gray-200 rounded hover:bg-gray-50 disabled:opacity-50" disabled={!undoRefine || undoRefine.i !== ri} onclick={cancelRefine}>Annuler l'affinage</button>
                </div>
                <button type="button" class="w-full px-2 py-1 border border-red-200 text-red-700 rounded hover:bg-red-50" onclick={() => { photo!.reference.splice(ri, 1); photo!.validated = false; selected = null; }}>Retirer ce point</button>
              </div>
            {/if}

            {#if selectedElement}
              {@const el = selectedElement}
              <div class="border border-gray-200 rounded p-2 space-y-1">
                <h3 class="font-semibold">{el.label} <span class="text-xs text-gray-500">({el.id}{el.confidence ? `, confiance ${el.confidence}` : ''})</span></h3>
                {#if el.remark}<p class="text-xs text-gray-600">Claude : {el.remark}</p>{/if}
                <label class="block">Libelle<input class="w-full px-2 py-1 border border-gray-200 rounded" value={el.label} onchange={(e) => (el.label = (e.currentTarget as HTMLInputElement).value || el.id)} /></label>
                <label class="block">Type
                  <select class="w-full px-2 py-1 border border-gray-200 rounded" value={el.type}
                    onchange={(e) => { const t = (e.currentTarget as HTMLSelectElement).value as SurveyElementType; if (pointsFor(t) === el.points.length) { el.type = t; el.variant = undefined; } else status = 'Ce type demande un autre nombre de points : supprimer puis ajouter.'; }}>
                    {#each SURVEY_ELEMENT_TYPES as t}<option value={t}>{TYPE_LABELS[t]}</option>{/each}
                  </select>
                </label>
                {#if el.type === 'window' || el.type === 'door'}
                  <label class="block">Variante
                    <select class="w-full px-2 py-1 border border-gray-200 rounded" value={el.variant ?? (el.type === 'window' ? 'standard' : 'single')} onchange={(e) => (el.variant = (e.currentTarget as HTMLSelectElement).value)}>
                      {#each el.type === 'window' ? WINDOW_TYPES : DOOR_TYPES as v}<option value={v}>{v}</option>{/each}
                    </select>
                  </label>
                {/if}
                {#if el.type === 'radiator' || el.type === 'object'}
                  <label class="block">Profondeur (cm, {el.depthMeasured ? 'mesuree' : 'estimee'})
                    <input type="number" class="w-full px-2 py-1 border border-gray-200 rounded" value={el.depth ?? (el.type === 'radiator' ? 10 : 40)}
                      onchange={(e) => { const v = readDepth((e.currentTarget as HTMLInputElement).value); el.depth = v; el.depthMeasured = v !== undefined || undefined; }} />
                  </label>
                {/if}
                {#if el.color}<p class="flex items-center gap-2">Couleur relevee <span class="inline-block w-6 h-4 border" style="background:{el.color}"></span> {el.color}</p>{/if}
                {#if el.type !== 'wall-color'}
                  <p class="text-xs text-gray-500 pt-1">Mesure au metre (cm), facultatif :</p>
                  <div class="grid grid-cols-2 gap-1">
                    {#each (el.points.length === 2 ? [['left', 'depuis le coin gauche'], ['width', 'largeur'], ['height', 'hauteur'], ['bottom', 'bas depuis le sol']] : [['left', 'depuis le coin gauche'], ['bottom', 'hauteur du centre']]) as [k, label]}
                      <label class="text-xs">{label}<input type="number" class="w-full px-1 py-0.5 border border-gray-200 rounded" value={el.measured?.[k as 'left'] ?? ''}
                        onchange={(e) => setMeasured(el, k as 'left', (e.currentTarget as HTMLInputElement).value)} /></label>
                    {/each}
                  </div>
                {/if}
                <button type="button" class="w-full px-2 py-1 border border-red-200 text-red-700 rounded hover:bg-red-50" onclick={() => removeElement(el.id)}>Supprimer</button>
              </div>
            {/if}

            <div>
              <h3 class="font-semibold">Ajouter</h3>
              <div class="flex flex-wrap gap-1 mt-1">
                {#each SURVEY_ELEMENT_TYPES as t}
                  <button type="button" class="px-2 py-0.5 rounded border text-xs {adding?.type === t ? 'bg-blue-50 border-blue-500' : 'border-gray-200'}" style="color:{TYPE_COLORS[t]}"
                    disabled={photo.reference.length < 4} onclick={() => { adding = { type: t, points: [] }; selected = null; }}>{TYPE_LABELS[t]}</button>
                {/each}
              </div>
            </div>

            <button type="button" class="w-full px-3 py-2 rounded font-medium {photo.validated ? 'border border-gray-200' : 'bg-green-600 text-white hover:bg-green-700'} disabled:opacity-50"
              disabled={photo.view === 'wall' && photo.reference.length < 4} onclick={() => (photo!.validated = !photo!.validated)}>
              {photo.validated ? 'Devalider cette photo' : 'Valider cette photo'}
            </button>
          </aside>
        </div>
      {/if}

      {#if analysis}
        <div class="grid grid-cols-2 gap-4">
          <div>
            <h3 class="font-semibold">Cotes deduites des photos validees</h3>
            {#if analysis.checks.length}
              <table class="w-full text-xs mt-1">
                <thead><tr class="text-left text-gray-500"><th>Element</th><th>Cote</th><th>Deduite (estimee)</th><th>Mesuree</th><th>Ecart</th></tr></thead>
                <tbody>
                  {#each analysis.checks as c}
                    <tr class={c.remeasure ? 'text-red-700 font-semibold' : ''}>
                      <td>{c.label}</td><td>{({ left: 'position', width: 'largeur', height: 'hauteur', bottom: 'bas', photos: 'entre photos' })[c.field]}</td>
                      <td>{fmt(c.deduced)}</td><td>{fmt(c.measured)}</td><td>{fmt(c.delta)}{c.remeasure ? ' : a remesurer' : ''}</td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            {:else}
              <p class="text-xs text-gray-500">Saisir une cote au metre sur un element pour voir l'ecart avec la photo.</p>
            {/if}
          </div>
          <div>
            <h3 class="font-semibold">A corriger avant de placer</h3>
            {#each analysis.issues as issue}<p class="text-xs text-red-700">{issue}</p>{:else}<p class="text-xs text-green-700">Rien.</p>{/each}
          </div>
        </div>
      {/if}

      <footer class="flex flex-wrap items-center gap-2 border-t border-gray-200 pt-3">
        <button type="button" class="px-3 py-2 border border-gray-200 rounded hover:bg-gray-50 disabled:opacity-50" disabled={busy} onclick={save}>Enregistrer</button>
        <button type="button" class="px-3 py-2 bg-blue-500 text-white rounded font-medium hover:bg-blue-600 disabled:opacity-50" disabled={busy || !survey.photos.some(p => p.validated)} onclick={() => place()}>Placer dans le plan</button>
        {#if status}<span class="text-xs text-green-700">{status}</span>{/if}
      </footer>
      {#if report?.kept.length}
        <div class="text-xs space-y-1">
          <p class="font-semibold">Gardes tels quels (retouches a la main) :</p>
          {#each report.kept as k (k.key)}
            <p>{k.label} : {k.reason === 'modifie' ? 'modifie a la main, garde' : 'supprime a la main, non recree'}
              <button type="button" class="ml-2 px-2 py-0.5 border border-gray-200 rounded hover:bg-gray-50" onclick={() => place([k.key])}>Reprendre le releve</button></p>
          {/each}
        </div>
      {/if}
    {/if}
    {#each errors as e}<p class="text-xs text-red-700">{e}</p>{/each}
  </section>
</div>
