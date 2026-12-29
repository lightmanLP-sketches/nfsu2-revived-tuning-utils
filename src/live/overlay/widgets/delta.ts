import { splitColour, splitGap, splitTime, type SectorSplit } from '../../sector-splits';
import type { DeltaSnapshot } from '../../types';
import { WidgetDefinition } from '../WidgetDefinition';
import type { LiveWidget, WidgetRenderContext } from '../Widget';

const SPLIT_WITH_LAP_MS = 2500;
const SPLIT_BEFORE_LAP_MS = 2000;
const LONG_SECTOR_MS = 60000;
const NARROW_WIDTH = 230;
const STRETCH_SPLIT_MS = 3000;
const ROAM_NOTES = {
  off: 'free roam is off in Delta times',
  'no-map': 'free roam: no gates on this map',
  waiting: 'free roam: starts at the next gate',
  sprint: 'canyon: timed from either end',
};

const isTight = (split: SectorSplit, width: number): boolean => width < NARROW_WIDTH || (split.timeMs ?? 0) >= LONG_SECTOR_MS;
const hasGap = (split: SectorSplit): boolean => split.isClean && split.deltaMs !== null;

export class DeltaWidget implements LiveWidget {
  readonly definition = new WidgetDefinition('delta', 'Delta to your best (or chosen) lap', 40, [
    { id: 'full', label: 'Full', height: 40 },
    { id: 'compact', label: 'Compact', height: 24 },
  ]);

  render(context: WidgetRenderContext): void {
    if (context.look === 'compact') this.drawCompact(context);
    else this.drawFull(context);
  }

  /** This lap's sectors as pips along the top edge, from labelEnd on. */
  private drawPips(context: WidgetRenderContext, labelEnd: number): void {
    const { surface, telemetry } = context;
    const g = surface.context;
    const { colors: C } = surface;
    const lap = telemetry.sectors.lapSoFar();
    const pipWidth = Math.max(6, Math.min(12, (context.width * 0.3) / lap.length - 3));
    const left = surface.bare ? 8 : labelEnd;
    lap.forEach((split, index) => {
      g.fillStyle = split && split.timeMs !== null ? splitColour(split, C) : C.track;
      g.fillRect(left + index * (pipWidth + 3), 3, pipWidth, 3);
    });
  }

  private splitToFlash(context: WidgetRenderContext, delta: DeltaSnapshot): SectorSplit | null {
    if (!context.telemetry.sectors || delta.status === 'roam' || delta.flash) return null;
    return context.telemetry.sectors.flash();
  }

  private splitWithLap(context: WidgetRenderContext, delta: DeltaSnapshot, withinMs: number): SectorSplit | null {
    return context.telemetry.sectors && delta.flash && typeof delta.flash.at === 'number'
      && context.telemetry.now - delta.flash.at < withinMs
      ? context.telemetry.sectors.flash(withinMs)
      : null;
  }

  /** Free roam's second line: the stretch just finished for a moment, then what the one under way is raced against. */
  private drawStretch({ surface, telemetry }: WidgetRenderContext, { stretch, best, tag }: DeltaSnapshot): void {
    const { colors: C } = surface;
    const split = stretch?.split;
    if (split && telemetry.now - split.at < STRETCH_SPLIT_MS) {
      const isFirst = split.gap === null;
      const text = isFirst ? `new stretch  ${split.time.toFixed(2)}` : `${split.isBest ? 'best stretch' : 'stretch'}  ${(split.gap ?? 0) <= 0 ? '−' : '+'}${Math.abs(split.gap ?? 0).toFixed(2)}`;
      surface.text(text, 8, 27, 9, split.isBest && !isFirst ? C.go : C.fg, 'left', 800);
      return;
    }
    surface.text(stretch?.isKnown && best ? `free roam · ${tag === 'newest' ? 'newest' : 'best'} ${best.toFixed(2)}` : 'free roam · new street', 8, 27, 9, C.soft);
  }

  private drawFull(context: WidgetRenderContext): void {
    const { surface, telemetry, width } = context;
    const g = surface.context;
    const { colors: C } = surface;
    const delta = telemetry.delta;
    const split = this.splitToFlash(context, delta);
    if (split) {
      surface.label('SECTOR', 8, 13, 9, C.soft);
      this.drawPips(context, 64);
      const tight = isTight(split, width);
      surface.text(`S${split.number}  ${splitTime(split.timeMs ?? 0)}`, 8, 30, tight ? 13 : 15, '#fff', 'left', 800);
      surface.text(splitGap(split), width - 8, 31, hasGap(split) ? (tight ? 17 : 22) : 12, splitColour(split, C), 'right', 800);
      return;
    }
    const finishSplit = this.splitWithLap(context, delta, SPLIT_WITH_LAP_MS);
    if (delta.flash?.note) {
      surface.label('DELTA', 8, 13, 9, C.soft);
      surface.text(delta.flash.note, 8, 30, 10, C.stop);
      if (finishSplit) surface.text(`S${finishSplit.number} ${splitTime(finishSplit.timeMs ?? 0)} ${splitGap(finishSplit)}`.trim(), width - 8, 13, 9, splitColour(finishSplit, C), 'right', 800);
      return;
    }
    if (delta.flash) {
      const flash = delta.flash;
      surface.text(`${flash.isSprint ? 'RUN' : 'LAP'} ${telemetry.lapClock(flash.time ?? 0)}`, 8, 17, 15, '#fff', 'left', 800);
      if (flash.best !== null && flash.best !== undefined) surface.text(`${flash.best <= 0 ? '−' : '+'}${Math.abs(flash.best).toFixed(2)}`, width - 8, 19, 18, flash.best <= 0 ? C.go : C.stop, 'right', 800);
      if (finishSplit) {
        surface.text(`S${finishSplit.number}  ${splitTime(finishSplit.timeMs ?? 0)}`, 8, 34, 10, '#fff', 'left', 800);
        surface.text(splitGap(finishSplit), width - 8, 34, 10, splitColour(finishSplit, C), 'right', 800);
        return;
      }
      const explanation = flash.replaced
        ? 'new best saved (the old one was not a full lap)'
        : flash.saved
          ? (flash.standing ? 'new standing-start best saved' : 'new best saved')
          : flash.tag === 'newest' || flash.tag === 'picked' || flash.tag === 'ideal'
            ? 'against your ' + flash.tag + ' lap'
            : 'best unchanged';
      surface.text(explanation, 8, 33, 9, C.soft);
      return;
    }
    if (delta.status === 'roam') {
      surface.label('DELTA', 8, 13, 9, C.soft);
      surface.text(ROAM_NOTES[delta.stretch?.note ?? 'waiting'], 8, 30, 10, C.soft);
      return;
    }
    if (delta.status !== 'ok') {
      if (telemetry.now > telemetry.arrangeUntil) return;
      const note = delta.stretch
        ? 'new street: learning this stretch'
        : delta.status === 'learning'
        ? (delta.mode === 'newest' ? 'learning this lap, no earlier lap yet' : 'learning this lap, no best yet')
        : delta.status === 'off'
          ? 'off the best lap’s route'
          : (telemetry.number(telemetry.car.speed) > 1 ? 'starts at the next lap line' : 'starts when you move off');
      surface.label('DELTA', 8, 13, 9, C.soft);
      surface.text(note, 8, 30, 10, C.soft);
      return;
    }
    const ahead = (delta.delta ?? 0) <= 0;
    surface.label('DELTA', 8, 13, 9, C.soft);
    if (delta.stretch) this.drawStretch(context, delta);
    else this.drawPips(context, 54);
    if (!delta.stretch && delta.best !== null && delta.best !== undefined) {
      const tag = delta.tag === 'newest' ? 'newest' : delta.tag === 'picked' ? 'picked' : delta.tag === 'ideal' ? 'ideal' : delta.tag === 'standing best' ? 'standing best' : 'best';
      surface.text(`${tag} ${telemetry.lapClock(delta.best)}`, 8, 27, 9, C.soft);
    }
    surface.text(`${ahead ? '−' : '+'}${Math.abs(delta.delta ?? 0).toFixed(2)}`, width - 8, 27, 26, ahead ? C.go : C.stop, 'right', 800);
    const middle = width / 2;
    const barWidth = telemetry.clamp(Math.abs(delta.delta ?? 0) / 2) * (middle - 8);
    g.fillStyle = C.track;
    g.fillRect(8, 33, width - 16, 5);
    g.fillStyle = ahead ? C.go : C.stop;
    g.fillRect(ahead ? middle : middle - barWidth, 33, barWidth, 5);
    g.fillStyle = C.fg;
    g.fillRect(middle - 1, 32, 2, 7);
  }

  private drawCompact(context: WidgetRenderContext): void {
    const { surface, telemetry, width } = context;
    const { colors: C } = surface;
    const delta = telemetry.delta;
    const split = this.splitToFlash(context, delta) || (delta.flash && !delta.flash.note ? this.splitWithLap(context, delta, SPLIT_BEFORE_LAP_MS) : null);
    if (split) {
      const tight = isTight(split, width);
      surface.text(`S${split.number} ${splitTime(split.timeMs ?? 0)}`, 8, 17, tight ? 11 : 12, '#fff', 'left', 800);
      surface.text(splitGap(split), width - 8, 18, hasGap(split) ? (tight ? 13 : 16) : 10, splitColour(split, C), 'right', 800);
      return;
    }
    if (delta.flash?.note) {
      surface.text(delta.flash.note.slice(0, 34), 8, 16, 9, C.stop);
      return;
    }
    if (delta.flash) {
      const flash = delta.flash;
      surface.text(`${flash.isSprint ? 'RUN' : 'LAP'} ${telemetry.lapClock(flash.time ?? 0)}`, 8, 17, 13, '#fff', 'left', 800);
      if (flash.best !== null && flash.best !== undefined) surface.text(`${flash.best <= 0 ? '−' : '+'}${Math.abs(flash.best).toFixed(2)}`, width - 8, 18, 16, flash.best <= 0 ? C.go : C.stop, 'right', 800);
      return;
    }
    if (delta.status === 'roam') {
      surface.text(surface.bare ? 'free roam' : 'DELTA  free roam', 8, 16, 10, C.soft);
      return;
    }
    if (delta.status !== 'ok') {
      if (telemetry.now <= telemetry.arrangeUntil) surface.label('DELTA', 8, 16, 10, C.soft);
      return;
    }
    const ahead = (delta.delta ?? 0) <= 0;
    surface.label('DELTA', 8, 16, 9, C.soft);
    surface.text(`${ahead ? '−' : '+'}${Math.abs(delta.delta ?? 0).toFixed(2)}`, width - 8, 19, 18, ahead ? C.go : C.stop, 'right', 800);
  }
}
