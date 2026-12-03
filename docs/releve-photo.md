# Releve photo (M1c, plan 4a : les murs)

Les photos de l'appart remplissent le plan : fenetres, portes, radiateurs, prises, interrupteurs, appliques, objets
au mur et couleurs des murs. l'agent lit les photos et ecrit un brouillon ; vous ajustez et validez dans l'outil ; la
geometrie vient de la perspective (homographie du mur) et des cotes au metre. Le sol, le plafond et les meubles ne
sont pas encore releves automatiquement.

Les photos restent sur ce PC et dans la conversation avec Claude : aucun autre service.

## 1. Prise de vue (vous)

- Chaque mur de face, si possible entier (les 4 coins visibles), a distance, sans grand-angle 0.5x.
- Un mur trop long ou cache par un meuble : plusieurs photos qui se recouvrent, chacune avec 4 points connus
  (coins du mur, coins d'une porte ou d'une fenetre mesuree, feuille A4 scotchee, repere au crayon mesure).
- Gros plans facultatifs (prise, radiateur). Les diagonales de la piece servent au plan 4b.
- Photos d'origine (EXIF garde) dans `releves/<piece>/` (dossier ignore par git, il reste sur votre machine) ;
  `<piece>` en minuscules, chiffres et tirets (`salon`, `chambre-1`).

Cotes au metre, au minimum : la hauteur sous plafond et une longueur par mur.

Convention de mesure : toute cote se prend d'une face interieure a l'autre (ce que donne un metre dans la piece).
L'epaisseur d'un mur se mesure dans l'embrasure d'une porte ou d'une fenetre de ce mur ; sans mesure, Claude
propose 10 cm (cloison) ou 20 cm (mur porteur ou de facade), marques "estimee". Les positions le long d'un mur se
calculent sur sa face interieure : une epaisseur fausse decale le trace du plan, pas les elements par rapport a leur
mur.

## 2. Preparation

```
uv run --with pillow python -I tooling/atelier-survey-prep.py releves/<piece>
```

Pour chaque photo a la racine du dossier : `vues/<nom>.jpg` (orientation EXIF appliquee, taille d'origine, lue par
l'outil), `grille/<nom>.jpg` (copie de 1568 px au plus, quadrillee tous les 0,1 avec libelles et tous les 0,05 en
tirets, lue par Claude) et `exif.json` (taille, focale equivalente 35 mm, appareil, date). Les coordonnees du
brouillon sont normalisees 0..1 sur l'image orientee : les memes pour `vues/` et `grille/`.

## 3. Les murs d'abord (Claude)

Chaque photo de face se rattache a un mur du plan (id et longueur). Si la piece n'existe pas encore, Claude la
dessine via le pont (`edit_project`, regles de `docs/skills/openplan3d-plan-authoring/SKILL.md`) a partir des
longueurs interieures et des epaisseurs : axe du mur = face interieure + demi-epaisseur. Piece polygonale a murs
droits acceptee (chaque pan droit est un mur) ; un angle non droit se donne par une diagonale mesuree.

## 4. Le brouillon (Claude)

Claude lit chaque copie `grille/` pour reperer coins et elements, puis les relit a pleine resolution avant d'ecrire :

```
uv run --with pillow python -I tooling/atelier-survey-zoom.py releves/<piece>/vues/<photo>.jpg <zoom.jpg> --points x,y ...
uv run --with pillow python -I tooling/atelier-survey-zoom.py releves/<piece>/vues/<photo>.jpg <zoom.jpg> --region x0 y0 x1 y1
```

`--points` : planche de zooms autour des coins du mur (grille au 0,002, environ 1 px) ; `--region` : zone agrandie
(grille au 0,01) pour les bords des ouvertures et des objets. Les coins se lisent toujours ainsi : la grille seule
donne jusqu'a 25 px d'erreur pres des bords de l'image. L'affinage par les aretes (section 5) rattrape un tel ecart sur
le banc de synthese mais n'est pas encore eprouve sur de vraies photos : le zoom reste la regle. Les zooms vont dans le
dossier temporaire de Claude, pas dans `releves/`.

Puis Claude ecrit `releves/<piece>/brouillon.json` :

- par photo : la vue (`wall` pour un mur de face), le mur (`wallId`) et son sens : `startOnLeft` est vrai quand
  l'extremite A (`start`) du mur est a gauche sur la photo ; la boite le montre sur un mini-plan ;
- 4 points de reference : les coins du mur (`corner` : `BG` bas gauche, `BD`, `HD`, `HG`), sinon des points de
  position connue sur la face interieure (`at` : `u` cm depuis le coin gauche de la photo, `v` cm depuis le sol) ;
- chaque element vu, avec un id stable (meme id sur deux photos = meme objet, confronte entre les photos) :

| type | points | cree dans le plan |
| --- | --- | --- |
| `window` | 2 coins opposes | fenetre (variante : `standard`, `fixed`, `casement`, `sliding`, `bay`) |
| `door` | 2 coins opposes | porte, bas ramene au sol (variante : `single`, `double`, `sliding`, `french`, ...) |
| `outlet`, `switch` | 1 point (centre) | symbole `sym_outlet` / `sym_switch`, hauteur notee dans le detail |
| `wall-light` | 1 point (centre) | applique `wall_sconce` a sa hauteur |
| `radiator`, `object` | 2 coins opposes | meuble atelier `survey-object` dos au mur, a sa hauteur, a sa couleur |
| `wall-color` | 2 coins d'une zone de mur nu | couleur de la face interieure du mur |

- `label`, `confidence` (`haute`, `moyenne`, `basse`) et `remark` pour ce qui merite d'etre verifie ;
- `depth` (cm) pour un radiateur ou un objet si Claude a mieux que la valeur par defaut (10 et 40 cm, "estimee") ;
- `measures` : les cotes a mesurer en priorite, avec la raison ;
- `roomId` (facultatif) : la piece photographiee. Avec lui, la boite refuse un sens de mur qui contredit cette
  piece ; sans lui, elle refuse un sens qui met les elements hors de toute piece alors qu'une piece est de l'autre
  cote (une cloison entre deux pieces reste a confirmer sur le mini-plan).

Les couleurs ne s'ecrivent pas : l'outil les echantillonne sur la photo (zone choisie, ou moitie centrale d'un
radiateur ou d'un objet).

Exemple (photo de synthese de la repetition du 2026-11-26) :

```json
{
  "version": 1,
  "id": "essai",
  "name": "Essai (photo de synthese)",
  "floorId": "fsalon01",
  "photos": [
    {
      "file": "essai.jpg",
      "view": "wall",
      "wallId": "w-n",
      "startOnLeft": true,
      "reference": [
        { "img": { "x": 0.070, "y": 0.901 }, "corner": "BG" },
        { "img": { "x": 0.931, "y": 0.859 }, "corner": "BD" },
        { "img": { "x": 0.865, "y": 0.096 }, "corner": "HD" },
        { "img": { "x": 0.100, "y": 0.150 }, "corner": "HG" }
      ],
      "elements": [
        { "id": "fenetre-1", "type": "window", "points": [{ "x": 0.362, "y": 0.595 }, { "x": 0.575, "y": 0.213 }], "label": "Fenetre", "confidence": "haute" },
        { "id": "porte-1", "type": "door", "points": [{ "x": 0.660, "y": 0.873 }, { "x": 0.782, "y": 0.230 }], "label": "Porte", "confidence": "haute" },
        { "id": "radiateur-1", "type": "radiator", "points": [{ "x": 0.151, "y": 0.849 }, { "x": 0.305, "y": 0.646 }], "label": "Radiateur", "remark": "profondeur non visible de face" },
        { "id": "prise-1", "type": "outlet", "points": [{ "x": 0.188, "y": 0.797 }], "label": "Prise", "confidence": "moyenne" },
        { "id": "inter-1", "type": "switch", "points": [{ "x": 0.624, "y": 0.517 }], "label": "Interrupteur" },
        { "id": "couleur-1", "type": "wall-color", "points": [{ "x": 0.15, "y": 0.50 }, { "x": 0.30, "y": 0.30 }], "label": "Couleur du mur" }
      ]
    }
  ],
  "measures": [
    { "what": "Largeur de la porte (d'un montant a l'autre)", "why": "etalon de la photo" },
    { "what": "Hauteur sous plafond", "why": "hauteur des murs et repere vertical" }
  ]
}
```

Le format est verifie a la lecture (`src/lib/atelier/survey/model.ts`, `parseSurvey`) : chaque erreur nomme la
photo et l'element.

## 5. Validation dans l'outil (vous)

`npm run atelier:dev`, onglet de l'editeur ouvert sur le projet, panneau Atelier, bouton "Releve photo" :

1. choisir la piece (brouillon du dossier `releves/`) ou un releve deja enregistre dans le projet ;
2. par photo : glisser les points, "Affiner le coin" sur chaque coin (annulable). Pour un coin du mur, l'outil ajuste
   des droites sur les aretes autour du point (bord du sol ou du plafond, arete entre les deux murs, bord du sol du
   mur voisin) et prend la jonction ou elles s'arretent, la plus basse pour un coin bas (le sol, pas le haut de la
   plinthe), a 38 px au plus du point (photo ramenee vers 2000 px de large) ; faute de jonction nette il le dit
   ("Aretes du mur introuvables") au lieu de deviner. Pour un point `at`, coin le plus net dans 12 px. Toujours
   verifier a l'oeil (sinon "Annuler l'affinage"),
   confirmer le mur et son sens sur le mini-plan, ajouter ou retirer des elements, saisir les cotes "mesure au
   metre" (gauche, largeur, hauteur, bas) : elles l'emportent sur la photo, et un ecart de plus de 2 cm est signale
   "a remesurer" ;
3. "Valider cette photo", puis "Placer dans le plan" : une seule etape d'annulation pour tout.

Rejouer un releve met a jour au lieu de dupliquer (ids `survey-<releve>-<element>`) et retire du plan ce qui a
quitte le releve. Un element modifie a la main depuis n'est ni ecrase ni supprime ("modifie a la main, garde"), un
element supprime a la main n'est pas recree ("supprime a la main, non recree") ; pour chacun, "Reprendre le releve"
force la valeur du releve.

Le releve (photos reduites comprises) est stocke dans le projet, cle racine `atelierSurveys`. Ne jamais afficher
cette cle depuis le miroir `plans/<id>.json` (photos en base64) : la filtrer avec un script `uv run python -I`.

## 6. Precision

Repetition du 2026-11-26 sur une photo de synthese (mur de 435 x 250 cm vu en perspective) : la lecture a l'oeil de
Claude sur la grille donnait deja tous les elements a 1 cm pres avant affinage ; apres affinage des coins, ecarts
sous 1 cm. Sur de vraies photos, la precision depend des coins cliques et des cotes au metre (cible : +/- 2 cm sur
les elements d'un mur).

Repetition du meme jour sur une piece de synthese complete (5 photos de telephone simulees, coin cache par un
fauteuil, distorsion, ombres) : 11 elements sur 14 a 2 cm pres, ecart max 2,9 cm au bord de l'image ; un coin lu a
24 px puis mal affine faussait tout un mur de 5 cm, d'ou la lecture des coins au zoom. Les couleurs relevees sortent
jusqu'a 14 niveaux plus sombres que la peinture sur un mur a l'ombre. Affinage des coins par intersection des aretes
(2026-11-30), banc des 16 coins visibles, departs a +/- 25 px : 0 faux coin (plus de 4 px) et 0 null sur 384 departs,
erreur moyenne 0,9 px, contre 64 % de faux coins et 20 % de null pour l'ancien affinage ponctuel ; idem sur deux
autres graines et en 4000 x 3000. Rejouer le banc :
`uv run --with numpy --with pillow python -I tooling/atelier-survey-corners.py --out <hors releves> [--seed N] [--scale 2]`
puis `node tooling/atelier-survey-corners.ts <dossier> [--old]`. Rejouer la piece :
`uv run --with numpy --with pillow python -I tooling/atelier-survey-room.py --out releves/salon-synth --truth <hors du dossier>`,
puis `--truth <fichier> --check plans/<id>.json` apres placement.

## Code

`src/lib/atelier/survey/` (homography, image, model, wall, apply), `src/lib/atelier/templates/surveyObject.ts`,
`src/lib/components/atelier/PhotoSurveyDialog.svelte` et `surveyUi.ts`, route `src/routes/agent-bridge/releves/`,
`src/lib/server/surveyFiles.ts`, scripts `tooling/atelier-survey-prep.py`, `tooling/atelier-survey-zoom.py`,
`tooling/atelier-survey-fixture.py` (un mur de synthese), `tooling/atelier-survey-room.py` (piece de synthese et
controle des ecarts) et `tooling/atelier-survey-corners.py` / `.ts` (banc de l'affinage des coins).
Tests : `tests/atelier/survey.test.ts`, `surveyObject.test.ts`, `surveyFiles.test.ts`, `panel.test.ts`.
