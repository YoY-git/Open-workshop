// Fiche de fabrication en Markdown d'un plan : npm run atelier:fiche -- plans/<id>.json [itemId]
// Charge src/lib/atelier/cli.ts par un serveur Vite en mode middleware (alias $lib sans dependance nouvelle).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const [file, itemId] = process.argv.slice(2);
if (!file) {
  console.error('Usage : npm run atelier:fiche -- plans/<id>.json [itemId]');
  process.exit(2);
}
const text = readFileSync(resolve(process.cwd(), file), 'utf8');
const server = await createServer({ root, server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
let code = 0;
try {
  const { ficheFromJson } = await server.ssrLoadModule('/src/lib/atelier/cli.ts');
  const { markdown, errors } = ficheFromJson(text, itemId);
  process.stdout.write(markdown + '\n');
  if (errors.length) code = 1;
} catch (error) {
  console.error(`Fiche impossible : ${error instanceof Error ? error.message : error}`);
  code = 1;
} finally {
  await server.close();
}
process.exit(code);
