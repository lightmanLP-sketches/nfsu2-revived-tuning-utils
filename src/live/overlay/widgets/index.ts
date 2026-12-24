import type { LiveWidget } from '../Widget';
import { BoostWidget } from './boost';
import { DeltaWidget } from './delta';
import { DialWidget } from './dial';
import { GForceWidget } from './g-forces';
import { HistoryGraphWidget } from './graph';
import { PedalsWidget } from './pedals';
import { RaceWidget } from './race';
import { RpmWidget } from './rpm';
import { SpeedWidget } from './speed';
import { TireSlipWidget } from './tires';

/** Built-in overlay widgets in display order. */
export function createDefaultWidgets(withDelta: boolean): LiveWidget[] {
  const widgets: LiveWidget[] = [
    new DeltaWidget(),
    new DialWidget(),
    new SpeedWidget(),
    new RpmWidget(),
    new PedalsWidget(),
    new BoostWidget(),
    new TireSlipWidget(),
    new GForceWidget(),
    new RaceWidget(),
    new HistoryGraphWidget(),
  ];
  return withDelta ? widgets : widgets.filter((widget) => widget.definition.id !== 'delta');
}
