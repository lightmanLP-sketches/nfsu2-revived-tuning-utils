// The "Tire slip" part of the live overlay.
// What each tire is doing (spin, lock, slide, slip or grip), in words, so there is no colour key to look up.
import { LivePart } from './part';
import type { DrawingKit } from '../kit';
import type { CarMessage, PartStyle } from '../types';

export class TireSlipPart extends LivePart {
  readonly id = 'tyres'; // stored name, kept as it was so saved layouts carry over
  readonly name = 'Tire slip';
  readonly height = 86;
  readonly styles: readonly PartStyle[] = [
    { id: 'car', label: 'Car with labels', height: 86 },
    { id: 'bars', label: 'Slip bars', height: 58 },
    { id: 'words', label: 'Warnings only', height: 26 },
  ];

  protected render(styleId: string, kit: DrawingKit, car: CarMessage, width: number): void {
    if (styleId === 'bars') this.drawBars(kit, car, width);
    else if (styleId === 'words') this.drawWords(kit, car, width);
    else this.drawCar(kit, car, width);
  }

  /** A car from above: a tire is grey while it grips; when it lets go it fills with the
   * colour of what it is doing, and the word is written next to it. */
  private drawCar(kit: DrawingKit, car: CarMessage, width: number): void {
    const { g, C, text, label, tireState } = kit;
    const cx = width / 2;
    label('TIRES', 8, 13, 9, C.soft);
    g.strokeStyle = C.ring;
    g.lineWidth = 1.5;
    g.beginPath();
    if (g.roundRect) g.roundRect(cx - 20, 8, 40, 72, 12);
    else g.rect(cx - 20, 8, 40, 72);
    g.stroke();
    g.fillStyle = C.track;
    g.beginPath();
    g.moveTo(cx - 9, 16);
    g.lineTo(cx + 9, 16);
    g.lineTo(cx, 10);
    g.closePath();
    g.fill();
    const wheels: Array<[number, number, number]> = [[0, -1, 0], [1, 1, 0], [2, -1, 1], [3, 1, 1]];
    wheels.forEach(([wheel, side, row]) => {
      const state = tireState(car, wheel);
      const x = cx + side * 28 - 7;
      const y = 13 + row * 40;
      g.fillStyle = state.color || C.track;
      g.beginPath();
      if (g.roundRect) g.roundRect(x, y, 14, 24, 3);
      else g.rect(x, y, 14, 24);
      g.fill();
      g.strokeStyle = state.color || C.ring;
      g.lineWidth = 1;
      g.stroke();
      const textX = side < 0 ? x - 6 : x + 20;
      text(state.word || 'grip', textX, y + 16, 9, state.color || C.soft, side < 0 ? 'right' : 'left', state.word ? 800 : 500);
    });
  }

  private drawBars(kit: DrawingKit, car: CarMessage, width: number): void {
    const { C, text, label, bar, tireState } = kit;
    ['FL', 'FR', 'RL', 'RR'].forEach((name, wheel) => {
      const state = tireState(car, wheel);
      const y = 3 + wheel * 13;
      label(name, 8, y + 9, 8, C.soft);
      bar(34, y, width - 100, 9, state.amount, state.color || C.soft);
      text(state.word || 'grip', width - 8, y + 9, 8, state.color || C.soft, 'right', state.word ? 800 : 500);
    });
  }

  /** Nothing until a tire lets go, then one line: REAR SPIN, FRONT LOCK, FL SLIDE. */
  private drawWords(kit: DrawingKit, car: CarMessage, width: number): void {
    const { g, C, text, label, tireState } = kit;
    const list = [0, 1, 2, 3].map((wheel) => {
      const state = tireState(car, wheel);
      return state.word === 'slip' ? { word: '', color: '', amount: state.amount } : state;
    });
    const axle = (first: number, second: number): typeof list[number] | null =>
      (list[first].word && list[first].word === list[second].word ? list[first] : null);
    const warnings: Array<[string, string]> = [];
    const front = axle(0, 1);
    const rear = axle(2, 3);
    if (front) warnings.push(['FRONT ' + front.word, front.color]);
    else [0, 1].forEach((wheel) => { if (list[wheel].word) warnings.push([['FL', 'FR'][wheel] + ' ' + list[wheel].word, list[wheel].color]); });
    if (rear) warnings.push(['REAR ' + rear.word, rear.color]);
    else [2, 3].forEach((wheel) => { if (list[wheel].word) warnings.push([['RL', 'RR'][wheel - 2] + ' ' + list[wheel].word, list[wheel].color]); });
    label('TIRES', 8, 17, 9, C.soft);
    if (!warnings.length) {
      text('all gripping', width - 8, 17, 10, C.soft, 'right');
      return;
    }
    let x = width - 8;
    warnings.slice(0, 3).reverse().forEach(([word, color]) => {
      text(word, x, 18, 12, color, 'right', 800);
      x -= g.measureText(word).width + 12;
    });
  }
}
