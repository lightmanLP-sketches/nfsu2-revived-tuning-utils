import { WidgetDefinition } from '../WidgetDefinition';
import type { LiveWidget, WidgetRenderContext } from '../Widget';

export class DialWidget implements LiveWidget {
  readonly definition = new WidgetDefinition('dial', 'Dial: revs, gear, speed, nitrous', 196, [
    { id: 'full', label: 'Full dial', height: 196 },
    { id: 'clean', label: 'Clean dial', height: 194 },
    { id: 'mini', label: 'Half dial', height: 108 },
  ]);

  render(context: WidgetRenderContext): void {
    if (context.look === 'mini') this.drawMini(context);
    else this.drawFull(context, context.look === 'clean');
  }

  private drawFull({ surface, telemetry, width }: WidgetRenderContext, clean: boolean): void {
    const car = telemetry.car;
    const g = surface.context;
    const { colors: C } = surface;
    const cx = width / 2;
    const cy = 98;
    const from = Math.PI * 0.75;
    const sweep = Math.PI * 1.5;
    const bands = telemetry.revs(car);
    const zones = telemetry.revZones(car);
    const top = Math.max(bands.limit, zones.yellow, zones.red, 1000);
    const zone = telemetry.revZone(car);
    const band = telemetry.clamp(zones.yellow / top);
    const red = telemetry.clamp(zones.red / top);
    const complementary = telemetry.clamp(Math.min(zones.yellow, telemetry.settings.rpmComplementary) / top);
    const value = telemetry.clamp(telemetry.number(car.rpm) / top);
    const arc = (radius: number, start: number, end: number, color: string, lineWidth: number): void => {
      g.strokeStyle = color;
      g.lineWidth = lineWidth;
      g.beginPath();
      g.arc(cx, cy, radius, from + sweep * start, from + sweep * end);
      g.stroke();
    };
    g.fillStyle = C.face;
    g.beginPath();
    g.arc(cx, cy, 90, 0, 7);
    g.fill();
    arc(90, 0, 1, C.ring, 1.5);
    if (surface.theme === 'map') surface.mapRing(cx, cy, 90);
    arc(78, 0, red, C.track, 10);
    if (complementary > 0) arc(78, 0, complementary, 'rgba(56,189,248,.35)', 10);
    arc(78, band, red, 'rgba(245,158,11,.28)', 10);
    arc(78, red, 1, 'rgba(255,59,48,.55)', 10);
    const active = complementary > 0 && value <= complementary
      ? '#38bdf8'
      : zone === 2 ? '#ff5a3c' : zone === 1 ? surface.amber : C.go;
    arc(78, 0, value, active, 10);
    const thousands = Math.floor(top / 1000);
    for (let index = 0; index <= thousands; index++) {
      const angle = from + (sweep * index * 1000) / top;
      const hot = index * 1000 >= red * top - 1;
      g.strokeStyle = hot ? '#ff5a3c' : C.fg;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(cx + Math.cos(angle) * 66, cy + Math.sin(angle) * 66);
      g.lineTo(cx + Math.cos(angle) * 72, cy + Math.sin(angle) * 72);
      g.stroke();
      surface.text(String(index), cx + Math.cos(angle) * 55, cy + Math.sin(angle) * 55 + 4, 9, hot ? '#ff5a3c' : C.soft, 'center', 800);
    }
    const needle = from + sweep * value;
    g.strokeStyle = C.needle;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(cx + Math.cos(needle) * 34, cy + Math.sin(needle) * 34);
    g.lineTo(cx + Math.cos(needle) * 74, cy + Math.sin(needle) * 74);
    g.stroke();
    surface.text(telemetry.gearText(car), cx, cy + 4, 34, '#fff', 'center', 800);
    surface.text(String(telemetry.speedOf(telemetry.number(car.speed))), cx, cy + 44, 30, '#fff', 'center', 800);
    surface.text(telemetry.unitText(), cx, cy + 58, 9, C.soft, 'center');
    if (clean) return;
    const nosMax = telemetry.nitrousMaximum();
    const rim = (start: number, end: number, amount: number, color: string): void => {
      g.lineWidth = 9;
      g.strokeStyle = C.track;
      g.beginPath();
      g.arc(cx, cy, 102, start, end, end < start);
      g.stroke();
      g.strokeStyle = color;
      g.beginPath();
      g.arc(cx, cy, 102, start, start + (end - start) * telemetry.clamp(amount), end < start);
      g.stroke();
    };
    rim(0.55, -0.55, telemetry.number(car.nitrous) / nosMax, car.nitrousOn ? '#ffffff' : '#2f8dff');
    rim(Math.PI - 0.55, Math.PI + 0.55, telemetry.number(car.boost), '#ffd23f');
    surface.label('NOS', width - 8, 174, 9, car.nitrousOn ? '#fff' : '#2f8dff', 'right', 800);
    surface.label('BOOST', 8, 174, 9, '#ffd23f', 'left', 800);
  }

  private drawMini({ surface, telemetry, width }: WidgetRenderContext): void {
    const car = telemetry.car;
    const g = surface.context;
    const { colors: C } = surface;
    const cx = width / 2;
    const cy = 92;
    const bands = telemetry.revs(car);
    const zones = telemetry.revZones(car);
    const top = Math.max(bands.limit, zones.yellow, zones.red, 1000);
    const zone = telemetry.revZone(car);
    const band = telemetry.clamp(zones.yellow / top);
    const red = telemetry.clamp(zones.red / top);
    const complementary = telemetry.clamp(Math.min(zones.yellow, telemetry.settings.rpmComplementary) / top);
    const value = telemetry.clamp(telemetry.number(car.rpm) / top);
    const arc = (start: number, end: number, color: string, lineWidth: number): void => {
      g.strokeStyle = color;
      g.lineWidth = lineWidth;
      g.beginPath();
      g.arc(cx, cy, 80, Math.PI + Math.PI * start, Math.PI + Math.PI * end);
      g.stroke();
    };
    arc(0, red, C.track, 12);
    if (complementary > 0) arc(0, complementary, 'rgba(56,189,248,.35)', 12);
    arc(band, red, 'rgba(245,158,11,.28)', 12);
    arc(red, 1, 'rgba(255,59,48,.55)', 12);
    const active = complementary > 0 && value <= complementary
      ? '#38bdf8'
      : zone === 2 ? '#ff5a3c' : zone === 1 ? surface.amber : C.go;
    arc(0, value, active, 12);
    surface.text(telemetry.gearText(car), cx, cy - 34, 30, '#fff', 'center', 800);
    surface.text(String(telemetry.speedOf(telemetry.number(car.speed))), cx, cy - 4, 24, '#fff', 'center', 800);
    surface.text(telemetry.unitText(), cx, cy + 9, 8, C.soft, 'center');
  }
}
