<script lang="ts">
  import * as THREE from 'three';
  import { euro, ficheData, materialName, PHASE_LABELS as PHASES, cm as cmValue } from '$lib/atelier/fiche';
  import { buildFurnitureGroup } from '$lib/atelier/geometry';
  import { JOINERY_INFO } from '$lib/atelier/joinery';
  import { cutSheetSvg } from '$lib/atelier/sheetSvg';
  import type { AtelierBlock, AtelierProfile } from '$lib/atelier/types';

  let { block, profile, onClose }: { block: AtelierBlock; profile: AtelierProfile; onClose: () => void } = $props();

  const fiche = $derived(ficheData(block, profile));
  const { build, lines, plan, marks, purchases, total, title, lineName, articles, rules } = $derived(fiche);
  const cm = (mm: number) => `${cmValue(mm)} cm`;

  /** Vue eclatee rendue une fois en image (imprimable, sans contexte WebGL vivant) ; re-rendue seulement si les pieces changent
   *  (le profil change d'identite a chaque modification du projet). */
  let explodedFor = '', explodedUrl = '';
  const exploded = $derived.by(() => {
    const key = JSON.stringify(build.pieces);
    if (key === explodedFor) return explodedUrl;
    explodedFor = key;
    explodedUrl = renderExploded();
    return explodedUrl;
  });

  function renderExploded() {
    try {
      const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
      renderer.setSize(900, 700, false);
      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#ffffff');
      scene.add(new THREE.AmbientLight(0xffffff, 1.6));
      const light = new THREE.DirectionalLight(0xffffff, 2.4);
      const group = buildFurnitureGroup(build, { explode: 0.7 });
      scene.add(group);
      const box = new THREE.Box3().setFromObject(group);
      const center = box.getCenter(new THREE.Vector3()), radius = box.getSize(new THREE.Vector3()).length();
      const camera = new THREE.PerspectiveCamera(32, 900 / 700, 0.01, 100);
      camera.position.copy(center).add(new THREE.Vector3(1, 0.6, 1.5).normalize().multiplyScalar(radius * 1.5));
      camera.lookAt(center);
      light.position.copy(camera.position).add(new THREE.Vector3(0.5, 1, 0));
      scene.add(light);
      renderer.render(scene, camera);
      const url = renderer.domElement.toDataURL('image/png');
      group.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
      renderer.forceContextLoss();
      renderer.dispose();
      return url;
    } catch { return ''; }
  }

  /** Deplace la fiche sous <body> : hors de la barre laterale (overflow cache) et seule a l'impression. */
  function portal(node: HTMLElement) {
    document.body.appendChild(node);
    return { destroy() { node.remove(); } };
  }

  function onKey(event: KeyboardEvent) { if (event.key === 'Escape') onClose(); }
</script>

<svelte:window onkeydown={onKey} />

<div use:portal class="atelier-fiche-overlay fixed inset-0 z-[1000] bg-black/40 flex justify-center overflow-y-auto py-6" role="dialog" aria-modal="true" aria-label="Fiche de fabrication">
  <article class="atelier-fiche bg-white w-[900px] max-w-[95vw] h-fit rounded-lg shadow-xl p-8 text-sm text-gray-800 space-y-6">
    <div class="no-print flex justify-end gap-2">
      <button type="button" class="px-3 py-1.5 bg-blue-500 text-white rounded hover:bg-blue-600" onclick={() => window.print()}>Imprimer / PDF</button>
      <button type="button" class="px-3 py-1.5 border border-gray-300 rounded hover:bg-gray-50" onclick={onClose}>Fermer</button>
    </div>

    <header>
      <h1 class="text-2xl font-bold">Fiche de fabrication : {title}</h1>
      <p>Hors tout : {cm(build.size.width)} (L) x {cm(build.size.depth)} (P) x {cm(build.size.height)} (H) ; {build.pieces.length} pieces.</p>
      <p>Profil : decoupe {profile.cutting === 'store' ? 'en magasin' : 'maison'} ; assemblage {JOINERY_INFO[profile.joinery].label.toLowerCase()} ;
        magasin prefere {profile.store} ; trait de scie {profile.kerf} mm.</p>
      {#each [...build.warnings, ...plan.warnings] as warning, i (i)}<p class="text-amber-700">{warning}</p>{/each}
    </header>

    <section>
      <h2 class="text-lg font-semibold mb-2">Liste de debit</h2>
      <table class="w-full border-collapse">
        <thead><tr class="border-b text-left"><th class="py-1">Rep.</th><th>Piece</th><th>Materiau</th><th class="text-right">Long.</th><th class="text-right">Larg.</th><th class="text-right">Ep.</th><th class="text-right">Qte</th><th class="pl-4">Fil</th></tr></thead>
        <tbody>
          {#each lines as line (line.pieceIds[0])}
            <tr class="border-b border-gray-100">
              <td class="py-1 font-bold">{marks[line.pieceIds[0]]}</td><td>{lineName(line.pieceIds)}</td><td>{materialName(line.material)}</td>
              <td class="text-right">{line.length}</td><td class="text-right">{line.width}</td><td class="text-right">{line.thickness}</td>
              <td class="text-right">{line.qty}</td><td class="pl-4">{line.grain === 'length' ? 'dans la longueur' : 'libre'}</td>
            </tr>
          {/each}
        </tbody>
      </table>
      <p class="text-xs text-gray-500 mt-1">Cotes en mm.</p>
    </section>

    <section class="space-y-3">
      <h2 class="text-lg font-semibold">{profile.cutting === 'store' ? 'Feuille de coupe pour le magasin' : 'Plans de coupe'}</h2>
      {#each plan.sheets as sheet, i (i)}
        <figure class="break-inside-avoid">
          <figcaption class="font-medium">Panneau {i + 1} : {materialName(sheet.stock.materialId)} {sheet.stock.length} x {sheet.stock.width} mm ({sheet.stock.store}) ; bandes de {sheet.strips.join(', ')} mm</figcaption>
          <div class="border border-gray-200">{@html cutSheetSvg(sheet, marks)}</div>
        </figure>
      {/each}
      {#each plan.oversize as line (line.pieceIds[0])}<p class="text-red-700">Sans format du commerce : {line.qty} x {line.length} x {line.width} mm</p>{/each}
      <p class="text-xs text-gray-500">Chute totale : {Math.round(plan.wasteRatio * 100)} %. Pointilles : coupes de refente (bandes), a faire en premier.</p>
    </section>

    {#if articles.length}
      <section>
        <h2 class="text-lg font-semibold mb-2">Pieces de reemploi et articles</h2>
        <ul class="list-disc pl-5">
          {#each articles as a (a.ref)}<li>{a.qty} x {a.label} : <span class="text-gray-500">{a.origin}</span></li>{/each}
        </ul>
      </section>
    {/if}

    <section>
      <h2 class="text-lg font-semibold mb-2">Quincaillerie</h2>
      <ul class="list-disc pl-5">
        {#each purchases.filter(l => l.kind === 'hardware') as line (line.ref)}
          <li>{line.units} x {line.label.replace(/\s*\(lot de \d+\)/, '')}</li>
        {/each}
      </ul>
    </section>

    <section>
      <h2 class="text-lg font-semibold mb-2">Etapes de montage</h2>
      <ol class="list-decimal pl-5 space-y-1">
        {#each build.steps as step (step.order)}
          <li><span class="text-gray-500">{PHASES[step.phase]} :</span> {step.text}
            {#if step.pieceIds.length}<span class="text-gray-500"> (pieces {[...new Set(step.pieceIds.map(id => marks[id]))].join(', ')})</span>{/if}</li>
        {/each}
      </ol>
    </section>

    <section>
      <h2 class="text-lg font-semibold mb-2">Liste d'achats</h2>
      <table class="w-full border-collapse">
        <thead><tr class="border-b text-left"><th class="py-1">Qte</th><th>Article</th><th>Magasin</th><th class="text-right">Prix unit.</th><th class="text-right">Total</th></tr></thead>
        <tbody>
          {#each purchases as line (line.ref)}
            <tr class="border-b border-gray-100">
              <td class="py-1">{line.qty}</td>
              <td>{line.label}{line.units !== undefined ? ` (${line.units} necessaires)` : ''}{line.verified ? '' : ' (a verifier)'}</td>
              <td>{line.store}</td>
              <td class="text-right">{line.unitPrice !== undefined ? euro(line.unitPrice) : '?'}</td>
              <td class="text-right">{line.unitPrice !== undefined ? euro(line.unitPrice * line.qty) : '?'}</td>
            </tr>
          {/each}
        </tbody>
      </table>
      <p class="mt-1 font-medium">Total estime : {euro(total)}{purchases.some(l => l.unitPrice === undefined) ? ' (hors articles sans prix)' : ''}</p>
      <p class="text-xs text-gray-500">Prix releves sur les sites des magasins (source et date de chaque article dans le catalogue) ; "a verifier" : lecture indirecte, a confirmer en magasin.</p>
    </section>

    {#if rules.length}
      <section>
        <h2 class="text-lg font-semibold mb-2">Regles utilisees</h2>
        <ul class="list-disc pl-5 space-y-1">
          {#each rules as r (r.key)}
            <li>{r.label} : {r.value} <span class="text-xs text-gray-500 break-all">(source : {r.source}, {r.date})</span>{#if !r.verified}<span class="text-amber-700"> ; valeur prudente, a verifier</span>{/if}</li>
          {/each}
        </ul>
      </section>
    {/if}

    {#if exploded}
      <section class="break-inside-avoid">
        <h2 class="text-lg font-semibold mb-2">Vue eclatee</h2>
        <img src={exploded} alt="Vue eclatee du meuble" class="mx-auto max-h-[500px]" />
      </section>
    {/if}
  </article>
</div>

<style>
  .atelier-fiche :global(svg.atelier-cut-sheet) { width: 100%; height: auto; display: block; }
  @media print {
    :global(html), :global(body) { height: auto !important; overflow: visible !important; }
    :global(body > *:not(.atelier-fiche-overlay)) { display: none !important; }
    .atelier-fiche-overlay { position: static; background: none; padding: 0; display: block; overflow: visible; }
    .atelier-fiche { box-shadow: none; width: 100%; max-width: none; padding: 0; }
    .no-print { display: none !important; }
    .break-inside-avoid { break-inside: avoid; }
  }
</style>
