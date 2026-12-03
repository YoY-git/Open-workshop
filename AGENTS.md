# Open Workshop : guide pour les agents

Open Workshop sert a concevoir son logement en 2D et en 3D et a fabriquer ses meubles, avec un agent (Claude, Codex,
tout client MCP) qui lit et modifie le plan en direct. C'est un fork d'openPlan3D (MIT) : l'apport Open Workshop vit
dans `src/lib/atelier/`, `src/lib/components/atelier/`, `tests/atelier/`, `tooling/atelier-*` ; chaque fichier
d'openPlan3D modifie est liste dans `ATELIER_HOOKS.md`.

## Lancer

- `npm install`, puis `npm run atelier` : editeur sur http://localhost:5173, pont agent actif, miroir des plans dans
  `plans/` (JSON, ignores par git). Garder l'onglet de l'editeur ouvert et visible : c'est lui qui tient le projet
  (IndexedDB) et genere les modeles 3D ; un onglet masque ne genere rien.
- Tests : `npx vitest run` (suite complete ~30 s). Sous Windows, `git config core.autocrlf false` avant de cloner ou
  de tester (sinon `tests/skill-examples.test.ts` echoue).
- Version en ligne (GitHub Pages) : meme editeur, mais sans pont agent (pas de serveur).

## L'agent et le plan

- Serveur MCP `open-workshop` (`.mcp.json`, http://localhost:5173/agent-bridge/mcp) : outils `status`, `get_project`,
  `list_elements`, `edit_project`, `replace_project`, `list_library`, `delete_projects`. Doc : `docs/agent-bridge.md`.
- Sans onglet ouvert, lire et modifier `plans/<id>.json` directement (valide comme un import).
- Regles d'auteur d'un plan (murs, pieces, portes, catalogue de meubles) :
  `docs/skills/openplan3d-plan-authoring/SKILL.md`.
- Unites du plan : centimetres, x vers la droite, y vers le bas, angles en degres horaires. Rotation d'un meuble :
  0 = face vers le sud (+y), 90 l'ouest, 180 le nord, 270 l'est. Contre un mur, la rotation suit la normale cote
  piece : `atan2(-n.x, n.y)` en degres ; a 270 au lieu de 90, on ne voit que le dos du modele.
- Ne jamais supprimer de projet ni remplacer un plan sans que l'utilisateur l'ait demande. Les plans n'existent que
  dans le navigateur de l'utilisateur : avant un `replace_project`, un `delete_projects` ou une modification de
  grande ampleur, lui demander de telecharger une sauvegarde ("Download library backup" sur l'accueil, ou "telecharger
  tous mes plans" dans le panneau "Mes meubles").

## Meubles atelier

Un meuble a fabriquer (ou un objet a representer) est un meuble du plan qui porte un bloc `atelier` ; l'editeur en
genere le modele 3D. Domaine en millimetres entiers dans `src/lib/atelier/` (repere du meuble : x largeur, y hauteur,
z de l'arriere vers l'avant ; face avant vers +y du plan a rotation 0).

- Bloc : `{ "version": 1, "template": { "id": "bookcase", "params": { ... } }, "name"?: "..." }`. `modelHash` est
  ecrit par l'editeur, ne pas le fournir. Gabarits et parametres (bornes, valeurs par defaut, unites mm) :
  `src/lib/atelier/templates/` :
  - `bookcase` (bibliotheque) : width, height, depth, columns, shelvesPerColumn, shelfHeights ("400,1100,1500",
    dessus de chaque tablette depuis le sol), movableShelves, back, plinth, material, backMaterial.
  - `wall-shelves` (etageres sur equerres) : length, depth, levels, spacing, firstHeight, heights, material,
    wall (concrete|brick|plaster -> cheville). L'editeur reporte la hauteur de pose en `elevation` (cm).
  - `kitchen-bar` (meuble bas de cuisine, plateau qui deborde en bar) : width, depth (650 mm au plus), height, doors,
    overhangSide, overhang.
  - `balcony-cabinet` (palette EUR en plateau sur un caisson a portes) et `pallet-daybed` (lit-abri : palette sur
    ossature en tasseaux, bache, rideau) : voir leurs fichiers de gabarit.
  - `survey-object` (objet represente, pas fabrique : ni debit ni achats) : width, height, depth, elevation (hauteur
    du bas), color (#rrggbb), accent (#rrggbb), shape (`box` par defaut, sinon un modele detaille du registre
    `MODELS` de `src/lib/atelier/models/index.ts` : canape, chaises, tables, plantes, luminaires, instruments,
    electromenager, objets de balcon...). Le modele remplit exactement les cotes.
- Ajouter via le pont : `edit_project` `add` dans `furniture` avec `catalogId: "atelier"`, `position` (cm),
  `rotation`, `scale` 1 et le bloc `atelier`, sans `customModelId`. L'onglet genere le GLB (quelques secondes),
  remplace `catalogId` par `custom-model` et pose les cotes en cm.
- Verifier apres chaque ajout : relire l'element ; succes = `catalogId: "custom-model"` et `atelier.modelHash`
  present. Sinon `npm run atelier:fiche -- plans/<id>.json <itemId>` donne l'erreur (code de sortie 1).
- Modifier : `edit_project` `update` avec `set: { atelier: { ...bloc complet... } }` ; le modele est regenere.
- Profil d'atelier : cle racine `atelierProfile` (`cutting` store|home, `tools`, `joinery`, `kerf`, `minStripWidth`,
  `store`). Catalogue (panneaux, quincaillerie, prix dates) : `src/lib/atelier/catalog/`.
- Panneau "Atelier" de la barre laterale : parametres, apercu 3D et vue eclatee, debit et achats estimes.
- Apercu d'un modele hors navigateur (4 vues PNG) : `ATELIER_PREVIEW="forme:LxHxP:#main:#accent"
  ATELIER_PREVIEW_OUT=<dossier> npx vitest run tests/atelier/modelPreview.test.ts`, puis
  `uv run --with pillow --with numpy python -I tooling/atelier-model-preview.py <dossier>`.
- Nouveau modele detaille : l'ecrire avec le kit `src/lib/atelier/models/kit.ts` (formes rounded, cylinder, sphere,
  lathe, extrude, mesh ; finitions matte, satin, gloss, metal, glass, tinted), l'ajouter a `MODELS`, verifier
  l'apercu. Pas de finition brillante sur une grande surface plane (le reflet la blanchit).

## Bibliotheque "Mes meubles"

Onglet icone canape de la barre laterale ; inventaire d'exemple dans `src/lib/atelier/library/entries.ts` (cotes en
cm, `estime` ou `mesure` ; `surface` = on pose dessus, `posable` = petit objet qui se pose). Chacun peut le remplacer
par son propre mobilier.

- Champs libres sur un meuble du plan : `atelierLib` (entree d'origine), `atelierHidden` (masque en 2D et 3D),
  `atelierSurface` (meuble hors bibliotheque sur lequel on pose).
- Un petit objet lache sur une surface prend la hauteur de son dessus ; hors surface, il redescend au sol.

## Releve photo

Les photos d'une piece remplissent le plan (ouvertures, radiateurs, prises, appliques, objets au mur, couleurs).
Guide complet : `docs/releve-photo.md`. Outils Python lances avec `uv` (https://docs.astral.sh/uv/).

- Photos dans `releves/<piece>/` (ignore par git) ; preparer avec
  `uv run --with pillow python -I tooling/atelier-survey-prep.py releves/<piece>` ; l'agent lit `grille/*.jpg`,
  relit coins et bords au zoom (`tooling/atelier-survey-zoom.py`) et ecrit `releves/<piece>/brouillon.json` ;
  l'utilisateur valide dans la boite "Releve photo" du panneau Atelier.
- Le releve est stocke dans le projet (cle racine `atelierSurveys`, photos en base64) : ne jamais afficher le miroir
  `plans/<id>.json` en entier ; le filtrer avec un script.

## Modifier le code

- Publication et compatibilite des plans deja enregistres : suivre `docs/publier.md` (ne jamais renommer ni
  supprimer un gabarit, un parametre, une forme `MODELS` ou une entree de la bibliotheque ; ne pas changer
  l'empreinte `atelierHash` d'un bloc inchange). Garde-fou : `tests/atelier/compat.test.ts`.
- Tout fichier d'openPlan3D modifie est note dans `ATELIER_HOOKS.md`.
- Importer `$lib/atelier/build` avant `$lib/atelier/templates` (imports circulaires : dans l'autre ordre, les
  modules de construction ne sont pas encore charges).

## Limites connues

- Chaque meuble atelier embarque son modele (GLB) dans le projet : un salon de ~75 objets detailles pese ~8 Mo (16 Mo
  avant le format de modele 2). Le GLB est compacte (`src/lib/atelier/glb.ts` : pieces planes sans normales, une maille
  par materiau) et la finesse des courbes suit leur taille (`src/lib/atelier/tessellation.ts`). Changer l'un ou l'autre :
  incrementer `MODEL_FORMAT` (`src/lib/atelier/hash.ts`), les modeles de chaque projet se regenerent a son ouverture.
  Poids des modeles d'un plan : `ATELIER_PLAN=plans/<id>.json npx vitest run tests/atelier/glbWeight.test.ts`.
- 256 modeles par projet au plus ; un modele refuse ne s'affiche qu'en erreur dans l'onglet Atelier.
