// The "Delta to your best (or chosen) lap" part of the live overlay.
// How far ahead (−) or behind (+) of the lap you race against you are, with a centre-out bar.
// Races only: blank until there is a lap to race against (see paint.ts, READY).
// The game's sector times show here too: at each sector line the split flashes for a few
// seconds, and pips after the label show how this lap's sectors went so far.
import { LivePart } from './part';
import type { DrawingKit } from '../kit';
import type { CarMessage, DeltaSnapshot, PartStyle } from '../types';
import { splitColour, splitGap, splitTime, type SectorSplit } from '../sector-splits';

const SPLIT_WITH_LAP_MS = 2500;
const SPLIT_BEFORE_LAP_MS = 2000;
const LONG_SECTOR_MS = 60000;
const NARROW_WIDTH = 230;

const isTight = (split: SectorSplit, width: number): boolean => width < NARROW_WIDTH || (split.timeMs ?? 0) >= LONG_SECTOR_MS;
const hasGap = (split: SectorSplit): boolean => split.isClean && split.deltaMs !== null;

export class DeltaPart extends LivePart {
  readonly id = 'delta';
  readonly name = 'Delta to your best (or chosen) lap';
  readonly height = 40;
  readonly styles: readonly PartStyle[] = [
    { id: 'full', label: 'Full', height: 40 },
    { id: 'compact', label: 'Compact', height: 24 },
  ];

  protected render(styleId: string, kit: DrawingKit, car: CarMessage, width: number): void {
    if (styleId === 'compact') this.drawCompact(kit, car, width);
    else this.drawFull(kit, car, width);
  }

  /** This lap's sectors as pips along the top edge, from labelEnd on. */
  private drawPips(kit: DrawingKit, width: number, labelEnd: number): void {
    const { g, C, state, sectors } = kit;
    const lap = sectors.lapSoFar();
    const pipWidth = Math.max(6, Math.min(12, (width * 0.3) / lap.length - 3));
    const left = state.bare ? 8 : labelEnd;
    lap.forEach((split, index) => {
      g.fillStyle = split && split.timeMs !== null ? splitColour(split, C) : C.track;
      g.fillRect(left + index * (pipWidth + 3), 3, pipWidth, 3);
    });
  }

  private splitToFlash(kit: DrawingKit, delta: DeltaSnapshot): SectorSplit | null {
    if (!kit.sectors || delta.status === 'roam' || delta.flash) return null;
    return kit.sectors.flash();
  }

  private splitWithLap(kit: DrawingKit, delta: DeltaSnapshot, withinMs: number): SectorSplit | null {
    return kit.sectors && delta.flash && typeof delta.flash.at === 'number' && performance.now() - delta.flash.at < withinMs
      ? kit.sectors.flash(withinMs)
      : null;
  }

  private drawFull(kit: DrawingKit, car: CarMessage, width: number): void {
    const { g, C, text, label, clamp, lapClock, best, arrangeUntil } = kit;
    const delta = best();
    const split = this.splitToFlash(kit, delta);
    if (split) {
      label('SECTOR', 8, 13, 9, C.soft);
      this.drawPips(kit, width, 64);
      const tight = isTight(split, width);
      text(`S${split.number}  ${splitTime(split.timeMs ?? 0)}`, 8, 30, tight ? 13 : 15, '#fff', 'left', 800);
      text(splitGap(split), width - 8, 31, hasGap(split) ? (tight ? 17 : 22) : 12, splitColour(split, C), 'right', 800);
      return;
    }
    const finishSplit = this.splitWithLap(kit, delta, SPLIT_WITH_LAP_MS);
    if (delta.flash?.note) {
      label('DELTA', 8, 13, 9, C.soft);
      text(delta.flash.note, 8, 30, 10, C.stop);
      if (finishSplit) text(`S${finishSplit.number} ${splitTime(finishSplit.timeMs ?? 0)} ${splitGap(finishSplit)}`.trim(), width - 8, 13, 9, splitColour(finishSplit, C), 'right', 800);
      return;
    }
    if (delta.status === 'roam') {
      label('DELTA', 8, 13, 9, C.soft);
      label('free roam', width - 8, 13, 8, C.soft, 'right');
      text('races only: not timed in free roam', 8, 30, 10, C.soft);
      return;
    }
    if (delta.flash) {
      const flash = delta.flash;
      text(`LAP ${lapClock(flash.time ?? 0)}`, 8, 17, 15, '#fff', 'left', 800);
      if (flash.best !== null && flash.best !== undefined) text(`${flash.best <= 0 ? '−' : '+'}${Math.abs(flash.best).toFixed(2)}`, width - 8, 19, 18, flash.best <= 0 ? C.go : C.stop, 'right', 800);
      if (finishSplit) {
        text(`S${finishSplit.number}  ${splitTime(finishSplit.timeMs ?? 0)}`, 8, 34, 10, '#fff', 'left', 800);
        text(splitGap(finishSplit), width - 8, 34, 10, splitColour(finishSplit, C), 'right', 800);
        return;
      }
      const explanation = flash.replaced
        ? 'new best saved (the old one was not a full lap)'
        : flash.saved
          ? (flash.standing ? 'new standing-start best saved' : 'new best saved')
          : flash.tag === 'newest' || flash.tag === 'picked' || flash.tag === 'ideal'
            ? 'against your ' + flash.tag + ' lap'
            : 'best unchanged';
      text(explanation, 8, 33, 9, C.soft);
      return;
    }
    if (delta.status !== 'ok') {
      if (performance.now() > arrangeUntil) return;
      const note = delta.status === 'learning'
        ? (delta.mode === 'newest' ? 'learning this lap, no earlier lap yet' : 'learning this lap, no best yet')
        : delta.status === 'off'
          ? 'off the best lap’s route'
          : (car.speed !== undefined && car.speed > 1 ? 'starts at the next lap line' : 'starts when you move off');
      label('DELTA', 8, 13, 9, C.soft);
      text(note, 8, 30, 10, C.soft);
      return;
    }
    const ahead = (delta.delta ?? 0) <= 0;
    label('DELTA', 8, 13, 9, C.soft);
    this.drawPips(kit, width, 54);
    if (delta.best !== null && delta.best !== undefined) {
      const tag = delta.tag === 'newest' ? 'newest' : delta.tag === 'picked' ? 'picked' : delta.tag === 'ideal' ? 'ideal' : delta.tag === 'standing best' ? 'standing best' : 'best';
      text(`${tag} ${lapClock(delta.best)}`, 8, 27, 9, C.soft);
    }
    text(`${ahead ? '−' : '+'}${Math.abs(delta.delta ?? 0).toFixed(2)}`, width - 8, 27, 26, ahead ? C.go : C.stop, 'right', 800);
    const middle = width / 2;
    const barWidth = clamp(Math.abs(delta.delta ?? 0) / 2) * (middle - 8);
    g.fillStyle = C.track;
    g.fillRect(8, 33, width - 16, 5);
    g.fillStyle = ahead ? C.go : C.stop;
    g.fillRect(ahead ? middle : middle - barWidth, 33, barWidth, 5);
    g.fillStyle = C.fg;
    g.fillRect(middle - 1, 32, 2, 7);
  }

  private drawCompact(kit: DrawingKit, _car: CarMessage, width: number): void {
    const { C, text, label, lapClock, best, state, arrangeUntil } = kit;
    const delta = best();
    const split = this.splitToFlash(kit, delta) || (delta.flash && !delta.flash.note ? this.splitWithLap(kit, delta, SPLIT_BEFORE_LAP_MS) : null);
    if (split) {
      const tight = isTight(split, width);
      text(`S${split.number} ${splitTime(split.timeMs ?? 0)}`, 8, 17, tight ? 11 : 12, '#fff', 'left', 800);
      text(splitGap(split), width - 8, 18, hasGap(split) ? (tight ? 13 : 16) : 10, splitColour(split, C), 'right', 800);
      return;
    }
    if (delta.flash?.note) {
      text(delta.flash.note.slice(0, 34), 8, 16, 9, C.stop);
      return;
    }
    if (delta.status === 'roam') {
      text(state.bare ? 'races only' : 'DELTA  races only', 8, 16, 10, C.soft);
      return;
    }
    if (delta.flash) {
      const flash = delta.flash;
      text(`LAP ${lapClock(flash.time ?? 0)}`, 8, 17, 13, '#fff', 'left', 800);
      if (flash.best !== null && flash.best !== undefined) text(`${flash.best <= 0 ? '−' : '+'}${Math.abs(flash.best).toFixed(2)}`, width - 8, 18, 16, flash.best <= 0 ? C.go : C.stop, 'right', 800);
      return;
    }
    if (delta.status !== 'ok') {
      if (performance.now() <= arrangeUntil) label('DELTA', 8, 16, 10, C.soft);
      return;
    }
    const ahead = (delta.delta ?? 0) <= 0;
    label('DELTA', 8, 16, 9, C.soft);
    text(`${ahead ? '−' : '+'}${Math.abs(delta.delta ?? 0).toFixed(2)}`, width - 8, 19, 18, ahead ? C.go : C.stop, 'right', 800);
  }
}
