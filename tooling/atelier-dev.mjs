// Open Workshop : lance l'editeur en local avec le pont agent (statistiques coupees, miroir des plans dans plans/).
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const plans = fileURLToPath(new URL('../plans', import.meta.url));
const releves = fileURLToPath(new URL('../releves', import.meta.url));
mkdirSync(plans, { recursive: true });
mkdirSync(releves, { recursive: true });

const env = { ...process.env, PUBLIC_ENABLE_ANALYTICS: 'false', OPENPLAN3D_MIRROR_DIR: plans, ATELIER_SURVEY_DIR: releves };
console.log(`
Open Workshop
  Editeur : http://localhost:5173 (gardez l'onglet ouvert et visible : il tient le projet)
  Plans   : ${plans}
  Agent   : serveur MCP http://localhost:5173/agent-bridge/mcp
            Claude Code dans ce dossier : deja configure (.mcp.json, serveur "open-workshop")
            Ailleurs : claude mcp add --transport http open-workshop http://localhost:5173/agent-bridge/mcp
`);
// Une seule chaine de commande : evite l'avertissement DEP0190 (arguments + shell) sous Windows.
const command = ['npx vite dev --port 5173 --strictPort', ...process.argv.slice(2)].join(' ');
const child = spawn(command, { cwd: root, env, stdio: 'inherit', shell: true });
child.on('exit', code => process.exit(code ?? 0));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
