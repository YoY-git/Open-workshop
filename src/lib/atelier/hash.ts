import type { AtelierBlock } from './types';

/** cyrb53 : hachage non cryptographique 53 bits, synchrone (bryc, domaine public). */
function cyrb53(text: string, seed = 0): number {
  let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

/** JSON a cles triees, pour un hachage independant de l'ordre des cles. */
function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().filter(k => (value as Record<string, unknown>)[k] !== undefined)
      .map(k => `${JSON.stringify(k)}:${stable((value as Record<string, unknown>)[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

/**
 * Version de la fabrique des modeles 3D (finesse des formes, compactage du GLB). Elle entre dans l'empreinte : la
 * changer fait regenerer une fois les modeles de chaque projet a son ouverture, et remplace les anciens GLB.
 * 1 : modeles d'origine. 2 : pieces planes sans normales, finesse adaptee a la taille (glb.ts, tessellation.ts).
 */
export const MODEL_FORMAT = 2;

/**
 * Empreinte de ce qui determine le modele 3D d'un meuble : gabarit ou modules (le profil d'atelier ne change pas la
 * geometrie), et version de la fabrique des modeles (option `format`, `MODEL_FORMAT` par defaut).
 */
export function atelierHash(block: AtelierBlock, { format = MODEL_FORMAT }: { format?: number } = {}): string {
  const parts: Record<string, unknown> = { template: block.template, modules: block.modules };
  // Le format 1 ne figurait pas dans l'empreinte : ne l'ajouter qu'au-dela garde la forme du calcul d'origine.
  if (format > 1) parts.format = format;
  return cyrb53(stable(parts)).toString(16).padStart(14, '0');
}
