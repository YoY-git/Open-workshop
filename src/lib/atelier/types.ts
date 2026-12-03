// Domaine des meubles atelier. Toutes les longueurs sont en millimetres entiers.
// Repere d'un meuble : x = largeur (gauche -> droite vu de face), y = hauteur, z = profondeur (dos -> face) ;
// origine en bas, a gauche, a l'arriere.

export const TEMPLATE_IDS = ['bookcase', 'balcony-cabinet', 'wall-shelves', 'kitchen-bar', 'pallet-daybed', 'survey-object'] as const;
export type TemplateId = typeof TEMPLATE_IDS[number];

export const MODULE_KINDS = ['carcass', 'shelf', 'plinth', 'back', 'pallet', 'rail', 'foot', 'door', 'wall-shelf', 'worktop', 'batten-frame', 'tarp', 'survey-box', 'survey-model'] as const;
export type ModuleKind = typeof MODULE_KINDS[number];

/** Identifiants des catalogues (src/lib/atelier/catalog), verifies a l'execution. */
export type MaterialId = string;
export type HardwareId = string;

export type ParamValue = number | string | boolean;
export type Vec3 = [number, number, number];

export interface ModuleSpec {
  id: string;
  kind: ModuleKind;
  at: Vec3;
  params: Record<string, ParamValue>;
}

/** Bloc stocke sur un FurnitureItem du plan (cle `atelier`). */
export interface AtelierBlock {
  version: 1;
  /** Si present, fait foi : les modules sont recalcules a partir du gabarit. */
  template?: { id: TemplateId; params: Record<string, ParamValue> };
  /** Composition libre (par Claude) quand il n'y a pas de gabarit. */
  modules?: ModuleSpec[];
  /** Hachage du bloc + profil ayant produit le modele 3D courant. */
  modelHash?: string;
  name?: string;
}

export interface Box { x: number; y: number; z: number; dx: number; dy: number; dz: number }

export interface Piece {
  id: string;
  name: string;
  moduleId: string;
  material: MaterialId;
  box: Box;
  thicknessAxis: 'x' | 'y' | 'z';
  grain: 'length' | 'free';
  /** Provenance : a decouper (defaut), de reemploi (palette) ou achetee telle quelle (equerre, pied). */
  supply?: 'cut' | 'reclaimed' | 'bought';
  /** Article du catalogue que represente une piece achetee ou de reemploi (une unite par piece qui le porte). */
  ref?: HardwareId;
  /** Couleur propre (objet releve) ; sinon celle de la matiere. */
  color?: string;
  /** Forme d'un objet releve detaille (sinon la piece est sa boite). Elle remplit exactement `box`. */
  form?: PieceForm;
  /** Aspect de surface d'un objet releve (sinon mat). */
  finish?: Finish;
}

/** Aspect d'une piece d'objet releve : mat, satine, brillant, metal, verre clair, verre teinte ou liquide (peu translucide). */
export type Finish = 'matte' | 'satin' | 'gloss' | 'metal' | 'glass' | 'tinted';

/**
 * Forme d'une piece d'objet releve. Les formes "solides" sont decrites dans leur repere propre (taille `size` en mm,
 * centree), tournees de `rot` (degres, ordre XYZ comme Three.js) puis placees au centre de `box` (qui est leur boite
 * englobante tournee). Les formes "maillage" (tube, feuille) sont deja calculees : sommets en mm depuis le coin de `box`.
 */
export type PieceForm =
  | { kind: 'box' | 'rounded' | 'cylinder' | 'sphere' | 'lathe' | 'extrude'; size: Vec3; rot?: Vec3;
      /** rounded : rayon des aretes (mm). */ radius?: number;
      /** cylinder : rayons haut et bas relatifs (le plus grand vaut 1). */ top?: number; bottom?: number;
      /** sphere : part de la hauteur gardee depuis le haut (1 = sphere entiere, 0.5 = dome). */ cap?: number;
      /** lathe : profil [rayon, hauteur] tourne autour de l'axe y (unites libres, remis a la taille). */ profile?: [number, number][];
      /** lathe : cotes verticales (nombre, profondeur relative). */ ribs?: [number, number];
      /** extrude : contour [x, y] (mm) extrude sur z, trous eventuels. */ outline?: [number, number][]; holes?: [number, number][][];
      /** extrude : chanfrein arrondi (mm). */ bevel?: number;
      /** Nombre de facettes autour de l'axe (cylindre, sphere, tour). */ segments?: number }
  | { kind: 'mesh'; positions: number[]; indices: number[]; doubleSided?: boolean };

export interface HardwareLine { ref: HardwareId; qty: number; moduleId: string; purpose: string }

export type AssemblyPhase = 'prepare' | 'structure' | 'close' | 'fit';
export interface AssemblyStep { order: number; phase: AssemblyPhase; text: string; pieceIds: string[] }

export type JoineryMode = 'screws' | 'confirmat' | 'dowels' | 'pocket';
export type ToolId = 'drill' | 'circular-saw' | 'track-saw' | 'jigsaw' | 'dowel-jig' | 'pocket-jig' | 'hinge-bit' | 'hammer-drill';

export interface AtelierProfile {
  cutting: 'store' | 'home';
  tools: ToolId[];
  joinery: JoineryMode;
  /** Trait de scie (mm). */
  kerf: number;
  /** Largeur minimale d'une bande de chute en decoupe magasin (mm). */
  minStripWidth: number;
  /** Magasin prefere (identifiant du catalogue, ex. weldom) : ses formats et references passent en premier. */
  store: string;
}

export const DEFAULT_PROFILE: AtelierProfile = { cutting: 'store', tools: ['drill'], joinery: 'screws', kerf: 4, minStripWidth: 100, store: 'weldom' };

export interface FurnitureBuild {
  size: { width: number; height: number; depth: number };
  pieces: Piece[];
  hardware: HardwareLine[];
  steps: AssemblyStep[];
  warnings: string[];
  /** Meuble fixe au mur : hauteur du point le plus bas au-dessus du sol (mm), reportee sur `elevation` de l'element du plan. */
  mount?: { elevation: number };
  /** Cles des regles chiffrees (catalog/rules.json) utilisees par le calcul, citees par la fiche. */
  rules?: string[];
}

/** Cotes de debit d'une piece : longueur >= largeur, epaisseur selon l'axe d'epaisseur. */
export function pieceCutSize(piece: Piece): { length: number; width: number; thickness: number } {
  const dims = { x: piece.box.dx, y: piece.box.dy, z: piece.box.dz };
  const thickness = dims[piece.thicknessAxis];
  const [a, b] = (['x', 'y', 'z'] as const).filter(axis => axis !== piece.thicknessAxis).map(axis => dims[axis]);
  return { length: Math.max(a, b), width: Math.min(a, b), thickness };
}
