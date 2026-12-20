// @ts-nocheck
// Every part of the live overlay, in the order they show (and are listed in its menu).
// Each part is one file: its id, its name, its height, its looks and how it draws.
// Add-ons add more parts at run time through window.SLPTuningUtils_NFSU2Live.addPart (live/addons.ts).
import { deltaPart } from './delta';
import { dialPart } from './dial';
import { speedPart } from './speed';
import { rpmPart } from './rpm';
import { pedalsPart } from './pedals';
import { boostPart } from './boost';
import { tiresPart } from './tires';
import { gForcesPart } from './g-forces';
import { racePart } from './race';
import { graphPart } from './graph';

export const PARTS = [deltaPart, dialPart, speedPart, rpmPart, pedalsPart, boostPart, tiresPart, gForcesPart, racePart, graphPart];
