// Open Workshop : construit le site statique pour GitHub Pages dans build/.
// Chemin de base : 1er argument, sinon ATELIER_PAGES, sinon "/<nom du depot>" en GitHub Actions, sinon la racine.
// L'editeur tourne entierement dans le navigateur ; les routes serveur (pont agent, partages) ne sont pas construites.
import { spawnSync } from 'node:child_process';
import { copyFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const repo = process.env.GITHUB_REPOSITORY?.split('/')[1];
const base = process.argv[2] ?? process.env.ATELIER_PAGES ?? (repo ? `/${repo}` : '');
const env = { ...process.env, ATELIER_PAGES: base, PUBLIC_ENABLE_ANALYTICS: 'false' };
console.log(`Open Workshop : site statique, chemin de base "${base || '/'}"`);
const result = spawnSync('npx vite build', { cwd: root, env, stdio: 'inherit', shell: true });
if (result.status !== 0) process.exit(result.status ?? 1);
// GitHub Pages sert index.html a la racine et 404.html pour les autres chemins : les deux ouvrent l'application.
copyFileSync(new URL('../build/404.html', import.meta.url), new URL('../build/index.html', import.meta.url));
writeFileSync(new URL('../build/.nojekyll', import.meta.url), '');
