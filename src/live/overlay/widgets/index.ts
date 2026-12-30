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
  const widgets: LiveWidget[] = [];
  if (__TARGET__ !== 'widget' && withDelta) widgets.push(new DeltaWidget());
  widgets.push(
    new DialWidget(),
    new SpeedWidget(),
    new RpmWidget(),
    new PedalsWidget(),
    new BoostWidget(),
    new TireSlipWidget(),
    new GForceWidget(),
  );
  if (__TARGET__ !== 'widget') widgets.push(new RaceWidget());
  widgets.push(new HistoryGraphWidget());
  return widgets;
}
