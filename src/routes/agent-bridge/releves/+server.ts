import { json } from '@sveltejs/kit';
import { readFile } from 'node:fs/promises';
import { bridgeGuard } from '$lib/server/agentBridgeGuard';
import { listSurveyPieces, surveyPath } from '$lib/server/surveyFiles';

/**
 * Atelier Appart, releve photo (lecture seule) : `ATELIER_SURVEY_DIR` (dossier `releves/`, pose par npm run atelier:dev).
 * Sans parametre : { pieces } ; `?piece=` : le brouillon ; `?piece=&file=vues/<nom>.jpg` : la photo.
 */
export async function GET(event) {
  const blocked = bridgeGuard(event);
  if (blocked) return blocked;
  const root = process.env.ATELIER_SURVEY_DIR;
  if (!root) return new Response('Not found', { status: 404 });
  const piece = event.url.searchParams.get('piece'), file = event.url.searchParams.get('file') ?? undefined;
  if (piece === null) return json({ pieces: await listSurveyPieces(root) });
  const path = surveyPath(root, piece, file);
  if (!path) return new Response('Chemin refuse', { status: 400 });
  let bytes: Buffer;
  try { bytes = await readFile(path); } catch { return new Response('Introuvable', { status: 404 }); }
  const type = file === undefined ? 'application/json' : /\.png$/i.test(path) ? 'image/png' : 'image/jpeg';
  return new Response(new Uint8Array(bytes), { headers: { 'Content-Type': type, 'Cache-Control': 'no-store' } });
}
