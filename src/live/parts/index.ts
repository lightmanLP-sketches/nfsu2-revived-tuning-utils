// Default live overlay parts in display order. Each part is a typed LivePart class.
import type { LivePart } from './part';
import { DeltaPart } from './delta';
import { DialPart } from './dial';
import { SpeedPart } from './speed';
import { RpmPart } from './rpm';
import { PedalsPart } from './pedals';
import { BoostPart } from './boost';
import { TireSlipPart } from './tires';
import { GForcePart } from './g-forces';
import { RacePart } from './race';
import { GraphPart } from './graph';

export function createDefaultParts(): LivePart[] {
  return [
    new DeltaPart(),
    new DialPart(),
    new SpeedPart(),
    new RpmPart(),
    new PedalsPart(),
    new BoostPart(),
    new TireSlipPart(),
    new GForcePart(),
    new RacePart(),
    new GraphPart(),
  ];
}
