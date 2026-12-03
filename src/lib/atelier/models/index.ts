import type { ModelDef } from './common';
import { chair, rattanArmchair, sofa, stool } from './seating';
import { coffeeTable, consoleTable, drapedTable, plantStand, roundTable } from './tables';
import { bookshelf, spiceRack } from './storage';
import { acousticGuitar, amplifier, electricGuitar, monitorSpeaker, speakerStand } from './music';
import { avocadoTree, dracaena, pottedPlant } from './plants';
import { lavaLamp, pendantGlobe, torchiere } from './lights';
import { botanicalPrint, fishPitcher, framedArt, paintedPortrait, ribbedVase, tilePanel } from './deco';
import { coffeeMaker, kettle, microwave, pedalBin } from './kitchen';
import { digitalPiano, cushion, cardboardBox, laptop, plate, mug, umbrella, ceilingRose, floorMirror, bookRow } from './living';
import { spiderPlant, monstera, hangingPlant, driedBouquet, aloe, flowerPot } from './greenery';
import { fridgeFreezer, cooktop, airFryer, teapot, utensilCrock, fruitBowl, pumpkin, glassJar, cuttingBoard, storageBasket } from './pantry';
import { bistroTable, bistroChair, foldedChair, dryingRack, broom, mop, bucket, crate, storageBin, bulkheadLight } from './balcony';

export type { ModelDef, Colors } from './common';

/**
 * Modeles detailles des objets releves, par valeur du parametre `shape` du gabarit `survey-object`.
 * Les ids des anciennes silhouettes en boites (stool, guitar, speaker-stand, rack, draped-table, lava-lamp) sont gardes.
 */
export const MODELS: Record<string, ModelDef> = {
  sofa,
  'rattan-armchair': rattanArmchair,
  chair,
  stool,
  'coffee-table': coffeeTable,
  'round-table': roundTable,
  'draped-table': drapedTable,
  console: consoleTable,
  'plant-stand': plantStand,
  bookshelf,
  rack: spiceRack,
  guitar: acousticGuitar,
  'electric-guitar': electricGuitar,
  'monitor-speaker': monitorSpeaker,
  amplifier,
  'speaker-stand': speakerStand,
  dracaena,
  'avocado-tree': avocadoTree,
  'potted-plant': pottedPlant,
  torchiere,
  'lava-lamp': lavaLamp,
  'pendant-globe': pendantGlobe,
  'fish-pitcher': fishPitcher,
  'ribbed-vase': ribbedVase,
  'framed-art': framedArt,
  'botanical-print': botanicalPrint,
  'painted-portrait': paintedPortrait,
  'tile-panel': tilePanel,
  microwave,
  kettle,
  'coffee-maker': coffeeMaker,
  'pedal-bin': pedalBin,
  'digital-piano': digitalPiano,
  'cushion': cushion,
  'cardboard-box': cardboardBox,
  'laptop': laptop,
  'plate': plate,
  'mug': mug,
  'umbrella': umbrella,
  'ceiling-rose': ceilingRose,
  'floor-mirror': floorMirror,
  'book-row': bookRow,
  'spider-plant': spiderPlant,
  'monstera': monstera,
  'hanging-plant': hangingPlant,
  'dried-bouquet': driedBouquet,
  'aloe': aloe,
  'flower-pot': flowerPot,
  'fridge-freezer': fridgeFreezer,
  'cooktop': cooktop,
  'air-fryer': airFryer,
  'teapot': teapot,
  'utensil-crock': utensilCrock,
  'fruit-bowl': fruitBowl,
  'pumpkin': pumpkin,
  'glass-jar': glassJar,
  'cutting-board': cuttingBoard,
  'storage-basket': storageBasket,
  'bistro-table': bistroTable,
  'bistro-chair': bistroChair,
  'folded-chair': foldedChair,
  'drying-rack': dryingRack,
  'broom': broom,
  'mop': mop,
  'bucket': bucket,
  'crate': crate,
  'storage-bin': storageBin,
  'bulkhead-light': bulkheadLight,
};
