import type { AssemblyStep, AtelierProfile, HardwareLine, MaterialId, ModuleKind, ModuleSpec, ParamValue, Piece, ToolId } from '../types';
import type { Joint } from '../joinery';
import { AtelierError } from '../validate';
import { carcass } from './carcass';
import { shelf } from './shelf';
import { plinth } from './plinth';
import { back } from './back';
import { pallet } from './pallet';
import { rail } from './rail';
import { foot } from './foot';
import { door } from './door';
import { wallShelf } from './wallShelf';
import { worktop } from './worktop';
import { battenFrame } from './battenFrame';
import { tarp } from './tarp';
import { surveyBox } from './surveyBox';
import { surveyModel } from './surveyModel';

export interface BuildContext { profile: AtelierProfile }
export interface ModuleOutput { pieces: Piece[]; joints: Joint[]; hardware: HardwareLine[]; steps: Omit<AssemblyStep, 'order'>[]; /** Outils indispensables a ce module (avertissement s'ils manquent au profil). */ requires?: ToolId[]; warnings?: string[] }
export interface ModuleDef { kind: ModuleKind; build(spec: ModuleSpec, ctx: BuildContext): ModuleOutput }

export const MODULES: Record<ModuleKind, ModuleDef> = { carcass, shelf, plinth, back, pallet, rail, foot, door, 'wall-shelf': wallShelf, worktop, 'batten-frame': battenFrame, tarp, 'survey-box': surveyBox, 'survey-model': surveyModel };

/** Le contreplaque a un fil visible ; les panneaux agglomeres, MDF et fibres n'en ont pas. */
export const grainFor = (material: MaterialId): Piece['grain'] => material.startsWith('plywood') ? 'length' : 'free';

/** Lecture typee des parametres d'un module, avec erreur explicite. */
export function reader(spec: ModuleSpec) {
  const get = (key: string): ParamValue => {
    const v = spec.params[key];
    if (v === undefined) throw new AtelierError(`modules[${spec.id}].params.${key}`, 'est manquant');
    return v;
  };
  return {
    int(key: string, min = 1): number {
      const v = get(key);
      if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < min) throw new AtelierError(`modules[${spec.id}].params.${key}`, `doit etre un entier >= ${min}`);
      return v;
    },
    str: (key: string): string => String(get(key)),
    bool: (key: string): boolean => get(key) === true,
  };
}
