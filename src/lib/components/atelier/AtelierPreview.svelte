<script lang="ts">
  import { untrack } from 'svelte';
  import * as THREE from 'three';
  import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
  import { buildFurnitureGroup } from '$lib/atelier/geometry';
  import type { FurnitureBuild } from '$lib/atelier/types';

  let { build, explode = 0 }: { build: FurnitureBuild | null; explode?: number } = $props();
  let host = $state<HTMLDivElement>();
  let failed = $state(false);
  let show = (_build: FurnitureBuild | null, _explode: number) => {};

  $effect(() => {
    if (!host) return;
    const element = host;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true }); }
    catch { failed = true; return; }
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    element.append(renderer.domElement);
    renderer.domElement.setAttribute('aria-label', 'Apercu 3D du meuble');
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#eef0f2');
    scene.add(new THREE.AmbientLight(0xffffff, 1.6));
    const light = new THREE.DirectionalLight(0xffffff, 2.4);
    scene.add(light);
    const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 100);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    let group: THREE.Group | null = null;
    let framed = '';
    const render = () => { light.position.copy(camera.position).add(new THREE.Vector3(0.5, 1, 0)); renderer.render(scene, camera); };
    show = (next, amount) => {
      if (group) {
        scene.remove(group);
        group.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
        new Set(group.children.map(o => (o as THREE.Mesh).material as THREE.Material)).forEach(m => m.dispose());
        group = null;
      }
      if (next) {
        group = buildFurnitureGroup(next, { explode: amount });
        scene.add(group);
        // Recadre seulement quand les cotes changent, pas a chaque mouvement du curseur d'eclate.
        const key = `${next.size.width}x${next.size.height}x${next.size.depth}`;
        if (key !== framed) {
          framed = key;
          const box = new THREE.Box3().setFromObject(buildFurnitureGroup(next));
          const center = box.getCenter(new THREE.Vector3()), radius = box.getSize(new THREE.Vector3()).length();
          controls.target.copy(center);
          camera.position.copy(center).add(new THREE.Vector3(0.9, 0.5, 1.4).normalize().multiplyScalar(radius * 1.6));
          controls.minDistance = radius * 0.3; controls.maxDistance = radius * 6;
          controls.update();
        }
      }
      render();
    };
    const resize = () => {
      const w = Math.max(1, element.clientWidth), h = Math.max(1, element.clientHeight);
      renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); render();
    };
    controls.addEventListener('change', render);
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    resize();
    untrack(() => show(build, explode));
    return () => {
      show(null, 0);
      observer.disconnect(); controls.dispose(); renderer.forceContextLoss(); renderer.dispose(); renderer.domElement.remove();
      show = () => {};
    };
  });

  $effect(() => { show(build, explode); });
</script>

<div bind:this={host} class="h-56 w-full overflow-hidden rounded-lg bg-gray-100"></div>
{#if failed}<p class="text-xs text-amber-700">Apercu 3D indisponible dans ce navigateur.</p>{/if}
