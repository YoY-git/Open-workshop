// Atelier Appart : lecture seule du dossier `releves/` (photos et brouillons de releve), servi par le serveur de dev.
import { existsSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';

const PIECE = /^[a-z0-9][a-z0-9-]{0,39}$/;
const PHOTO = /^vues\/([A-Za-z0-9][A-Za-z0-9._-]{0,99})\.(jpg|jpeg|png)$/i;

/** Chemin du brouillon d'une piece, ou d'une de ses photos `vues/<nom>.jpg|jpeg|png` ; null si refuse. */
export function surveyPath(root: string, piece: string, file?: string): string | null {
  if (!PIECE.test(piece)) return null;
  if (file === undefined) return join(root, piece, 'brouillon.json');
  const m = PHOTO.exec(file);
  if (!m || m[1].includes('..')) return null;
  return join(root, piece, 'vues', `${m[1]}.${m[2]}`);
}

/** Pieces (sous-dossiers) qui ont un brouillon. */
export async function listSurveyPieces(root: string): Promise<string[]> {
  if (!existsSync(root)) return [];
  const entries = await readdir(root, { withFileTypes: true });
  return entries.filter(e => e.isDirectory() && PIECE.test(e.name) && existsSync(join(root, e.name, 'brouillon.json')))
    .map(e => e.name).sort();
}
