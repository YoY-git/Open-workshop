# Open Workshop

Concevoir son logement en 2D et en 3D, y placer son vrai mobilier, et fabriquer ses meubles, avec un agent IA
(Claude, Codex ou tout client MCP) qui lit et modifie le plan en direct.

**Essayer en ligne : https://yoy-git.github.io/Open-workshop/** (rien a installer ; vos plans restent dans votre
navigateur).

Open Workshop est un fork d'[openPlan3D](https://github.com/laanlabs/openPlan3D) (licence MIT), l'editeur de plans
2D/3D de laanlabs. Toutes les fonctions d'openPlan3D restent la : murs, pieces, portes et fenetres, catalogue de
meubles, vue 3D, exports. Leur description : [docs/openplan3d-README.md](docs/openplan3d-README.md) et le
[guide d'utilisation](docs/user-guide.md).

## Ce qu'ajoute Open Workshop

- **Meubles a fabriquer** : bibliotheque, etageres sur equerres, meuble de cuisine avec bar, lit-abri sur palette...
  Chaque meuble est parametrique (cotes, tablettes, materiaux) ; l'outil calcule le debit des panneaux, la liste
  d'achats estimee et une fiche de fabrication imprimable. Panneau **Atelier** de la barre laterale.
- **"Mes meubles"** : une bibliotheque de votre mobilier reel (canape, tables, plantes, luminaires, instruments,
  electromenager, objets de balcon...), en modeles 3D detailles aux bonnes cotes, a glisser sur le plan en 2D comme
  en 3D. Les petits objets se posent sur les tables et les plans de travail. L'inventaire fourni est un exemple.
- **Releve photo** : a partir de photos d'une piece, un agent remplit le plan (ouvertures, radiateurs, prises,
  objets au mur, couleurs) ; vous validez dans l'outil. Guide : [docs/releve-photo.md](docs/releve-photo.md).
- **Vue 3D "maison de poupee"** : les murs entre la camera et la piece s'effacent ; on deplace et tourne les meubles
  directement en 3D.

## Brancher son agent (mode local)

La version en ligne n'a pas de serveur : pour qu'un agent pilote l'editeur, lancez-le sur votre machine.

Prerequis : [Node.js](https://nodejs.org) 24 et git. Sous Windows, avant de cloner : `git config --global
core.autocrlf false` (ou seulement dans ce depot).

```
git clone https://github.com/YoY-git/Open-workshop.git
cd Open-workshop
npm install
npm run atelier
```

Ouvrez http://localhost:5173 et gardez l'onglet ouvert et visible : c'est lui qui tient votre projet et genere les
modeles 3D. Puis branchez votre agent sur le serveur MCP local `http://localhost:5173/agent-bridge/mcp` :

- **Claude Code** lance dans le dossier du depot : deja configure (`.mcp.json`, serveur `open-workshop`) ; il lit
  aussi [AGENTS.md](AGENTS.md), le mode d'emploi pour les agents.
- **Claude Code ailleurs** : `claude mcp add --transport http open-workshop http://localhost:5173/agent-bridge/mcp`
- **Autre client MCP** (Claude Desktop, Codex, Cursor...) : ajouter un serveur MCP HTTP a cette adresse, et lui
  donner `AGENTS.md` a lire.

Exemples de demandes : "ajoute une bibliotheque de 2 m de large contre le mur ouest", "pose mon canape face a la
fenetre", "fais-moi la liste d'achats des etageres", "remplis le salon a partir des photos de releves/salon".

Le pont n'accepte que les appels de votre machine ; rien ne sort de chez vous. Details :
[docs/agent-bridge.md](docs/agent-bridge.md). Vos plans sont recopies en JSON dans `plans/` (ignore par git).

## Developper

- Tests : `npx vitest run` ; types : `npm run check`.
- Site statique (GitHub Pages) : `npm run build:pages` ; publie automatiquement a chaque mise a jour de `main`
  (`.github/workflows/pages.yml`).
- Fichiers d'openPlan3D modifies : liste dans [ATELIER_HOOKS.md](ATELIER_HOOKS.md), pour suivre les evolutions
  d'openPlan3D.
- Outils Python du releve photo : lances avec [uv](https://docs.astral.sh/uv/).

## Limites connues

- Chaque meuble detaille embarque son modele 3D dans le projet : un salon tres meuble (~75 objets) pese ~16 Mo et la
  sauvegarde automatique fige l'ecran une fraction de seconde apres chaque modification.
- Les fonctions d'openPlan3D qui demandent son serveur (partage avec l'assistant, envoi vers l'iPhone) ne marchent
  pas dans la version en ligne d'Open Workshop.
- Interface en partie en anglais (openPlan3D) et en partie en francais (Open Workshop).

## Licence

MIT, comme openPlan3D : voir [LICENSE](LICENSE). Les modeles 3D du catalogue d'openPlan3D ont leurs propres
licences et attributions : [MODEL_SOURCES.md](MODEL_SOURCES.md).
