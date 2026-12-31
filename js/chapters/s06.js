// S06 — Temperature: PT100 and NTC (resistance), thermocouple (voltage), a short look at humidity.

import { h, p, anim, formula, tryIt, note, steps, example, quiz, table } from '../core/dsl.js';
import { clamp, lerp } from '../core/draw.js';
import {
  SEEBECK_K, toKelvin, ptResistance, ptSensitivity, sensorVoltage, ntcResistance, ntcSensitivity,
  thermoVoltage, thermoReading,
} from '../physics/thermal.js';

const T_MIN = -50, T_MAX = 150;

// ---------------------------------------------------------------- s06-resistance
// Regions (760 x 460):
//   left 24..160: thermometer, tube x 60..80, y 44..330, bulb 70/350 r 22, tick labels x 94..140,
//     values centred on x 86 at y 408 (°C) and y 432 (K)
//   middle: PT100 plot x 232..448, y 48..248 (axis title y 279) · value lines y 304 and 324
//     picture box y 340..404 · caption y 426
//   right: NTC plot x 518..734, same rows
const TH = { x: 70, y0: 330, y1: 44, r: 22 };
const ROW = { y: 48, h: 200, val: 304, slope: 324, box: 340, boxH: 64, cap: 426 };
const P1 = { x: 232, w: 216, x0: T_MIN, x1: T_MAX, y0: 60, y1: 180 };
const P2 = { x: 518, w: 216, x0: T_MIN, x1: T_MAX, y0: 0, y1: 100 };
const COLS = 8, NTC_MAX = 20;
const frac = (v) => v - Math.floor(v);

function drawThermometer(D, C, st, T) {
  const Y = (v) => lerp(TH.y0 - 14, TH.y1 + 10, (v - T_MIN) / (T_MAX - T_MIN));
  D.rect(TH.x - 10, TH.y1, 20, TH.y0 - TH.y1 + 6, { fill: C.panel, stroke: C.ink, lw: 2, r: 10 });
  D.circle(TH.x, TH.y0 + 20, TH.r, { fill: C.bad, stroke: C.ink, lw: 2 });
  D.rect(TH.x - 5, Y(T), 10, TH.y0 + 6 - Y(T), { fill: C.bad });
  for (let v = T_MIN; v <= T_MAX; v += 25) {
    const major = v % 50 === 0;
    D.line(TH.x + 12, Y(v), TH.x + (major ? 22 : 17), Y(v), C.dim, 1.3);
    if (major) D.text(`${st.fix(v, 0)} °C`, TH.x + 26, Y(v), { size: 12, col: C.dim, base: 'middle' });
  }
  D.text(`${st.fix(T, 0)} °C`, 86, 408, { size: 18, bold: true, align: 'center' });
  D.text(`= ${st.fix(toKelvin(T), 0)} K`, 86, 432, { size: 13, col: C.dim, align: 'center' });
}

/** Platinum: atoms on a lattice tremble more when hot; electrons drift through. */
function drawPlatinum(D, C, x, w, T, time) {
  const amp = lerp(1, 6, (T - T_MIN) / (T_MAX - T_MIN));
  D.rect(x, ROW.box, w, ROW.boxH, { fill: C.panel, stroke: C.faint, lw: 1 });
  for (let k = 0; k < COLS * 2; k++) {
    const cx = x + ((k % COLS) + 0.5) * (w / COLS), cy = ROW.box + (k < COLS ? 17 : 47);
    D.circle(cx + amp * Math.sin(time * 9 + k * 2.1), cy + amp * Math.cos(time * 8 + k * 1.3), 7, { fill: C.fe, stroke: C.ink, lw: 1 });
  }
  const speed = 26 * (100 / ptResistance(T));
  for (let k = 0; k < 5; k++) D.circle(x + 6 + frac(k / 5 + (time * speed) / w) * (w - 12), ROW.box + 32, 3.5, { fill: C.i });
}

/** NTC: the lattice stays quiet in the picture, but heat sets more and more electrons free. */
function drawSemiconductor(D, C, x, w, T, time) {
  D.rect(x, ROW.box, w, ROW.boxH, { fill: C.panel, stroke: C.faint, lw: 1 });
  for (let k = 0; k < COLS * 2; k++) {
    D.circle(x + ((k % COLS) + 0.5) * (w / COLS), ROW.box + (k < COLS ? 17 : 47), 7, { fill: C.shade, stroke: C.faint, lw: 1 });
  }
  const f = Math.log(ntcResistance(T_MIN) / ntcResistance(T)) / Math.log(ntcResistance(T_MIN) / ntcResistance(T_MAX));
  const n = Math.round(lerp(1, NTC_MAX, f));
  for (let k = 0; k < n; k++) D.circle(x + 6 + frac(k * 0.618 + (time * 26) / w) * (w - 12), ROW.box + 32 + ((k % 3) - 1) * 9, 3.5, { fill: C.i });
}

const resistanceAnim = {
  id: 's06-resistance',
  title: { de: 'PT100 und NTC auf demselben Thermometer', en: 'PT100 and NTC on the same thermometer' },
  hint: {
    de: 'Die Kästchen unten sind Schemabilder. Orange Punkte sind Elektronen. Beim NTC wächst ihre Zahl in Wirklichkeit viel stärker als im Bild.',
    en: 'The boxes at the bottom are schematic. Orange dots are electrons. In a real NTC their number grows much more than in the picture.',
  },
  height: 460,
  build(st) {
    const { D, C, t } = st;
    const TS = st.slider({ label: { de: 'Temperatur $T$', en: 'Temperature $T$' }, min: T_MIN, max: T_MAX, step: 1, value: 25, unit: '°C' });
    const fmt = (v) => st.fix(v, 0);
    const xt = [-50, 0, 50, 100, 150];

    st.loop((dt, time) => {
      const T = TS.value, Rp = ptResistance(T), Rn = ntcResistance(T), kOhm = Rn / 1000;
      D.clear();
      drawThermometer(D, C, st, T);

      const a = D.map({ ...P1, y: ROW.y, h: ROW.h }), b = D.map({ ...P2, y: ROW.y, h: ROW.h });
      D.axes(a, { xt, yt: [60, 80, 100, 120, 140, 160, 180], xf: fmt, yf: fmt, xl: t({ de: 'T in °C', en: 'T in °C' }), yl: t({ de: 'PT100: R in Ω', en: 'PT100: R in Ω' }) });
      D.vline(a, T, C.faint);
      D.curve(a, ptResistance, T_MIN, T_MAX, C.ink, 2.4);
      D.dot(a, T, Rp, C.bad, 6);
      D.axes(b, { xt, yt: [0, 20, 40, 60, 80, 100], xf: fmt, yf: fmt, xl: t({ de: 'T in °C', en: 'T in °C' }), yl: t({ de: 'NTC: R in kΩ', en: 'NTC: R in kΩ' }) });
      D.vline(b, T, C.faint);
      D.curve(b, (v) => ntcResistance(v) / 1000, T_MIN, T_MAX, C.ink, 2.4);
      if (kOhm <= P2.y1) D.dot(b, T, kOhm, C.bad, 6);
      else {
        D.arrow(b.X(T), ROW.y + 34, b.X(T), ROW.y + 6, C.bad, 2.5);
        D.text(t({ de: 'über der Skala', en: 'above the scale' }), b.X(0) + 26, ROW.y + 24, { size: 12.5, bg: C.panel });
      }

      D.text(`R = ${st.fix(Rp, 1)} Ω`, P1.x, ROW.val, { size: 16, bold: true });
      D.text(t({ de: `+1 °C ändert R um +${st.fix(ptSensitivity(), 2)} Ω`, en: `+1 °C changes R by +${st.fix(ptSensitivity(), 2)} Ω` }), P1.x, ROW.slope, { size: 12.5, col: C.dim });
      D.text(`R = ${st.si(Rn, 'Ω', 3)}`, P2.x, ROW.val, { size: 16, bold: true });
      const dR = st.si(ntcSensitivity(T), 'Ω', 3);
      D.text(t({ de: `+1 °C ändert R um ${dR}`, en: `+1 °C changes R by ${dR}` }), P2.x, ROW.slope, { size: 12.5, col: C.dim });

      drawPlatinum(D, C, P1.x, P1.w, T, time);
      drawSemiconductor(D, C, P2.x, P2.w, T, time);
      D.text(t({ de: 'heiß: Atome zittern, R steigt', en: 'hot: atoms tremble, R rises' }), P1.x, ROW.cap, { size: 12.5 });
      D.text(t({ de: 'heiß: mehr freie Ladung, R fällt', en: 'hot: more free charge, R falls' }), P2.x, ROW.cap, { size: 12.5 });

      st.readout(`PT100: $R = 100·(1 + α·T)$ = <b>${st.fix(Rp, 2)} Ω</b> &nbsp;→&nbsp; ${t({ de: 'bei 1 mA', en: 'at 1 mA' })}: <span class="U">${st.fix(sensorVoltage(Rp, 1e-3) * 1000, 1)} mV</span> &nbsp;·&nbsp; NTC: <b>${st.si(Rn, 'Ω', 3)}</b>`);
    });
  },
};

// ---------------------------------------------------------------- s06-thermocouple
// Regions (760 x 430):
//   top y 40..270: hot zone x 24..150, y 126..254, junction 110/190 · its labels y 94 and 114 (x 24..200)
//     metals A (y 140) and B (y 240) from the junction to the terminals x 396..440
//     terminal block y 118..262, labels centred on 418 at y 82 and 102 · copper wires to the meter 560/190
//     meter value x 592..744
//   bars: names x 24..210, bars from x 250 (0 °C) at 0.4 px/°C -> 650, −50 °C at 230, values right at 744
//     true y 296..314 · display y 334..352 · legend and error y 396
const TC = { jx: 110, jy: 190, ya: 140, yb: 240, tx0: 396, tx1: 440, mx: 560, x0: 250, px: 0.4 };
const WIRE_A = [[TC.jx, TC.jy], [190, TC.ya], [TC.tx0, TC.ya]];
const WIRE_B = [[TC.jx, TC.jy], [190, TC.yb], [TC.tx0, TC.yb]];

/** Point at the horizontal position x on one of the two thermocouple wires. */
const onWire = (wire, x) => (x < 190 ? lerp(wire[0][1], wire[1][1], (x - TC.jx) / (190 - TC.jx)) : wire[1][1]);

const thermocoupleAnim = {
  id: 's06-thermocouple',
  title: { de: 'Thermoelement: zwei Metalle und eine heiße Stelle', en: 'Thermocouple: two metals and one hot spot' },
  hint: {
    de: 'Die Punkte auf den Drähten zittern umso stärker, je heißer es dort ist. Das Voltmeter sieht nur den Unterschied zwischen heiß und kalt.',
    en: 'The dots on the wires tremble more where it is hotter. The voltmeter only sees the difference between hot and cold.',
  },
  height: 430,
  build(st) {
    const { D, C, t, ctx } = st;
    const Tm = st.slider({ label: { de: 'Messstelle $T_M$', en: 'Measuring junction $T_M$' }, min: 0, max: 1000, step: 10, value: 300, unit: '°C' });
    const Tv = st.slider({ label: { de: 'Vergleichsstelle $T_V$', en: 'Reference junction $T_V$' }, min: 0, max: 50, step: 1, value: 25, unit: '°C' });
    const comp = st.toggle({ label: { de: 'Vergleichsstelle berücksichtigen', en: 'use reference junction' }, value: false });

    const glow = (x, y, w, hgt, T) => {
      D.rect(x, y, w, hgt, { fill: C.panel, r: 8 });
      ctx.globalAlpha = 0.06 + 0.5 * clamp(T / 1000, 0, 1);
      D.rect(x, y, w, hgt, { fill: C.bad, r: 8 });
      ctx.globalAlpha = 1;
      D.rect(x, y, w, hgt, { stroke: C.dim, lw: 1.5, r: 8 });
    };

    const drawWires = (hot, cold, time) => {
      [[WIRE_A, C.ink], [WIRE_B, C.fe]].forEach(([wire, col], row) => {
        D.wire(wire, col, 5);
        for (let k = 0; k < 14; k++) {
          const x = 126 + k * 19.5, f = (x - TC.jx) / (TC.tx0 - TC.jx);
          const amp = 1 + 9 * clamp(lerp(hot, cold, f) / 1000, 0, 1);
          D.circle(x + amp * Math.sin(time * 9 + k * 1.7 + row), onWire(wire, x) + amp * Math.cos(time * 8 + k * 2.3), 2.8, { fill: C.i });
        }
      });
      D.circle(TC.jx, TC.jy, 8, { fill: C.ink });
    };

    const drawMeter = (U) => {
      D.wire([[430, TC.ya], [TC.mx, TC.ya], [TC.mx, TC.jy - 22]], C.cu, 3);
      D.wire([[430, TC.yb], [TC.mx, TC.yb], [TC.mx, TC.jy + 22]], C.cu, 3);
      D.meter(TC.mx, TC.jy, 22, 'V', { col: C.U });
      D.text('U_{th}', 594, TC.jy - 8, { size: 14, bold: true, col: C.U });
      D.text(`${st.fix(U * 1000, 2)} mV`, 594, TC.jy + 16, { size: 18, bold: true, col: C.U });
      D.text(t({ de: 'Kupfer', en: 'copper' }), 500, TC.ya - 10, { size: 12.5, align: 'center' });
      const s = Math.sign(U);
      if (s) [[TC.ya, s], [TC.yb, -s]].forEach(([y, sign]) => D.text(sign > 0 ? '+' : '−', 454, y + 16, { size: 18, bold: true, align: 'center', base: 'middle', col: C.U }));
    };

    const bar = (y, from, to, col) => D.rect(TC.x0 + Math.min(from, to) * TC.px, y, Math.abs(to - from) * TC.px, 18, { fill: col });

    const drawBars = (hot, cold, fromU, shown, err) => {
      [[296, hot, { de: 'wahre Temperatur $T_M$', en: 'true temperature $T_M$' }], [334, shown, { de: 'angezeigte Temperatur', en: 'displayed temperature' }]].forEach(([y, v, name]) => {
        D.text(t(name).replace(/\$/g, ''), 24, y + 9, { size: 13.5, bold: true, base: 'middle' });
        D.rect(TC.x0, y, 400, 18, { fill: C.shade });
        D.text(`${st.fix(v, 0)} °C`, 744, y + 9, { size: 15, bold: true, align: 'right', base: 'middle' });
      });
      bar(296, 0, hot, C.dim);
      bar(334, 0, fromU, C.U);
      if (comp.value) bar(334, fromU, shown, C.warn);
      D.line(TC.x0, 290, TC.x0, 358, C.ink, 1.5);
      D.text('0 °C', TC.x0, 374, { size: 12, col: C.dim, align: 'center' });
      D.text('1000 °C', TC.x0 + 400, 374, { size: 12, col: C.dim, align: 'center' });
      D.rect(24, 393, 12, 12, { fill: C.U });
      D.text(t({ de: 'aus der Spannung: T_M − T_V', en: 'from the voltage: T_M − T_V' }), 42, 404, { size: 13 });
      if (comp.value) {
        D.rect(250, 393, 12, 12, { fill: C.warn });
        D.text(t({ de: 'gemessenes T_V addiert', en: 'measured T_V added' }), 268, 404, { size: 13 });
      }
      const ok = Math.abs(err) < 0.5;
      D.text(`${t({ de: 'Fehler', en: 'error' })}: ${st.fix(err, 0)} °C`, 744, 404, { size: 16, bold: true, align: 'right', col: ok ? C.ok : C.bad });
    };

    st.loop((dt, time) => {
      const hot = Tm.value, cold = Tv.value, U = thermoVoltage(hot, cold);
      const fromU = U / SEEBECK_K, shown = thermoReading(U, cold, comp.value), err = shown - hot;
      D.clear();
      glow(24, 126, 126, 128, hot);
      D.text(t({ de: 'Messstelle', en: 'measuring junction' }), 24, 94, { size: 13 });
      D.text(`T_M = ${st.fix(hot, 0)} °C`, 24, 114, { size: 15, bold: true });
      glow(TC.tx0, 118, TC.tx1 - TC.tx0, 144, cold);
      D.text(t({ de: 'Vergleichsstelle', en: 'reference junction' }), 418, 82, { size: 13, align: 'center' });
      D.text(`T_V = ${st.fix(cold, 0)} °C`, 418, 102, { size: 15, bold: true, align: 'center' });
      D.text(t({ de: 'Metall A: Nickel-Chrom', en: 'metal A: nickel-chromium' }), 270, TC.ya - 20, { size: 12.5, align: 'center' });
      D.text(t({ de: 'Metall B: Nickel', en: 'metal B: nickel' }), 270, TC.yb + 30, { size: 12.5, align: 'center' });
      D.text(t({ de: 'Kein Strom fließt. Das Voltmeter misst nur die Spannung.', en: 'No current flows. The voltmeter only measures the voltage.' }), 24, 40, { size: 13, col: C.dim });
      drawMeter(U);
      drawWires(hot, cold, time);
      [TC.ya, TC.yb].forEach((y) => D.circle(418, y, 6, { fill: C.panel, stroke: C.ink, lw: 2 }));
      drawBars(hot, cold, fromU, shown, err);
      st.readout(`$U_{th} = α_{AB}·(T_M − T_V)$ = 41 µV/K · (${st.fix(hot, 0)} − ${st.fix(cold, 0)}) K = <span class="U"><b>${st.fix(U * 1000, 2)} mV</b></span> &nbsp;·&nbsp; ${t({ de: 'Anzeige', en: 'display' })}: <b>${st.fix(shown, 0)} °C</b>`);
    });
  },
};

export default {
  id: 's06',
  blocks: [
    h({ de: 'Wärme verändert den Widerstand', en: 'Heat changes the resistance' }),
    p({
      de: 'Temperatur misst man meist über einen Umweg. Man nimmt ein Bauteil, dessen <b>Widerstand</b> sich mit der Temperatur ändert. Den Widerstand misst man elektrisch.',
      en: 'Temperature is usually measured indirectly. You take a part whose <b>resistance</b> changes with temperature. Then you measure the resistance electrically.',
    }),
    p({
      de: 'Zwei Sensoren sind besonders wichtig. Der <b>PT100</b> ist ein dünner Platindraht. Sein Widerstand steigt gleichmäßig. Der <b>NTC</b> ist ein Halbleiter. Sein Widerstand fällt steil ab.',
      en: 'Two sensors are especially important. The <b>PT100</b> is a thin platinum wire. Its resistance rises evenly. The <b>NTC</b> is a semiconductor. Its resistance falls steeply.',
    }),
    anim(resistanceAnim),
    tryIt({
      de: [
        'Stell 0 °C ein. Der PT100 hat genau 100 Ω. Daher kommt sein Name.',
        'Stell 100 °C ein. Der PT100 zeigt 138,5 Ω. Seine Kurve ist eine Gerade.',
        'Fahr von 0 auf 50 °C. Der NTC fällt von 33,6 kΩ auf 3,59 kΩ, also auf etwa ein Zehntel.',
        'Fahr auf −50 °C. Der NTC hat jetzt 859 kΩ und verlässt die Skala.',
      ],
      en: [
        'Set 0 °C. The PT100 has exactly 100 Ω. This is where its name comes from.',
        'Set 100 °C. The PT100 shows 138.5 Ω. Its curve is a straight line.',
        'Go from 0 to 50 °C. The NTC falls from 33.6 kΩ to 3.59 kΩ, so to about one tenth.',
        'Go to −50 °C. The NTC now has 859 kΩ and leaves the scale.',
      ],
    }),

    h({ de: 'Der PT100: eine Gerade', en: 'The PT100: a straight line' }),
    p({
      de: 'In heißem Metall zittern die Atome stärker. Die Elektronen stoßen öfter an. Darum steigt der Widerstand.',
      en: 'In hot metal the atoms tremble more. The electrons bump into them more often. So the resistance rises.',
    }),
    formula('$R(T) = R_0·(1 + α·T)$', {
      de: [['R(T)', 'Widerstand bei der Temperatur $T$, in Ohm (Ω).'], ['R_0', 'Widerstand bei 0 °C. Beim PT100 sind das 100 Ω.'], ['α', 'Temperaturkoeffizient („alpha“). Bei Platin $3,851·10^{-3}$ 1/°C, also 0,3851 % pro Grad.'], ['T', 'Temperatur in °C.']],
      en: [['R(T)', 'resistance at the temperature $T$, in ohms (Ω).'], ['R_0', 'resistance at 0 °C. For the PT100 this is 100 Ω.'], ['α', 'temperature coefficient (“alpha”). For platinum $3.851·10^{-3}$ 1/°C, so 0.3851 % per degree.'], ['T', 'temperature in °C.']],
    }),
    p({
      de: 'Zahlen für 100 °C: $α·T = 0,003851·100 = 0,3851$. Also $R = 100·1,3851 = 138,51$ Ω. In Worten: Jedes Grad bringt 0,385 Ω dazu.',
      en: 'Numbers for 100 °C: $α·T = 0.003851·100 = 0.3851$. So $R = 100·1.3851 = 138.51$ Ω. In words: each degree adds 0.385 Ω.',
    }),
    p({
      de: 'Meist kennst du aber $R$ und suchst $T$. Dann stellst du die Formel um. Immer nur ein Schritt pro Zeile:',
      en: 'But usually you know $R$ and look for $T$. Then you rearrange the formula. Only one step per line:',
    }),
    steps({
      de: [
        'Start: $R = R_0·(1 + α·T)$.',
        'Beide Seiten durch $R_0$ teilen: $[[R|R_0]] = 1 + α·T$.',
        'Auf beiden Seiten 1 abziehen: $[[R|R_0]] − 1 = α·T$.',
        'Durch $α$ teilen: $T = [[R/R_0 − 1|α]]$.',
      ],
      en: [
        'Start: $R = R_0·(1 + α·T)$.',
        'Divide both sides by $R_0$: $[[R|R_0]] = 1 + α·T$.',
        'Subtract 1 on both sides: $[[R|R_0]] − 1 = α·T$.',
        'Divide by $α$: $T = [[R/R_0 − 1|α]]$.',
      ],
    }),
    example({
      title: { de: 'Vom Widerstand zurück zur Temperatur', en: 'From the resistance back to the temperature' },
      given: {
        de: ['PT100 mit $R_0 = 100$ Ω', '$α = 3,851·10^{-3}$ 1/°C', 'gemessen: $R = 119,4$ Ω'],
        en: ['PT100 with $R_0 = 100$ Ω', '$α = 3.851·10^{-3}$ 1/°C', 'measured: $R = 119.4$ Ω'],
      },
      steps: {
        de: ['Teilen: $119,4/100 = 1,194$.', 'Eins abziehen: $1,194 − 1 = 0,194$.', 'Durch $α$ teilen: $0,194/0,003851 = 50,4$.'],
        en: ['Divide: $119.4/100 = 1.194$.', 'Subtract one: $1.194 − 1 = 0.194$.', 'Divide by $α$: $0.194/0.003851 = 50.4$.'],
      },
      result: { de: 'Der Sensor ist 50,4 °C warm.', en: 'The sensor is at 50.4 °C.' },
    }),

    h({ de: 'Den PT100 richtig messen', en: 'Measuring the PT100 properly' }),
    p({
      de: 'Man schickt einen kleinen, <b>konstanten Strom</b> $I$ (in Ampere) durch den Sensor. Dann misst man die Spannung $U$ (in Volt). Es gilt $U = R·I$.',
      en: 'You send a small, <b>constant current</b> $I$ (in amperes) through the sensor. Then you measure the voltage $U$ (in volts). The rule is $U = R·I$.',
    }),
    p({
      de: 'Zahlen: 138,51 Ω mal 1 mA ergibt 138,5 mV. Die Spannung folgt also direkt dem Widerstand.',
      en: 'Numbers: 138.51 Ω times 1 mA gives 138.5 mV. So the voltage follows the resistance directly.',
    }),
    p({
      de: '<b>Fehler 1: die Zuleitung.</b> Auch das Kabel hat Widerstand. 1 Ω im Kabel sieht aus wie 2,6 °C mehr, denn $1/0,3851 = 2,6$.',
      en: '<b>Error 1: the leads</b> (Zuleitung). The cable has resistance too. 1 Ω in the cable looks like 2.6 °C more, because $1/0.3851 = 2.6$.',
    }),
    p({
      de: 'Dagegen hilft die <b>Dreileiterschaltung</b>. Ein dritter Draht misst, wie viel Spannung an einer Zuleitung abfällt. Dieser Anteil wird für Hin- und Rückleitung abgezogen. Dafür müssen beide gleich lang und gleich dick sein.',
      en: 'The <b>three-wire connection</b> (Dreileiterschaltung) helps. A third wire measures how much voltage drops along one lead. This part is subtracted for both leads. For this, both must have equal length and thickness.',
    }),
    p({
      de: '<b>Fehler 2: die Eigenerwärmung.</b> Der Messstrom heizt den Sensor mit $P = I^2·R$. $P$ ist die Heizleistung in Watt. Bei 100 °C und 1 mA sind es nur 0,14 mW.',
      en: '<b>Error 2: self-heating</b> (Eigenerwärmung). The measuring current heats the sensor with $P = I^2·R$. $P$ is the heating power in watts. At 100 °C and 1 mA it is only 0.14 mW.',
    }),
    p({
      de: 'Bei 10 mA wären es schon 13,9 mW, also 100-mal so viel. Der Sensor würde sich selbst messen. Darum bleibt der Strom klein.',
      en: 'At 10 mA it would already be 13.9 mW, so 100 times as much. The sensor would measure itself. That is why the current stays small.',
    }),

    h({ de: 'Der NTC: klein, empfindlich, krumm', en: 'The NTC: small, sensitive, curved' }),
    p({
      de: 'NTC heißt „negativer Temperaturkoeffizient“. Er leitet heiß besser, darum sagt man auch <b>Heißleiter</b>. Wärme macht im Halbleiter immer mehr Elektronen frei.',
      en: 'NTC means “negative temperature coefficient”. It conducts better when hot, hence the German name <b>Heißleiter</b>. In the semiconductor, heat sets more and more electrons free.',
    }),
    formula('$R(T) = R_{25}·exp(B·([[1|T]] − [[1|T_{25}]]))$', {
      de: [['R_{25}', 'Widerstand bei 25 °C. Hier 10 kΩ.'], ['exp( … )', 'die e-Funktion: Die Zahl e = 2,718 hoch den Inhalt der Klammer.'], ['B', 'Materialkonstante in Kelvin. Hier 3950 K. Großes $B$ heißt steile Kurve.'], ['T', 'Temperatur in <b>Kelvin</b> (K): Grad Celsius plus 273,15.'], ['T_{25}', '25 °C in Kelvin, also 298,15 K.']],
      en: [['R_{25}', 'resistance at 25 °C. Here 10 kΩ.'], ['exp( … )', 'the exponential function: the number e = 2.718 to the power of the bracket.'], ['B', 'material constant in kelvin. Here 3950 K. A large $B$ means a steep curve.'], ['T', 'temperature in <b>kelvin</b> (K): degrees Celsius plus 273.15.'], ['T_{25}', '25 °C in kelvin, so 298.15 K.']],
    }),
    p({
      de: 'Die Formel sieht wild aus. Rechne sie einfach von innen nach außen. Hier für 50 °C:',
      en: 'The formula looks wild. Just work from the inside to the outside. Here for 50 °C:',
    }),
    steps({
      de: [
        'In Kelvin umrechnen: $50 + 273,15 = 323,15$ K.',
        'Erster Bruch: $1/323,15 = 0,0030945$. Zweiter Bruch: $1/298,15 = 0,0033540$.',
        'Abziehen: $0,0030945 − 0,0033540 = −0,0002595$.',
        'Mal $B$: $3950·(−0,0002595) = −1,025$.',
        'e-Funktion (Taste $e^x$): $exp(−1,025) = 0,359$.',
        'Mal $R_{25}$: $10 000·0,359 = 3590$ Ω, also 3,59 kΩ.',
      ],
      en: [
        'Convert to kelvin: $50 + 273.15 = 323.15$ K.',
        'First fraction: $1/323.15 = 0.0030945$. Second fraction: $1/298.15 = 0.0033540$.',
        'Subtract: $0.0030945 − 0.0033540 = −0.0002595$.',
        'Times $B$: $3950·(−0.0002595) = −1.025$.',
        'Exponential function (key $e^x$): $exp(−1.025) = 0.359$.',
        'Times $R_{25}$: $10,000·0.359 = 3590$ Ω, so 3.59 kΩ.',
      ],
    }),
    p({
      de: 'In Worten: Ist es wärmer als 25 °C, wird die Klammer negativ. Dann ist die e-Funktion kleiner als 1, und der Widerstand sinkt. Bei genau 25 °C ist sie 1.',
      en: 'In words: if it is warmer than 25 °C, the bracket becomes negative. Then the exponential function is below 1, and the resistance falls. At exactly 25 °C it is 1.',
    }),
    p({
      de: 'Bei 25 °C ändert ein Grad den NTC um 4,4 %, den PT100 nur um 0,35 %. Der NTC reagiert also 13-mal so stark. Dafür ist seine Kurve krumm.',
      en: 'At 25 °C one degree changes the NTC by 4.4 %, the PT100 by only 0.35 %. So the NTC reacts 13 times as strongly. In return, its curve is not straight.',
    }),
    p({
      de: 'Das Gegenstück heißt <b>PTC</b> oder Kaltleiter: Sein Widerstand steigt mit der Temperatur, bei Keramik ab einer Grenze sprunghaft. Darum schützt er Motoren und Geräte vor Überhitzung.',
      en: 'The counterpart is the <b>PTC</b> (Kaltleiter): its resistance rises with temperature, in ceramics very suddenly above a limit. That is why it protects motors and devices from overheating.',
    }),

    h({ de: 'Das Thermoelement: Wärme macht Spannung', en: 'The thermocouple: heat makes a voltage' }),
    p({
      de: 'In einem Draht drängen Elektronen vom heißen zum kalten Ende. So entsteht eine kleine Spannung. Das ist der <b>Seebeck-Effekt</b>. Jedes Metall drängt verschieden stark.',
      en: 'In a wire, electrons push from the hot end to the cold end. This creates a small voltage. It is called the <b>Seebeck effect</b>. Each metal pushes with a different strength.',
    }),
    p({
      de: 'Zwei verschiedene Metalle werden an der <b>Messstelle</b> verschweißt. An den offenen Enden bleibt der Unterschied der beiden Spannungen übrig. Diese Enden heißen <b>Vergleichsstelle</b>.',
      en: 'Two different metals are welded together at the <b>measuring junction</b> (Messstelle). At the open ends, the difference of the two voltages remains. These ends are called the <b>reference junction</b> (Vergleichsstelle).',
    }),
    formula('$U_{th} = α_{AB}·(T_M − T_V)$', {
      de: [['U_{th}', 'Thermospannung in Volt (V).'], ['α_{AB}', 'Seebeck-Koeffizient des Metallpaars A und B in V/K. Er ist ein anderes $α$ als beim PT100.'], ['T_M', 'Temperatur der Messstelle.'], ['T_V', 'Temperatur der Vergleichsstelle.']],
      en: [['U_{th}', 'thermoelectric voltage (Thermospannung) in volts (V).'], ['α_{AB}', 'Seebeck coefficient of the metal pair A and B in V/K. It is a different $α$ from the PT100.'], ['T_M', 'temperature of the measuring junction.'], ['T_V', 'temperature of the reference junction.']],
    }),
    p({
      de: 'Beim <b>Typ K</b> (Nickel-Chrom und Nickel) sind es etwa 41 µV pro Kelvin. Zahlen: 300 °C und 25 °C ergeben $41·(300 − 25) = 11 275$ µV, also 11,3 mV.',
      en: 'For <b>type K</b> (nickel-chromium and nickel) it is about 41 µV per kelvin. Numbers: 300 °C and 25 °C give $41·(300 − 25) = 11,275$ µV, so 11.3 mV.',
    }),
    p({
      de: 'Ein Unterschied ist in °C und in Kelvin gleich groß. Hier musst du also nichts umrechnen.',
      en: 'A difference has the same size in °C and in kelvin. So there is nothing to convert here.',
    }),
    anim(thermocoupleAnim),
    tryIt({
      de: [
        'Stell $T_M$ auf 500 °C und $T_V$ auf 25 °C. Das Voltmeter zeigt 19,48 mV. Die Anzeige sagt aber nur 475 °C.',
        'Erwärme nur die Vergleichsstelle auf 50 °C. Die Anzeige sinkt auf 450 °C, obwohl die Messstelle gleich heiß bleibt.',
        'Schalte <b>Vergleichsstelle berücksichtigen</b> ein. Der Fehler verschwindet.',
        'Stell beide Temperaturen auf 50 °C. Die Spannung ist null: ohne Unterschied kein Signal.',
      ],
      en: [
        'Set $T_M$ to 500 °C and $T_V$ to 25 °C. The voltmeter shows 19.48 mV. But the display says only 475 °C.',
        'Warm only the reference junction to 50 °C. The display falls to 450 °C, although the measuring junction stays just as hot.',
        'Switch on <b>use reference junction</b>. The error disappears.',
        'Set both temperatures to 50 °C. The voltage is zero: no difference, no signal.',
      ],
    }),

    h({ de: 'Warum die Vergleichsstelle zählt', en: 'Why the reference junction matters' }),
    p({
      de: 'Die Spannung verrät nur den <b>Unterschied</b> $T_M − T_V$. Für die echte Temperatur musst du $T_V$ wieder dazuzählen. Umgestellt in zwei Schritten:',
      en: 'The voltage only reveals the <b>difference</b> $T_M − T_V$. For the real temperature you must add $T_V$ again. Rearranged in two steps:',
    }),
    steps({
      de: ['Beide Seiten durch $α_{AB}$ teilen: $[[U_{th}|α_{AB}]] = T_M − T_V$.', 'Auf beiden Seiten $T_V$ addieren: $T_M = [[U_{th}|α_{AB}]] + T_V$.'],
      en: ['Divide both sides by $α_{AB}$: $[[U_{th}|α_{AB}]] = T_M − T_V$.', 'Add $T_V$ on both sides: $T_M = [[U_{th}|α_{AB}]] + T_V$.'],
    }),
    p({
      de: 'Zahlen: 11 275 µV geteilt durch 41 µV/K sind 275 K. Dazu 25 °C ergibt 300 °C. In der Praxis misst ein kleiner PT100 oder NTC die Klemme.',
      en: 'Numbers: 11,275 µV divided by 41 µV/K is 275 K. Adding 25 °C gives 300 °C. In practice a small PT100 or NTC measures the terminal.',
    }),

    h({ de: 'Welcher Sensor wofür?', en: 'Which sensor for what?' }),
    table({
      head: { de: ['', 'PT100', 'NTC', 'Thermoelement'], en: ['', 'PT100', 'NTC', 'Thermocouple'] },
      rows: [
        [{ de: 'Signal', en: 'Signal' }, { de: 'Widerstand steigt', en: 'resistance rises' }, { de: 'Widerstand fällt', en: 'resistance falls' }, { de: 'eigene Spannung', en: 'its own voltage' }],
        [{ de: 'Bereich etwa', en: 'Range, roughly' }, { de: '−200 bis 850 °C', en: '−200 to 850 °C' }, { de: '−50 bis 150 °C', en: '−50 to 150 °C' }, { de: 'Typ K bis über 1000 °C', en: 'type K up to above 1000 °C' }],
        [{ de: 'Kennlinie', en: 'Curve' }, { de: 'fast gerade', en: 'almost straight' }, { de: 'stark gekrümmt', en: 'strongly curved' }, { de: 'fast gerade', en: 'almost straight' }],
        [{ de: 'Änderung je Grad', en: 'Change per degree' }, { de: '0,385 Ω', en: '0.385 Ω' }, { de: 'etwa 4,4 % bei 25 °C', en: 'about 4.4 % at 25 °C' }, { de: 'nur 41 µV', en: 'only 41 µV' }],
        [{ de: 'Stärke', en: 'Strength' }, { de: 'genau und stabil', en: 'accurate and stable' }, { de: 'billig und empfindlich', en: 'cheap and sensitive' }, { de: 'sehr heiß, klein, schnell', en: 'very hot, small, fast' }],
        [{ de: 'Achtung', en: 'Watch out' }, { de: 'Zuleitung, Eigenerwärmung', en: 'leads, self-heating' }, { de: 'krumme Kurve, Eigenerwärmung', en: 'curved, self-heating' }, { de: '$T_V$ mitmessen', en: 'measure $T_V$ too' }],
      ],
    }),

    h({ de: 'Nebenbei: Luftfeuchte', en: 'On the side: humidity' }),
    p({
      de: 'Luft trägt unsichtbaren Wasserdampf. Warme Luft kann mehr davon tragen als kalte. Die <b>relative Feuchte</b> sagt, wie voll die Luft ist.',
      en: 'Air carries invisible water vapour. Warm air can carry more of it than cold air. The <b>relative humidity</b> (relative Luftfeuchte) tells how full the air is.',
    }),
    formula('$rH = [[f|f_{max}]]·100 %$', {
      de: [['rH', 'relative Feuchte in Prozent.'], ['f', 'Wasser, das gerade in der Luft ist, in g/m³.'], ['f_{max}', 'Wasser, das bei dieser Temperatur höchstens hineinpasst, in g/m³.']],
      en: [['rH', 'relative humidity in per cent.'], ['f', 'water that is in the air right now, in g/m³.'], ['f_{max}', 'water that fits in at most at this temperature, in g/m³.']],
    }),
    p({
      de: 'Zahlen bei 20 °C: 10 g/m³ von höchstens 17,3 g/m³ sind 58 %. Heizt du auf 30 °C, passen 30,4 g/m³ hinein. Dasselbe Wasser ist dann nur noch 33 %.',
      en: 'Numbers at 20 °C: 10 g/m³ out of at most 17.3 g/m³ is 58 %. If you heat to 30 °C, 30.4 g/m³ fits in. The same water is then only 33 %.',
    }),
    p({
      de: 'Erwärmen senkt also die relative Feuchte, ohne dass Wasser verschwindet. Darum sitzt im Feuchtesensor meist auch ein Temperatursensor.',
      en: 'So warming lowers the relative humidity, although no water disappears. That is why a humidity sensor usually contains a temperature sensor too.',
    }),
    p({
      de: '<b>Resistiv</b> messen: Eine Schicht nimmt Wasser auf und leitet besser. <b>Kapazitiv</b> messen: Das Wasser zieht in die Isolierschicht eines Kondensators. Seine Kapazität steigt.',
      en: '<b>Resistive</b> sensing: a layer absorbs water and conducts better. <b>Capacitive</b> sensing: the water enters the insulating layer of a capacitor. Its capacitance rises.',
    }),
    note({
      de: [
        'PT100: $R = R_0·(1 + α·T)$. 100 Ω bei 0 °C, 138,51 Ω bei 100 °C.',
        'NTC: heißer heißt kleinerer Widerstand. In die Formel gehört Kelvin.',
        'Thermoelement: $U_{th} = α_{AB}·(T_M − T_V)$. Es misst nur einen Unterschied, darum muss $T_V$ bekannt sein.',
      ],
      en: [
        'PT100: $R = R_0·(1 + α·T)$. 100 Ω at 0 °C, 138.51 Ω at 100 °C.',
        'NTC: hotter means less resistance. The formula needs kelvin.',
        'Thermocouple: $U_{th} = α_{AB}·(T_M − T_V)$. It only measures a difference, so $T_V$ must be known.',
      ],
    }),
    quiz([
      {
        q: { de: 'Ein PT100 hat 123,1 Ω. Wie warm ist er? ($α = 3,851·10^{-3}$ 1/°C)', en: 'A PT100 has 123.1 Ω. How warm is it? ($α = 3.851·10^{-3}$ 1/°C)' },
        answer: 60, unit: '°C', decimals: 0,
        why: { de: '$T = (1,231 − 1)/0,003851 = 60$ °C.', en: '$T = (1.231 − 1)/0.003851 = 60$ °C.' },
      },
      {
        q: { de: 'Ein Thermoelement Typ K (41 µV/K) liefert 8,2 mV. Die Vergleichsstelle hat 20 °C. Wie heiß ist die Messstelle?', en: 'A type K thermocouple (41 µV/K) gives 8.2 mV. The reference junction is at 20 °C. How hot is the measuring junction?' },
        answer: 220, unit: '°C', decimals: 0,
        why: { de: '8200 µV / 41 µV/K = 200 K Unterschied. Plus 20 °C ergibt 220 °C.', en: '8200 µV / 41 µV/K = 200 K difference. Plus 20 °C gives 220 °C.' },
      },
      {
        q: { de: 'Ein NTC wird wärmer. Was passiert?', en: 'An NTC becomes warmer. What happens?' },
        options: {
          de: ['Sein Widerstand steigt gleichmäßig', 'Sein Widerstand sinkt', 'Er erzeugt eine Spannung'],
          en: ['Its resistance rises evenly', 'Its resistance falls', 'It generates a voltage'],
        },
        correct: 1,
        why: { de: 'Wärme macht mehr Elektronen frei. Der Heißleiter leitet dann besser.', en: 'Heat sets more electrons free. The NTC then conducts better.' },
      },
      {
        q: { de: 'Ein Raum wird geheizt, es kommt kein Wasser dazu. Was macht die relative Feuchte?', en: 'A room is heated and no water is added. What does the relative humidity do?' },
        options: { de: ['Sie steigt', 'Sie bleibt gleich', 'Sie sinkt'], en: ['It rises', 'It stays the same', 'It falls'] },
        correct: 2,
        why: { de: '$f$ bleibt gleich, aber $f_{max}$ wächst. Der Bruch wird kleiner.', en: '$f$ stays the same, but $f_{max}$ grows. The fraction becomes smaller.' },
      },
    ]),
  ],
};
