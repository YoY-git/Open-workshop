# Publier une mise a jour sans casser les plans des utilisateurs

Le site https://yoy-git.github.io/Open-workshop/ est reconstruit a chaque mise a jour de la branche `main` de GitHub.
Les plans des utilisateurs ne sont pas sur un serveur : ils vivent dans **leur navigateur** (IndexedDB), et c'est le
code de la nouvelle version qui les rouvre et les reenregistre. Une version cassee les toucherait tous d'un coup.
Cette page est la procedure a suivre (pour une personne comme pour un agent).

## Principes

- `main` = ce qui est en ligne. On travaille sur une branche, on ne pousse `main` qu'une fois la version testee.
- Le workflow `.github/workflows/pages.yml` ne publie que si les types et tous les tests passent, dont
  `tests/atelier/compat.test.ts` (un plan fige de reference doit toujours s'ouvrir et se construire).
- Les donnees des utilisateurs passent avant le confort du code : en cas de doute, ajouter plutot que modifier.

## Regles de compatibilite des plans

Un plan enregistre contient des meubles, des blocs `atelier` (gabarit + parametres) et des modeles 3D embarques.

- Ne jamais renommer ni supprimer un gabarit, un parametre de gabarit, une forme du registre `MODELS`
  (`src/lib/atelier/models/index.ts`) ou une entree de la bibliotheque `src/lib/atelier/library/entries.ts` : des
  plans les utilisent. Ajouter un parametre avec une valeur par defaut qui reproduit l'ancien comportement.
- Un bloc trop ancien ou invalide doit produire une erreur lisible (onglet Atelier), jamais bloquer l'ouverture du plan.
- L'empreinte `atelierHash` d'un bloc ne doit pas changer pour un bloc inchange : sinon tous les modeles 3D de tous
  les utilisateurs sont regeneres a l'ouverture (lent, et le plan grossit le temps du remplacement).
- Si un changement de format est vraiment necessaire : ecrire une migration (le plan ancien est converti a
  l'ouverture), la tester sur le plan fige, et le signaler dans la note de version.
- Seule exception voulue : la fabrique des modeles 3D change (finesse, compactage du GLB). Monter alors `MODEL_FORMAT`
  (`src/lib/atelier/hash.ts`) et `EXPECTED_MODEL_FORMAT` (`tests/atelier/compat.test.ts`) : chaque plan regenere ses
  modeles une fois a l'ouverture. Le plan fige garde ses empreintes de format 1 (`FIXTURE_FORMAT`).
- Le plan fige `tests/atelier/fixtures/projet-atelier-v1.json` ne se regenere jamais pour faire passer un test. Pour
  un nouveau gabarit ou une nouvelle entree : `ATELIER_COMPAT_ADD=1 npx vitest run tests/atelier/compat.test.ts`
  ajoute ce qui manque, sans toucher a l'existant.

## Avant de pousser `main`

1. `npx vitest run` et `npm run check` passent en local.
2. Telecharger la sauvegarde de sa bibliotheque (accueil de l'editeur, "Download library backup").
3. Lancer `npm run atelier`, rouvrir un vrai plan deja enregistre (pas seulement un plan neuf) : il s'ouvre, les
   meubles et leurs modeles 3D sont la, une modification s'enregistre.
4. `npm run build:pages` passe (meme commande que le site).
5. Aucune donnee personnelle dans ce qui part (plans, photos, chemins, adresses, noms) ; les plans et releves restent
   hors du depot (`.gitignore`).
6. Changement visible ou de format : une note de version (GitHub, onglet Releases) qui dit quoi, et s'il faut
   exporter avant.

## Apres l'envoi

- Onglet Actions du depot : "Site et tests" doit etre vert (le site n'est pas publie sinon).
- Ouvrir le site (recharger, le cache peut garder l'ancienne version une dizaine de minutes) et rouvrir un plan.

## En cas de probleme en ligne

- Revenir a la version precedente : `git revert <commit>` puis pousser `main` ; le site est republie en quelques
  minutes. Ne jamais reecrire l'historique de `main` (pas de `push --force`).
- Si des plans ont ete abimes : les utilisateurs les restaurent depuis leur derniere sauvegarde ; d'ou l'importance de
  leur rappeler d'exporter regulierement (voir le README, "Vos donnees").

## Securite

- Le site n'a ni serveur ni statistiques ; il ne doit jamais envoyer les plans ou les cles d'API des utilisateurs a
  un tiers. Pas de nouvelle dependance sans besoin reel ; surveiller les alertes de securite de GitHub (Dependabot).
- Tout ce qui est publie sur `yoy-git.github.io` partage le meme stockage navigateur : n'y publier aucune autre page
  qui pourrait lire les plans ou les cles des utilisateurs d'Open Workshop.
- Jamais de secret (cle, jeton) dans le depot, meme dans un fichier ignore.
