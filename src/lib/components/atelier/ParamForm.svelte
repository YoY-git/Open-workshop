<script lang="ts">
  import type { ParamDef } from '$lib/atelier/templates';
  import type { ParamValue } from '$lib/atelier/types';

  let { defs, values = $bindable() }: { defs: ParamDef[]; values: Record<string, ParamValue> } = $props();

  function setNumber(def: ParamDef, raw: string) {
    const n = Math.round(Number(raw));
    if (!Number.isFinite(n)) return;
    values = { ...values, [def.key]: Math.min(def.max ?? n, Math.max(def.min ?? n, n)) };
  }
</script>

<div class="space-y-2">
  {#each defs as def (def.key)}
    <label class="block">
      <span class="text-xs text-gray-500">{def.label}{def.unit ? ` (${def.unit})` : ''}</span>
      {#if def.type === 'number'}
        <input type="number" class="w-full px-2 py-1 border border-gray-200 rounded text-sm"
          min={def.min} max={def.max} step={def.step ?? 1} value={values[def.key]}
          onchange={(e) => setNumber(def, (e.currentTarget as HTMLInputElement).value)} />
      {:else if def.type === 'list'}
        <input type="text" class="w-full px-2 py-1 border border-gray-200 rounded text-sm" placeholder="ex. 900, 1350, 1950"
          value={values[def.key] ?? ''}
          onchange={(e) => (values = { ...values, [def.key]: (e.currentTarget as HTMLInputElement).value })} />
      {:else if def.type === 'color'}
        <input type="color" class="ml-2 align-middle w-10 h-6 border border-gray-200 rounded" value={values[def.key]}
          onchange={(e) => (values = { ...values, [def.key]: (e.currentTarget as HTMLInputElement).value })} />
      {:else if def.type === 'bool'}
        <input type="checkbox" class="ml-2 align-middle" checked={values[def.key] === true}
          onchange={(e) => (values = { ...values, [def.key]: (e.currentTarget as HTMLInputElement).checked })} />
      {:else}
        <select class="w-full px-2 py-1 border border-gray-200 rounded text-sm" value={values[def.key]}
          onchange={(e) => (values = { ...values, [def.key]: (e.currentTarget as HTMLSelectElement).value })}>
          {#each def.choices ?? [] as choice (choice.value)}
            <option value={choice.value}>{choice.label}</option>
          {/each}
        </select>
      {/if}
    </label>
  {/each}
</div>
