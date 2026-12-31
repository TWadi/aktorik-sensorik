// S09 — Flow: continuity, Bernoulli, Venturi tube, Pitot tube, ultrasonic transit time.

import { h, p, anim, formula, tryIt, note, steps, example, quiz, table } from '../core/dsl.js';
import {
  FLUIDS, pipeArea, volumeFlow, toLitresPerSecond, throatSpeed, venturiDeltaP, venturiSpeed,
  transitTimes, transitSpeed, exaggeratedTimes, travelTable, travelTotal, positionAfter,
} from '../physics/flow.js';

const { rho: RHO, c: SOUND } = FLUIDS.water;

// ------------------------------------------------------------------ animation 1: Venturi tube
const D_PIPE = 0.05; // m, inner diameter of the wide pipe
const V_MAX = 1.5; // m/s, right end of the speed slider and of the plot
const PX_PER_M = 40; // particle speed on the screen: px/s per m/s (the pipe is drawn 2400 px per m, so 60× slow motion)
const GAP = 26; // px between two particles of a lane in the wide pipe
const LANES = [-0.72, -0.36, 0, 0.36, 0.72]; // height in the pipe, as a fraction of the half width
const RISER_SCALES = [500, 1000, 2000, 5000, 10000, 20000, 50000]; // Pa for the full way of 150 px

// left   16..470: header y 28 · riser tubes x 84..106 and x 234..256, open top y 56, level 1 at y 90,
//                 level 2 at y 90..240 · scale text right-aligned at x 216 (y 165 and 240)
//                 Δp arrow x 320, its label x 332..430 · pipe y 260..380 (throat wall y 266..296)
//                 speeds y 404, diameters y 424, flow direction x 330..466 at y 404
// right 500..740: plot x 552..740, y 60..240 (title y 52, axis title y 271) · result box y 300..400
const PIPE = { x0: 20, x1: 470, y: 320, half: 60 };
const RISER = { w: 22, top: 56, level: 90, way: 150, x1: 95, x2: 245 };

const ease = (f) => f * f * (3 - 2 * f);
/** 0 in the wide pipe, 1 in the throat (x in canvas px). */
function narrowing(x) {
  if (x <= 140 || x >= 370) return 0;
  if (x < 200) return ease((x - 140) / 60);
  return x <= 290 ? 1 : 1 - ease((x - 290) / 80);
}
const widthAt = (x, ratio) => 1 - (1 - ratio) * narrowing(x);
const PIPE_XS = Array.from({ length: 91 }, (_, k) => PIPE.x0 + ((PIPE.x1 - PIPE.x0) * k) / 90);

function drawWater(st, paint) {
  st.ctx.globalAlpha = 0.4;
  paint(st.C.faint);
  st.ctx.globalAlpha = 1;
}

function drawPipe(st, ratio, tableOfTimes, phase) {
  const { D, C, t } = st;
  const top = PIPE_XS.map((x) => [x, PIPE.y - PIPE.half * widthAt(x, ratio)]);
  const bottom = PIPE_XS.map((x) => [x, PIPE.y + PIPE.half * widthAt(x, ratio)]);
  drawWater(st, (col) => D.poly([...top, ...[...bottom].reverse()], null, 0, { close: true, fill: col }));
  D.poly(top, C.ink, 2.5);
  D.poly(bottom, C.ink, 2.5);
  const total = travelTotal(tableOfTimes);
  LANES.forEach((lane, k) => {
    for (let tau = (phase + (k * 2 * GAP) / LANES.length) % GAP; tau < total; tau += GAP) {
      const x = PIPE.x0 + positionAfter(tableOfTimes, tau);
      D.circle(x, PIPE.y + lane * PIPE.half * widthAt(x, ratio), 3, { fill: C.w });
    }
  });
  const size = (x, half, name) => {
    D.arrow(x, PIPE.y, x, PIPE.y - half, C.dim, 1.4);
    D.arrow(x, PIPE.y, x, PIPE.y + half, C.dim, 1.4);
    D.text(name, x, PIPE.y, { size: 14, bold: true, align: 'center', base: 'middle', bg: C.panel });
  };
  size(40, PIPE.half, 'D');
  size(215, PIPE.half * ratio, 'd');
  D.text(t({ de: 'Strömung', en: 'flow' }), 400, 404, { size: 13, align: 'right' });
  D.arrow(408, 400, 464, 400, C.w, 2.5);
}

function drawRisers(st, ratio, dp) {
  const { D, C } = st;
  const full = RISER_SCALES.find((s) => s >= dp) || RISER_SCALES[RISER_SCALES.length - 1];
  const level2 = RISER.level + (RISER.way * dp) / full;
  const tube = (x, level) => {
    const wall = PIPE.y - PIPE.half * widthAt(x, ratio);
    const l = x - RISER.w / 2, r = x + RISER.w / 2;
    D.rect(l, RISER.top, RISER.w, wall - RISER.top + 2, { fill: C.panel });
    drawWater(st, (col) => D.rect(l, level, RISER.w, wall - level + 2, { fill: col }));
    D.line(l, RISER.top, l, wall, C.ink, 2);
    D.line(r, RISER.top, r, wall, C.ink, 2);
    D.line(l + 1, level, r - 1, level, C.ink, 3);
  };
  D.line(RISER.x1 + 11, RISER.level, 326, RISER.level, C.dim, 1.2, [5, 4]);
  if (level2 - RISER.level > 1) D.line(RISER.x2 + 11, level2, 326, level2, C.dim, 1.2, [5, 4]);
  tube(RISER.x1, RISER.level);
  tube(RISER.x2, level2);
  D.text('p_1', 114, RISER.level + 17, { size: 15, bold: true });
  D.text('p_2', 264, level2 + 17, { size: 15, bold: true });
  [0.5, 1].forEach((f) => {
    const y = RISER.level + RISER.way * f;
    D.line(222, y, 232, y, C.dim, 1.5);
    D.text(`p_1 − ${st.num((full * f) / 1000)} kPa`, 216, y, { size: 12, col: C.dim, align: 'right', base: 'middle' });
  });
  D.arrow(320, RISER.level, 320, level2, C.ink, 2);
  D.text(`Δp = ${st.num(dp / 1000)} kPa`, 334, (RISER.level + level2) / 2, { size: 14, bold: true, base: 'middle' });
}

function drawVenturiPlot(st, ratio, v1, dp) {
  const { D, C, t } = st;
  const d = D_PIPE * ratio;
  const curve = (v) => venturiDeltaP(RHO, v, D_PIPE, d) / 1000;
  const m = D.map({ x: 552, y: 60, w: 188, h: 180, x0: 0, x1: V_MAX, y0: 0, y1: 1.06 * curve(V_MAX) });
  D.axes(m, { xt: [0, 0.5, 1, 1.5], xf: (v) => st.num(v), yf: (v) => st.num(v), xl: t({ de: 'v_1 in m/s', en: 'v_1 in m/s' }), yl: t({ de: 'Δp in kPa', en: 'Δp in kPa' }) });
  D.curve(m, curve, 0, V_MAX, C.ink, 2.4);
  D.dot(m, v1, dp / 1000, C.w, 6);
}

const venturiAnim = {
  id: 's09-venturi',
  title: { de: 'Das Rohr mit der Engstelle', en: 'The pipe with a throat' },
  hint: {
    de: 'Zeitlupe, 60-mal langsamer. Wasser mit 1000 kg/m³, weites Rohr mit $D$ = 50 mm. Die beiden Röhrchen sind nicht maßstäblich: Ihre Druckskala schaltet um, damit der Unterschied sichtbar bleibt.',
    en: 'Slow motion, 60 times slower. Water with 1000 kg/m³, wide pipe with $D$ = 50 mm. The two small tubes are not to scale: their pressure scale switches so that the difference stays visible.',
  },
  height: 440,
  build(st) {
    const { D, C, t } = st;
    const vS = st.slider({ label: { de: 'Tempo im weiten Rohr $v_1$', en: 'Speed in the wide pipe $v_1$' }, min: 0, max: V_MAX, step: 0.05, value: 0.6, unit: 'm/s' });
    const rS = st.slider({ label: { de: 'Engstelle $d/D$', en: 'Throat $d/D$' }, min: 0.4, max: 0.9, step: 0.05, value: 0.5 });
    let phase = 0;
    let shape = { ratio: null, times: null };

    st.loop((dt) => {
      const v1 = vS.value, ratio = rS.value, d = D_PIPE * ratio;
      if (shape.ratio !== ratio) {
        shape = { ratio, times: travelTable((x) => 1 / widthAt(PIPE.x0 + x, ratio) ** 2, PIPE.x1 - PIPE.x0) };
      }
      phase = (phase + v1 * PX_PER_M * dt) % GAP;
      const v2 = throatSpeed(v1, D_PIPE, d);
      const dp = venturiDeltaP(RHO, v1, D_PIPE, d);
      const back = venturiSpeed(RHO, dp, D_PIPE, d);
      const litres = toLitresPerSecond(volumeFlow(pipeArea(D_PIPE), v1));

      D.clear();
      D.text(t({ de: 'Hohe Säule = hoher Druck', en: 'High column = high pressure' }), 24, 32, { size: 14, bold: true });
      drawPipe(st, ratio, shape.times, phase);
      drawRisers(st, ratio, dp);
      D.text(`v_1 = ${st.fix(v1, 2)} m/s`, 85, 404, { size: 14, bold: true, align: 'center', col: C.w });
      D.text(`v_2 = ${st.fix(v2, 2)} m/s`, 245, 404, { size: 14, bold: true, align: 'center', col: C.w });
      D.text('D = 50 mm', 85, 424, { size: 12, align: 'center', col: C.dim });
      D.text(`d = ${st.num(d * 1000)} mm`, 245, 424, { size: 12, align: 'center', col: C.dim });

      drawVenturiPlot(st, ratio, v1, dp);
      D.rect(500, 300, 240, 100, { fill: C.panel, stroke: C.faint, lw: 1, r: 4 });
      D.text(t({ de: 'Der Sensor misst nur Δp.', en: 'The sensor only measures Δp.' }), 514, 322, { size: 13 });
      D.text(t({ de: 'Daraus rechnet er zurück:', en: 'From this it calculates back:' }), 514, 341, { size: 13 });
      D.text(`v_1 = ${st.fix(back, 2)} m/s`, 514, 366, { size: 16, bold: true, col: C.w });
      D.text(`Q = ${st.fix(litres, 2)} L/s`, 514, 388, { size: 14, bold: true });

      st.readout(`<span class="w">$v_1$ = <b>${st.fix(v1, 2)} m/s</b> &nbsp;·&nbsp; $v_2$ = <b>${st.fix(v2, 2)} m/s</b></span> &nbsp;·&nbsp; $Δp$ = <b>${st.fix(dp, 0)} Pa</b> &nbsp;·&nbsp; $Q$ = <b>${st.fix(litres, 2)} L/s</b> &nbsp;·&nbsp; ${t({ de: 'aus $Δp$ zurückgerechnet', en: 'calculated back from $Δp$' })}: $v_1$ = <b>${st.fix(back, 2)} m/s</b>`);
    });
  },
};

// ------------------------------------------------------------------ animation 2: ultrasonic transit time
const PATH = 0.05; // m, distance between the two ultrasonic heads
const ALPHA = Math.PI / 4; // angle between path and flow
const BASE = 2.5; // s, duration of one crossing on the screen without flow
const EXAGGERATION = 250; // drawing only: the flow acts 250 times as strongly on the pulses
const PAUSE = 1.2; // s between arrival and the next shot
const BAR_US = 40; // µs, full scale of the time bars
const BAR_NS = 80; // ns, full scale of the difference bar

// left   16..440: header y 32 · pipe walls y 130 and y 290 (water between) · head A (150, 290), head B (310, 130)
//                 names: B above at y 98, A below at y 330 · L label (202, 180) · α label (222, 272)
//                 flow speed right-aligned x 440 y 324, arrow y 342 (x 320..420) · status lines y 368 and y 390
// right 480..740: bars T_1 y 80, T_2 y 134, note y 172 · ΔT bar y 222, scale text y 252 · result box y 280..390
const HEAD_A = [150, 290], HEAD_B = [310, 130];
const FLOW_LANES = [150, 180, 210, 240, 270];

function drawUltraPipe(st, v, drift) {
  const { D, C, t } = st;
  D.text(t({ de: 'Schnitt durch das Rohr', en: 'Section through the pipe' }), 24, 32, { size: 14, bold: true });
  drawWater(st, (col) => D.rect(20, 130, 420, 160, { fill: col }));
  D.line(20, 130, 440, 130, C.ink, 2.5);
  D.line(20, 290, 440, 290, C.ink, 2.5);
  FLOW_LANES.forEach((y, k) => D.flow([[24, y], [436, y]], drift + k * 17, { col: C.w, r: 2.6, gap: 42 }));
  D.line(...HEAD_A, ...HEAD_B, C.dim, 1.5, [5, 5]);
  D.arc(...HEAD_A, 48, -Math.PI / 4, 0, C.ink, 1.8);
  D.text('α', 222, 272, { size: 15, bold: true, align: 'center', base: 'middle', bg: C.panel });
  D.text('L', 202, 180, { size: 15, bold: true, align: 'center', base: 'middle', bg: C.panel });
  const head = ([x, y], up, name, ny) => {
    D.rect(x - 17, up ? y - 20 : y, 34, 20, { fill: C.panel, stroke: C.ink, lw: 2, r: 3 });
    D.text(name, x, ny, { size: 13, align: 'center', bold: true });
  };
  head(HEAD_A, false, t({ de: 'Schallkopf A', en: 'sound head A' }), 330);
  head(HEAD_B, true, t({ de: 'Schallkopf B', en: 'sound head B' }), 98);
  D.text(`v = ${st.fix(v, 2)} m/s`, 440, 324, { size: 14, bold: true, align: 'right', col: C.w });
  D.arrow(380 - 25 * v, 342, 380 + 25 * v, 342, C.w, 3);
}

function drawPulse(st, from, to, f, side, name, solid) {
  const { D, C } = st;
  const len = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const ux = (to[0] - from[0]) / len, uy = (to[1] - from[1]) / len;
  const off = 11 * side; // both pulses keep to their right, so they pass each other
  const x = from[0] + (to[0] - from[0]) * f - uy * off, y = from[1] + (to[1] - from[1]) * f + ux * off;
  D.circle(x, y, 10, { fill: solid ? C.ink : C.panel, stroke: C.ink, lw: 2 });
  D.text(name, x, y, { size: 13, bold: true, align: 'center', base: 'middle', col: solid ? C.panel : C.ink });
}

function drawTimeBars(st, T1, T2, back) {
  const { D, C, t } = st;
  const us = (T) => `${st.fix(T * 1e6, 3)} µs`;
  const ns = (T2 - T1) * 1e9;
  D.text(t({ de: 'Echte Messwerte', en: 'Real measured values' }), 480, 32, { size: 14, bold: true });
  D.bar(480, 80, 260, 16, (T1 * 1e6) / BAR_US, C.ink, { label: t({ de: 'T_1 (von A nach B)', en: 'T_1 (from A to B)' }), value: us(T1) });
  D.bar(480, 134, 260, 16, (T2 * 1e6) / BAR_US, C.dim, { label: t({ de: 'T_2 (von B nach A)', en: 'T_2 (from B to A)' }), value: us(T2) });
  D.text(t({ de: 'Mit bloßem Auge: kein Unterschied.', en: 'To the naked eye: no difference.' }), 480, 172, { size: 12, col: C.dim });
  D.bar(480, 222, 260, 16, ns / BAR_NS, C.w, { signed: true, label: 'T_2 − T_1', value: `${st.fix(ns, 1)} ns` });
  D.text(`−${BAR_NS} ns`, 480, 254, { size: 12, col: C.dim });
  D.text('0', 610, 254, { size: 12, col: C.dim, align: 'center' });
  D.text(`+${BAR_NS} ns`, 740, 254, { size: 12, col: C.dim, align: 'right' });
  D.rect(480, 284, 260, 104, { fill: C.panel, stroke: C.faint, lw: 1, r: 4 });
  D.text(t({ de: 'Aus beiden Zeiten berechnet:', en: 'Calculated from both times:' }), 494, 308, { size: 13 });
  D.text(`v = ${st.fix(back, 2)} m/s`, 494, 336, { size: 17, bold: true, col: C.w });
  D.text(t({ de: 'Die Schallgeschwindigkeit', en: 'The speed of sound' }), 494, 358, { size: 12, col: C.dim });
  D.text(t({ de: 'kommt darin nicht vor.', en: 'does not appear in it.' }), 494, 375, { size: 12, col: C.dim });
}

const ultrasonicAnim = {
  id: 's09-ultrasonic',
  title: { de: 'Zwei Schallpulse im Wettlauf', en: 'Two sound pulses in a race' },
  hint: {
    de: 'Extreme Zeitlupe: 34 Millionstel Sekunden dauern hier etwa 2,5 Sekunden. Im Bild wirkt die Strömung 250-mal so stark auf die Pulse. Sonst würdest du nichts sehen. Die Zahlen rechts sind echt: Wasser, $c$ = 1480 m/s, $L$ = 5 cm, $α$ = 45°.',
    en: 'Extreme slow motion: 34 millionths of a second take about 2.5 seconds here. In the picture the flow acts 250 times as strongly on the pulses. Otherwise you would see nothing. The numbers on the right are real: water, $c$ = 1480 m/s, $L$ = 5 cm, $α$ = 45°.',
  },
  height: 410,
  build(st) {
    const { D, C, t } = st;
    let elapsed = 0, drift = 0;
    const send = () => { elapsed = 0; };
    const vS = st.slider({ label: { de: 'Strömung $v$', en: 'Flow $v$' }, min: -2, max: 2, step: 0.1, value: 0.5, unit: 'm/s', on: send });
    st.button({ de: 'Pulse senden', en: 'Send pulses' }, () => { send(); st.play(); }, 'primary');
    const autoS = st.toggle({ label: { de: 'automatisch wiederholen', en: 'repeat automatically' }, value: true });

    st.loop((dt) => {
      const v = vS.value;
      const { T1, T2 } = transitTimes(PATH, SOUND, v, ALPHA);
      const { t1, t2 } = exaggeratedTimes(SOUND, v, ALPHA, EXAGGERATION, BASE);
      elapsed += dt;
      drift += 30 * v * dt;
      if (autoS.value && elapsed > Math.max(t1, t2) + PAUSE) elapsed = 0;
      const f1 = Math.min(1, elapsed / t1), f2 = Math.min(1, elapsed / t2);
      const back = transitSpeed(PATH, ALPHA, T1, T2);

      D.clear();
      drawUltraPipe(st, v, drift);
      drawPulse(st, HEAD_A, HEAD_B, f1, 1, '1', true);
      drawPulse(st, HEAD_B, HEAD_A, f2, 1, '2', false);
      const status = (f) => (f < 1 ? t({ de: 'unterwegs', en: 'on its way' }) : t({ de: 'angekommen', en: 'arrived' }));
      D.text(`${t({ de: 'Puls 1, von A nach B', en: 'Pulse 1, from A to B' })}: ${status(f1)}`, 24, 368, { size: 13, bold: f1 >= 1, col: f1 >= 1 ? C.ink : C.dim });
      D.text(`${t({ de: 'Puls 2, von B nach A', en: 'Pulse 2, from B to A' })}: ${status(f2)}`, 24, 390, { size: 13, bold: f2 >= 1, col: f2 >= 1 ? C.ink : C.dim });
      drawTimeBars(st, T1, T2, back);

      st.readout(`$T_1$ = <b>${st.fix(T1 * 1e6, 3)} µs</b> &nbsp;·&nbsp; $T_2$ = <b>${st.fix(T2 * 1e6, 3)} µs</b> &nbsp;·&nbsp; $T_2 − T_1$ = <b>${st.fix((T2 - T1) * 1e9, 1)} ns</b> &nbsp;·&nbsp; <span class="w">${t({ de: 'berechnet', en: 'calculated' })}: $v$ = <b>${st.fix(back, 2)} m/s</b></span>`);
    });
  },
};

// ------------------------------------------------------------------ the sheet
export default {
  id: 's09',
  blocks: [
    h({ de: 'Wie viel fließt durch das Rohr?', en: 'How much flows through the pipe?' }),
    p({
      de: 'Der <b>Volumenstrom</b> $Q$ sagt, wie viel Volumen pro Sekunde durch ein Rohr kommt. Stell dir vor, du füllst Flaschen und stoppst die Zeit.',
      en: 'The <b>volume flow</b> (Volumenstrom) $Q$ says how much volume passes through a pipe per second. Imagine you fill bottles and stop the time.',
    }),
    formula('$Q = A·v$', {
      de: [['Q', 'Volumenstrom in m³/s. Ein m³/s sind 1000 L/s (Liter pro Sekunde).'], ['A', 'Querschnitt des Rohrs in m²: die Fläche, durch die es fließt. Rundes Rohr mit Durchmesser $D$: $A = π·D^2/4$.'], ['v', 'mittlere Strömungsgeschwindigkeit in m/s.']],
      en: [['Q', 'volume flow in m³/s. One m³/s is 1000 L/s (litres per second).'], ['A', 'cross-section of the pipe in m²: the area the fluid flows through. Round pipe with diameter $D$: $A = π·D^2/4$.'], ['v', 'average flow speed in m/s.']],
    }),
    p({
      de: 'Zahlen: Ein Rohr mit $D = 50$ mm hat $A = π·0,05^2/4 = 0,00196$ m². Bei $v = 0,6$ m/s fließen $0,00196·0,6 = 0,00118$ m³/s, also 1,18 L/s.',
      en: 'Numbers: a pipe with $D = 50$ mm has $A = π·0.05^2/4 = 0.00196$ m². At $v = 0.6$ m/s the flow is $0.00196·0.6 = 0.00118$ m³/s, so 1.18 L/s.',
    }),
    p({
      de: 'Die Fläche $A$ ist bekannt. Wir brauchen also nur $v$. Der Trick: Wir bauen eine <b>Engstelle</b> ein und messen zwei <b>Drücke</b>. $p_1$ gilt im weiten Rohr, $p_2$ in der Engstelle. Druck hat die Einheit Pa (Pascal).',
      en: 'The area $A$ is known. So we only need $v$. The trick: we build in a <b>throat</b> (Engstelle) and measure two <b>pressures</b>. $p_1$ is in the wide pipe, $p_2$ in the throat. The unit of pressure is Pa (pascal).',
    }),
    anim(venturiAnim),
    tryIt({
      de: [
        'Schau auf die Punkte. In der Engstelle rasen sie, und ihre Abstände werden größer.',
        'Vergleiche die Röhrchen. In der Engstelle steht das Wasser tiefer: Dort ist der Druck kleiner.',
        'Verdopple $v_1$ von 0,60 auf 1,20 m/s. $Δp$ steigt von 2,7 auf 10,8 kPa, also auf das Vierfache.',
        'Stell $d/D$ auf 0,9. Fast nichts bleibt übrig: nur 94 Pa bei 0,60 m/s.',
      ],
      en: [
        'Watch the dots. In the throat they race, and the gaps between them grow.',
        'Compare the small tubes. In the throat the water stands lower: the pressure is smaller there.',
        'Double $v_1$ from 0.60 to 1.20 m/s. $Δp$ rises from 2.7 to 10.8 kPa, so to four times the value.',
        'Set $d/D$ to 0.9. Almost nothing is left: only 94 Pa at 0.60 m/s.',
      ],
    }),

    h({ de: 'Baustein 1: Nichts geht verloren', en: 'Building block 1: nothing gets lost' }),
    p({
      de: 'Wasser lässt sich kaum zusammendrücken. Was pro Sekunde vorne hineinfließt, muss auch durch die Engstelle. Das heißt <b>Kontinuität</b>.',
      en: 'Water can hardly be compressed. What flows in at the front per second must also pass the throat. This is called <b>continuity</b> (Kontinuität).',
    }),
    formula('$A_1·v_1 = A_2·v_2$', {
      de: [['A_1, v_1', 'Fläche in m² und Geschwindigkeit in m/s im weiten Rohr.'], ['A_2, v_2', 'Fläche in m² und Geschwindigkeit in m/s in der Engstelle.']],
      en: [['A_1, v_1', 'area in m² and speed in m/s in the wide pipe.'], ['A_2, v_2', 'area in m² and speed in m/s in the throat.']],
    }),
    p({
      de: 'Messen können wir leichter die Durchmesser: $D$ ist der weite, $d$ der enge, beide in m. Damit rechnen wir $v_2$ aus.',
      en: 'The diameters are easier to measure: $D$ is the wide one, $d$ the narrow one, both in m. With them we calculate $v_2$.',
    }),
    steps({
      de: [
        'Flächen einsetzen: $[[π·D^2|4]]·v_1 = [[π·d^2|4]]·v_2$.',
        'Beide Seiten mal 4: $π·D^2·v_1 = π·d^2·v_2$.',
        'Beide Seiten durch $π$: $D^2·v_1 = d^2·v_2$.',
        'Beide Seiten durch $d^2$: $[[D^2|d^2]]·v_1 = v_2$.',
        'Kürzer schreiben: $v_2 = (D/d)^2·v_1$.',
      ],
      en: [
        'Insert the areas: $[[π·D^2|4]]·v_1 = [[π·d^2|4]]·v_2$.',
        'Both sides times 4: $π·D^2·v_1 = π·d^2·v_2$.',
        'Divide both sides by $π$: $D^2·v_1 = d^2·v_2$.',
        'Divide both sides by $d^2$: $[[D^2|d^2]]·v_1 = v_2$.',
        'Write it shorter: $v_2 = (D/d)^2·v_1$.',
      ],
    }),
    formula('$v_2 = (D/d)^2·v_1$', {
      de: [['D/d', 'So viel mal ist das Rohr weiter als die Engstelle, ohne Einheit.'], ['v_2', 'Geschwindigkeit in der Engstelle in m/s. Sie ist immer größer als $v_1$.']],
      en: [['D/d', 'how many times wider the pipe is than the throat, no unit.'], ['v_2', 'speed in the throat in m/s. It is always larger than $v_1$.']],
    }),
    p({
      de: 'Zahlen: 50 mm und 25 mm geben $D/d = 2$. Dann ist $v_2 = 2^2·0,6 = 2,4$ m/s. Halber Durchmesser heißt vierfaches Tempo.',
      en: 'Numbers: 50 mm and 25 mm give $D/d = 2$. Then $v_2 = 2^2·0.6 = 2.4$ m/s. Half the diameter means four times the speed.',
    }),

    h({ de: 'Baustein 2: Schneller heißt weniger Druck', en: 'Building block 2: faster means less pressure' }),
    p({
      de: 'Um das Wasser schneller zu machen, muss etwas schieben. Das macht der Druck. Er gibt Energie ab und sinkt dabei. Das sagt die Gleichung von <b>Bernoulli</b>.',
      en: 'To make the water faster, something has to push. The pressure does that. It gives away energy and falls. This is what <b>Bernoulli’s</b> equation says.',
    }),
    formula('$[[1|2]]·ρ·v_1^2 + p_1 = [[1|2]]·ρ·v_2^2 + p_2$', {
      de: [['ρ', '„rho“, die Dichte in kg/m³: Masse pro Volumen. Wasser hat 1000, Luft etwa 1,2.'], ['½·ρ·v²', 'Bewegungsenergie pro Volumen. Ihre Einheit ist Pa, wie beim Druck.'], ['p_1, p_2', 'Druck im weiten Rohr und in der Engstelle, in Pa.']],
      en: [['ρ', '“rho”, the density in kg/m³: mass per volume. Water has 1000, air about 1.2.'], ['½·ρ·v²', 'motion energy per volume. Its unit is Pa, just like pressure.'], ['p_1, p_2', 'pressure in the wide pipe and in the throat, in Pa.']],
    }),
    p({
      de: 'Zahlen: Bei 0,6 m/s ist der Bewegungsteil $0,5·1000·0,6^2 = 180$ Pa. Bei 2,4 m/s sind es 2880 Pa. Der Druck muss also um $2880 − 180 = 2700$ Pa sinken.',
      en: 'Numbers: at 0.6 m/s the motion part is $0.5·1000·0.6^2 = 180$ Pa. At 2.4 m/s it is 2880 Pa. So the pressure must fall by $2880 − 180 = 2700$ Pa.',
    }),
    p({
      de: 'In Worten: Links und rechts steht die gleiche Summe. Wächst der eine Teil, schrumpft der andere. Das gilt für gleichmäßige Strömung ohne Reibung in einem waagerechten Rohr.',
      en: 'In words: the sum on the left and on the right is the same. When one part grows, the other shrinks. This holds for steady flow without friction in a horizontal pipe.',
    }),

    h({ de: 'Zusammen: das Venturirohr', en: 'Together: the Venturi tube' }),
    p({
      de: 'Jetzt rechnen wir aus dem Druckunterschied die Geschwindigkeit aus. Das nennt man <b>Wirkdruckverfahren</b>. Der Unterschied heißt $Δp = p_1 − p_2$, in Pa.',
      en: 'Now we calculate the speed from the pressure difference. This is called the <b>differential pressure method</b> (Wirkdruckverfahren). The difference is $Δp = p_1 − p_2$, in Pa.',
    }),
    p({
      de: '<b>Teil 1:</b> Wir stellen Bernoulli nach $Δp$ um.',
      en: '<b>Part 1:</b> We rearrange Bernoulli for $Δp$.',
    }),
    steps({
      de: [
        'Start: $[[1|2]]·ρ·v_1^2 + p_1 = [[1|2]]·ρ·v_2^2 + p_2$.',
        '$p_2$ auf beiden Seiten abziehen: $[[1|2]]·ρ·v_1^2 + p_1 − p_2 = [[1|2]]·ρ·v_2^2$.',
        '$[[1|2]]·ρ·v_1^2$ auf beiden Seiten abziehen: $p_1 − p_2 = [[1|2]]·ρ·v_2^2 − [[1|2]]·ρ·v_1^2$.',
        'Links steht $Δp$: $Δp = [[1|2]]·ρ·v_2^2 − [[1|2]]·ρ·v_1^2$.',
        '$[[1|2]]·ρ$ ausklammern: $Δp = [[1|2]]·ρ·(v_2^2 − v_1^2)$.',
      ],
      en: [
        'Start: $[[1|2]]·ρ·v_1^2 + p_1 = [[1|2]]·ρ·v_2^2 + p_2$.',
        'Subtract $p_2$ on both sides: $[[1|2]]·ρ·v_1^2 + p_1 − p_2 = [[1|2]]·ρ·v_2^2$.',
        'Subtract $[[1|2]]·ρ·v_1^2$ on both sides: $p_1 − p_2 = [[1|2]]·ρ·v_2^2 − [[1|2]]·ρ·v_1^2$.',
        'The left side is $Δp$: $Δp = [[1|2]]·ρ·v_2^2 − [[1|2]]·ρ·v_1^2$.',
        'Factor out $[[1|2]]·ρ$: $Δp = [[1|2]]·ρ·(v_2^2 − v_1^2)$.',
      ],
    }),
    p({
      de: '<b>Teil 2:</b> $v_2$ kennen wir aus der Kontinuität. Wir setzen es ein und lösen nach $v_1$ auf.',
      en: '<b>Part 2:</b> We know $v_2$ from continuity. We insert it and solve for $v_1$.',
    }),
    steps({
      de: [
        '$v_2 = (D/d)^2·v_1$ quadrieren: $v_2^2 = (D/d)^4·v_1^2$.',
        'Einsetzen: $Δp = [[1|2]]·ρ·((D/d)^4·v_1^2 − v_1^2)$.',
        '$v_1^2$ ausklammern: $Δp = [[1|2]]·ρ·v_1^2·((D/d)^4 − 1)$.',
        'Mal 2: $2·Δp = ρ·v_1^2·((D/d)^4 − 1)$.',
        'Durch $ρ$ und durch die Klammer teilen: $[[2·Δp|ρ·((D/d)^4 − 1)]] = v_1^2$.',
        'Wurzel ziehen. Fertig.',
      ],
      en: [
        'Square $v_2 = (D/d)^2·v_1$: $v_2^2 = (D/d)^4·v_1^2$.',
        'Insert: $Δp = [[1|2]]·ρ·((D/d)^4·v_1^2 − v_1^2)$.',
        'Factor out $v_1^2$: $Δp = [[1|2]]·ρ·v_1^2·((D/d)^4 − 1)$.',
        'Times 2: $2·Δp = ρ·v_1^2·((D/d)^4 − 1)$.',
        'Divide by $ρ$ and by the bracket: $[[2·Δp|ρ·((D/d)^4 − 1)]] = v_1^2$.',
        'Take the square root. Done.',
      ],
    }),
    formula('$v_1 = √(2·Δp/(ρ·((D/d)^4 − 1)))$', {
      de: [['v_1', 'gesuchte Geschwindigkeit im weiten Rohr in m/s.'], ['Δp', 'gemessener Druckunterschied $p_1 − p_2$ in Pa.'], ['ρ', 'Dichte in kg/m³. Du musst wissen, was im Rohr fließt.'], ['(D/d)⁴ − 1', 'eine feste Zahl des Rohrs, ohne Einheit.']],
      en: [['v_1', 'the wanted speed in the wide pipe in m/s.'], ['Δp', 'measured pressure difference $p_1 − p_2$ in Pa.'], ['ρ', 'density in kg/m³. You must know what flows in the pipe.'], ['(D/d)⁴ − 1', 'a fixed number of the pipe, no unit.']],
    }),
    example({
      title: { de: 'Vom Druckunterschied zum Volumenstrom', en: 'From pressure difference to volume flow' },
      given: {
        de: ['Wasser, $ρ = 1000$ kg/m³', '$D = 50$ mm, $d = 25$ mm', 'gemessen: $Δp = 3000$ Pa'],
        en: ['water, $ρ = 1000$ kg/m³', '$D = 50$ mm, $d = 25$ mm', 'measured: $Δp = 3000$ Pa'],
      },
      steps: {
        de: [
          'Verhältnis: $D/d = 50/25 = 2$.',
          'Hoch vier: $2^4 = 16$. Minus 1 gibt 15.',
          'Unten: $ρ·15 = 1000·15 = 15000$.',
          'Oben: $2·Δp = 2·3000 = 6000$.',
          'Teilen: $v_1^2 = 6000/15000 = 0,4$.',
          'Wurzel: $v_1 = √0,4 = 0,632$ m/s.',
          'Engstelle: $v_2 = 4·0,632 = 2,53$ m/s.',
          'Volumenstrom: $Q = 0,00196·0,632 = 0,00124$ m³/s.',
        ],
        en: [
          'Ratio: $D/d = 50/25 = 2$.',
          'To the power of four: $2^4 = 16$. Minus 1 gives 15.',
          'Bottom: $ρ·15 = 1000·15 = 15000$.',
          'Top: $2·Δp = 2·3000 = 6000$.',
          'Divide: $v_1^2 = 6000/15000 = 0.4$.',
          'Square root: $v_1 = √0.4 = 0.632$ m/s.',
          'Throat: $v_2 = 4·0.632 = 2.53$ m/s.',
          'Volume flow: $Q = 0.00196·0.632 = 0.00124$ m³/s.',
        ],
      },
      result: { de: 'Durch das Rohr fließen 1,24 Liter pro Sekunde. Gemessen haben wir nur einen Druckunterschied.', en: '1.24 litres per second flow through the pipe. All we measured was a pressure difference.' },
    }),
    p({
      de: 'Merke dir das <b>Quadrat</b>: $Δp$ wächst mit $v_1^2$. Halbes Tempo gibt nur ein Viertel des Drucks. Ein Zehntel des Tempos gibt nur ein Hundertstel. Darum misst das Venturirohr langsame Strömung schlecht.',
      en: 'Remember the <b>square</b>: $Δp$ grows with $v_1^2$. Half the speed gives only a quarter of the pressure. A tenth of the speed gives only a hundredth. That is why the Venturi tube is poor at measuring slow flow.',
    }),

    h({ de: 'Staurohr: die Strömung anhalten', en: 'Pitot tube: stopping the flow' }),
    p({
      de: 'Halte ein offenes Röhrchen genau gegen den Wind. An der Öffnung staut sich die Luft und steht still. Dort ist der Druck höher. So messen Flugzeuge ihr Tempo gegenüber der Luft.',
      en: 'Hold a small open tube straight against the wind. At the opening the air piles up and stands still. The pressure is higher there. This is how aircraft measure their speed relative to the air.',
    }),
    p({
      de: 'Das <b>Staurohr</b> hat zwei Öffnungen. Die vordere misst den <b>Gesamtdruck</b> $p_t$. Die seitliche misst den <b>statischen Druck</b> $p_s$, also den normalen Druck der vorbeiströmenden Luft. Beide in Pa.',
      en: 'The <b>Pitot tube</b> (Staurohr) has two openings. The front one measures the <b>total pressure</b> $p_t$. The one at the side measures the <b>static pressure</b> $p_s$, the normal pressure of the air passing by. Both are in Pa.',
    }),
    steps({
      de: [
        'Bernoulli: links die freie Strömung, rechts die Öffnung mit $v = 0$. Also $[[1|2]]·ρ·v^2 + p_s = p_t$.',
        '$p_s$ abziehen: $[[1|2]]·ρ·v^2 = p_t − p_s$.',
        'Mal 2: $ρ·v^2 = 2·(p_t − p_s)$.',
        'Durch $ρ$ teilen: $v^2 = [[2·(p_t − p_s)|ρ]]$.',
        'Wurzel ziehen. Fertig.',
      ],
      en: [
        'Bernoulli: the free flow on the left, the opening with $v = 0$ on the right. So $[[1|2]]·ρ·v^2 + p_s = p_t$.',
        'Subtract $p_s$: $[[1|2]]·ρ·v^2 = p_t − p_s$.',
        'Times 2: $ρ·v^2 = 2·(p_t − p_s)$.',
        'Divide by $ρ$: $v^2 = [[2·(p_t − p_s)|ρ]]$.',
        'Take the square root. Done.',
      ],
    }),
    formula('$v = √(2·(p_t − p_s)/ρ)$', {
      de: [['v', 'Geschwindigkeit der freien Strömung in m/s.'], ['p_t − p_s', 'der Staudruck in Pa: So viel bringt das Anhalten.'], ['ρ', 'Dichte in kg/m³.']],
      en: [['v', 'speed of the free flow in m/s.'], ['p_t − p_s', 'the dynamic pressure (Staudruck) in Pa: this much is gained by stopping the flow.'], ['ρ', 'density in kg/m³.']],
    }),
    p({
      de: 'Zahlen: Luft mit 1,2 kg/m³ und $p_t − p_s = 600$ Pa. Dann ist $v^2 = 1200/1,2 = 1000$ und $v = 31,6$ m/s. Das sind rund 114 km/h.',
      en: 'Numbers: air with 1.2 kg/m³ and $p_t − p_s = 600$ Pa. Then $v^2 = 1200/1.2 = 1000$ and $v = 31.6$ m/s. That is about 114 km/h.',
    }),
    p({
      de: 'Der Unterschied zum Venturirohr: Das Staurohr misst nur an <b>einem Punkt</b>. Eine Engstelle braucht es nicht.',
      en: 'The difference from the Venturi tube: the Pitot tube only measures at <b>one point</b>. It needs no throat.',
    }),

    h({ de: 'Ultraschall: der Wettlauf im Rohr', en: 'Ultrasound: the race in the pipe' }),
    p({
      de: 'Schwimmst du mit dem Fluss, bist du schneller drüben als gegen ihn. Schall geht es genauso. Zwei Schallköpfe schicken je einen Puls schräg durch das Rohr. Gemessen werden die <b>Laufzeiten</b>.',
      en: 'If you swim with the river, you get across faster than against it. Sound behaves the same way. Two sound heads each send a pulse diagonally through the pipe. We measure the <b>transit times</b> (Laufzeiten).',
    }),
    anim(ultrasonicAnim),
    tryIt({
      de: [
        'Lass die Pulse laufen. Puls 1 schwimmt mit der Strömung und kommt zuerst an.',
        'Vergleiche die Balken für $T_1$ und $T_2$. Der echte Unterschied sind nur 16,1 ns.',
        'Stell $v$ auf 0. Beide Pulse kommen gleichzeitig an.',
        'Stell $v$ auf −2 m/s. Jetzt gewinnt Puls 2, und der Unterschied wird negativ. Der Sensor erkennt also die Richtung.',
      ],
      en: [
        'Let the pulses run. Pulse 1 swims with the flow and arrives first.',
        'Compare the bars for $T_1$ and $T_2$. The real difference is only 16.1 ns.',
        'Set $v$ to 0. Both pulses arrive at the same time.',
        'Set $v$ to −2 m/s. Now pulse 2 wins, and the difference becomes negative. So the sensor detects the direction.',
      ],
    }),
    p({
      de: 'Der Schall läuft schräg. Darum hilft ihm nur ein Teil der Strömung: $v·cos α$. Tempo ist Weg durch Zeit. Das schreiben wir für beide Pulse auf.',
      en: 'The sound travels diagonally. So only part of the flow helps it: $v·cos α$. Speed is distance divided by time. We write this down for both pulses.',
    }),
    formula('$c + v·cos α = [[L|T_1]]$ &emsp;&emsp; $c − v·cos α = [[L|T_2]]$', {
      de: [['c', 'Schallgeschwindigkeit in m/s. In Wasser sind es etwa 1480.'], ['v', 'gesuchte Strömungsgeschwindigkeit in m/s.'], ['α', '„alpha“, Winkel zwischen Schallweg und Strömung, in Grad.'], ['L', 'Abstand der beiden Schallköpfe in m.'], ['T_1, T_2', 'Laufzeit mit der Strömung und gegen sie, in s.']],
      en: [['c', 'speed of sound in m/s. In water it is about 1480.'], ['v', 'the wanted flow speed in m/s.'], ['α', '“alpha”, angle between sound path and flow, in degrees.'], ['L', 'distance between the two sound heads in m.'], ['T_1, T_2', 'transit time with the flow and against it, in s.']],
    }),
    p({
      de: 'Zahlen: Bei 45° ist $cos α = 0,707$. Von 0,5 m/s wirken also $0,5·0,707 = 0,354$ m/s. Der Schall läuft mit 1480,354 oder mit 1479,646 m/s.',
      en: 'Numbers: at 45°, $cos α = 0.707$. So $0.5·0.707 = 0.354$ m/s of the 0.5 m/s act. The sound travels at 1480.354 or at 1479.646 m/s.',
    }),
    p({
      de: 'Leider ändert sich $c$ mit der Temperatur. Zum Glück können wir $c$ loswerden: Wir ziehen die zweite Zeile von der ersten ab.',
      en: 'Unfortunately $c$ changes with temperature. Luckily we can get rid of $c$: we subtract the second line from the first.',
    }),
    steps({
      de: [
        'Linke Seiten und rechte Seiten abziehen: $(c + v·cos α) − (c − v·cos α) = [[L|T_1]] − [[L|T_2]]$.',
        'Klammern auflösen, minus minus wird plus: $c + v·cos α − c + v·cos α = [[L|T_1]] − [[L|T_2]]$.',
        '$c − c$ ist null: $v·cos α + v·cos α = [[L|T_1]] − [[L|T_2]]$.',
        'Zusammenfassen: $2·v·cos α = [[L|T_1]] − [[L|T_2]]$.',
        '$L$ ausklammern: $2·v·cos α = L·([[1|T_1]] − [[1|T_2]])$.',
        'Durch $2·cos α$ teilen: $v = [[L|2·cos α]]·([[1|T_1]] − [[1|T_2]])$.',
      ],
      en: [
        'Subtract left sides and right sides: $(c + v·cos α) − (c − v·cos α) = [[L|T_1]] − [[L|T_2]]$.',
        'Open the brackets, minus minus becomes plus: $c + v·cos α − c + v·cos α = [[L|T_1]] − [[L|T_2]]$.',
        '$c − c$ is zero: $v·cos α + v·cos α = [[L|T_1]] − [[L|T_2]]$.',
        'Combine: $2·v·cos α = [[L|T_1]] − [[L|T_2]]$.',
        'Factor out $L$: $2·v·cos α = L·([[1|T_1]] − [[1|T_2]])$.',
        'Divide by $2·cos α$: $v = [[L|2·cos α]]·([[1|T_1]] − [[1|T_2]])$.',
      ],
    }),
    formula('$v = [[L|2·cos α]]·([[1|T_1]] − [[1|T_2]]) = [[L|2·cos α]]·[[T_2 − T_1|T_1·T_2]]$', {
      de: [['v', 'Strömungsgeschwindigkeit in m/s, mit Vorzeichen für die Richtung.'], ['T_2 − T_1', 'der winzige Laufzeitunterschied in s.'], ['c', 'kommt nicht mehr vor! Eine andere Temperatur stört also nicht.']],
      en: [['v', 'flow speed in m/s, with a sign for the direction.'], ['T_2 − T_1', 'the tiny difference of the transit times in s.'], ['c', 'has disappeared! So a different temperature does no harm.']],
    }),
    p({
      de: 'Die zweite Form entsteht, wenn du beide Brüche auf den Nenner $T_1·T_2$ bringst: $[[1|T_1]] − [[1|T_2]] = [[T_2|T_1·T_2]] − [[T_1|T_1·T_2]]$.',
      en: 'The second form appears when you give both fractions the denominator $T_1·T_2$: $[[1|T_1]] − [[1|T_2]] = [[T_2|T_1·T_2]] − [[T_1|T_1·T_2]]$.',
    }),
    example({
      title: { de: 'Hin und zurück gerechnet', en: 'Calculated there and back' },
      given: {
        de: ['Wasser, $c = 1480$ m/s', '$L = 5$ cm $= 0,05$ m', '$α = 45°$', 'Strömung $v = 0,5$ m/s'],
        en: ['water, $c = 1480$ m/s', '$L = 5$ cm $= 0.05$ m', '$α = 45°$', 'flow $v = 0.5$ m/s'],
      },
      steps: {
        de: [
          'Mit der Strömung: $T_1 = 0,05/1480,354 = 33,776$ µs.',
          'Gegen die Strömung: $T_2 = 0,05/1479,646 = 33,792$ µs.',
          'Unterschied, genau gerechnet: $T_2 − T_1 = 16,1$ ns (milliardstel Sekunden).',
          'Jetzt zurück. Vorne: $L/(2·cos α) = 0,05/1,414 = 0,03536$ m.',
          'Produkt der Zeiten: $T_1·T_2 = 1,141·10^{-9}$ s².',
          'Bruch: $16,14·10^{-9}/(1,141·10^{-9}) = 14,14$ 1/s.',
          'Mal nehmen: $v = 0,03536·14,14 = 0,5$ m/s.',
        ],
        en: [
          'With the flow: $T_1 = 0.05/1480.354 = 33.776$ µs.',
          'Against the flow: $T_2 = 0.05/1479.646 = 33.792$ µs.',
          'Difference, calculated exactly: $T_2 − T_1 = 16.1$ ns (billionths of a second).',
          'Now back. Front part: $L/(2·cos α) = 0.05/1.414 = 0.03536$ m.',
          'Product of the times: $T_1·T_2 = 1.141·10^{-9}$ s².',
          'Fraction: $16.14·10^{-9}/(1.141·10^{-9}) = 14.14$ 1/s.',
          'Multiply: $v = 0.03536·14.14 = 0.5$ m/s.',
        ],
      },
      result: { de: 'Es stimmt. Aber die Elektronik muss Milliardstel Sekunden auflösen. Das ist die Schwierigkeit bei diesem Verfahren.', en: 'It is correct. But the electronics must resolve billionths of a second. That is the difficulty of this method.' },
    }),

    h({ de: 'Alle Verfahren im Vergleich', en: 'Comparing all methods' }),
    p({
      de: 'Zwei weitere Verfahren sind schnell erklärt. Das <b>Flügelrad</b> dreht sich wie eine Windmühle. Das <b>thermische Anemometer</b> ist ein heißer Draht, den der Wind kühlt.',
      en: 'Two more methods are quickly explained. The <b>impeller</b> (Flügelrad) turns like a windmill. The <b>thermal anemometer</b> (thermisches Anemometer) is a hot wire that the wind cools.',
    }),
    table({
      head: { de: ['Verfahren', 'Gemessen wird', 'So geht es', 'Schwachstelle'], en: ['Method', 'Measured', 'How it works', 'Weak point'] },
      rows: [
        [{ de: 'Venturirohr', en: 'Venturi tube' }, { de: 'Druckunterschied $Δp$', en: 'pressure difference $Δp$' }, { de: 'In der Engstelle sinkt der Druck.', en: 'The pressure falls in the throat.' }, { de: 'ungenau bei kleinem Tempo', en: 'inaccurate at low speed' }],
        [{ de: 'Staurohr', en: 'Pitot tube' }, { de: '$p_t − p_s$', en: '$p_t − p_s$' }, { de: 'Vor der Öffnung staut sich die Strömung.', en: 'The flow piles up at the opening.' }, { de: 'misst nur einen Punkt', en: 'measures only one point' }],
        [{ de: 'Ultraschall', en: 'Ultrasound' }, { de: 'zwei Laufzeiten', en: 'two transit times' }, { de: 'Mit der Strömung ist der Schall schneller.', en: 'Sound is faster with the flow.' }, { de: 'braucht sehr genaue Zeitmessung', en: 'needs very precise timing' }],
        [{ de: 'Flügelrad', en: 'Impeller' }, { de: 'Drehzahl', en: 'rotational speed' }, { de: 'Doppelte Strömung dreht das Rad etwa doppelt so schnell.', en: 'Twice the flow turns the wheel about twice as fast.' }, { de: 'bewegte Teile verschleißen', en: 'moving parts wear out' }],
        [{ de: 'Thermisches Anemometer', en: 'Thermal anemometer' }, { de: 'Kühlung eines heißen Widerstands', en: 'cooling of a hot resistor' }, { de: 'Mehr Wind kühlt stärker und ändert den Widerstand.', en: 'More wind cools more and changes the resistance.' }, { de: 'Lufttemperatur muss man ausgleichen', en: 'air temperature must be compensated' }],
      ],
    }),
    p({
      de: 'Ein großer Vorteil von Ultraschall: Nichts ragt in das Rohr. Es gibt keine Engstelle und kein Rad. Die Strömung bleibt ungestört.',
      en: 'A big advantage of ultrasound: nothing sticks into the pipe. There is no throat and no wheel. The flow stays undisturbed.',
    }),
    note({
      de: [
        'Engstelle: Das Wasser wird schneller, $v_2 = (D/d)^2·v_1$, und der Druck sinkt.',
        'Venturi und Staurohr messen einen Druckunterschied. Er wächst mit dem <b>Quadrat</b> der Geschwindigkeit.',
        'Ultraschall: Zwei Laufzeiten voneinander abziehen, dann fällt die Schallgeschwindigkeit $c$ heraus.',
      ],
      en: [
        'Throat: the water becomes faster, $v_2 = (D/d)^2·v_1$, and the pressure falls.',
        'Venturi and Pitot tubes measure a pressure difference. It grows with the <b>square</b> of the speed.',
        'Ultrasound: subtract the equations of the two transit times, then the speed of sound $c$ drops out.',
      ],
    }),

    quiz([
      {
        q: { de: 'Ein Rohr verengt sich von 40 mm auf 20 mm. Im weiten Teil fließt Wasser mit 0,5 m/s. Wie schnell ist es in der Engstelle?', en: 'A pipe narrows from 40 mm to 20 mm. In the wide part water flows at 0.5 m/s. How fast is it in the throat?' },
        answer: 2, unit: 'm/s', decimals: 1,
        why: { de: '$D/d = 2$ und $2^2 = 4$. Also $4·0,5 = 2$ m/s.', en: '$D/d = 2$ and $2^2 = 4$. So $4·0.5 = 2$ m/s.' },
      },
      {
        q: { de: 'Am Venturirohr verdoppelt sich die Geschwindigkeit. Was macht der Druckunterschied $Δp$?', en: 'The speed in a Venturi tube doubles. What does the pressure difference $Δp$ do?' },
        options: {
          de: ['Er verdoppelt sich.', 'Er vervierfacht sich.', 'Er halbiert sich.'],
          en: ['It doubles.', 'It becomes four times as large.', 'It halves.'],
        },
        correct: 1,
        why: { de: '$Δp$ wächst mit $v_1^2$. Zwei zum Quadrat ist vier.', en: '$Δp$ grows with $v_1^2$. Two squared is four.' },
      },
      {
        q: { de: 'Ein Staurohr in Luft (1,2 kg/m³) misst $p_t − p_s = 240$ Pa. Wie schnell strömt die Luft?', en: 'A Pitot tube in air (1.2 kg/m³) measures $p_t − p_s = 240$ Pa. How fast is the air flowing?' },
        answer: 20, unit: 'm/s', decimals: 1,
        why: { de: '$v^2 = 2·240/1,2 = 400$. Die Wurzel daraus ist 20.', en: '$v^2 = 2·240/1.2 = 400$. The square root is 20.' },
      },
      {
        q: { de: 'Warum misst man beim Ultraschall in beide Richtungen?', en: 'Why does the ultrasonic method measure in both directions?' },
        options: {
          de: ['Damit die Schallgeschwindigkeit herausfällt.', 'Damit der Schall lauter wird.', 'Damit das Wasser schneller fließt.'],
          en: ['So that the speed of sound drops out.', 'So that the sound becomes louder.', 'So that the water flows faster.'],
        },
        correct: 0,
        why: { de: 'Beim Abziehen steht $c − c = 0$. So stört es nicht, wenn sich $c$ mit der Temperatur ändert.', en: 'Subtracting gives $c − c = 0$. So it does not matter that $c$ changes with temperature.' },
      },
    ]),
  ],
};
