// Open Workshop : lance l'editeur en local avec le pont agent (statistiques coupees, miroir des plans dans plans/).
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
// Dossier de vos donnees (miroir des plans, photos de releve) : ATELIER_DATA_DIR, sinon "dataDir" du fichier
// atelier.local.json (ignore par git, chemin relatif au depot), sinon le depot lui-meme (plans/ et releves/ ignores).
const localConfig = resolve(root, 'atelier.local.json');
const dataDir = process.env.ATELIER_DATA_DIR
  ?? (existsSync(localConfig) ? resolve(root, JSON.parse(readFileSync(localConfig, 'utf-8')).dataDir ?? '.') : root);
const plans = resolve(dataDir, 'plans');
const releves = resolve(dataDir, 'releves');
mkdirSync(plans, { recursive: true });
mkdirSync(releves, { recursive: true });

const env = { ...process.env, PUBLIC_ENABLE_ANALYTICS: 'false', OPENPLAN3D_MIRROR_DIR: plans, ATELIER_SURVEY_DIR: releves };
console.log(`
Open Workshop
  Editeur : http://localhost:5173 (gardez l'onglet ouvert et visible : il tient le projet)
  Plans   : ${plans} (copie JSON ; l'original est dans le navigateur)
  Releves : ${releves}
  Agent   : serveur MCP http://localhost:5173/agent-bridge/mcp
            Claude Code dans ce dossier : deja configure (.mcp.json, serveur "open-workshop")
            Ailleurs : claude mcp add --transport http open-workshop http://localhost:5173/agent-bridge/mcp
`);
// Une seule chaine de commande : evite l'avertissement DEP0190 (arguments + shell) sous Windows.
const command = ['npx vite dev --port 5173 --strictPort', ...process.argv.slice(2)].join(' ');
const child = spawn(command, { cwd: root, env, stdio: 'inherit', shell: true });
child.on('exit', code => process.exit(code ?? 0));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
