// S08 — Light sensors: photocurrent shifts the diode curve, photodiode and photovoltaic mode, light barrier.

import { h, p, anim, formula, tryIt, note, steps, example, quiz, table } from '../core/dsl.js';
import { Trace } from '../core/draw.js';
import {
  photoCurrent, diodeCurrent, openCircuitVoltage, shortCircuitCurrent, photovoltaicPoint, photodiodePoint, e12,
  beamCover, blockedLength,
} from '../physics/photo.js';

// ---------------------------------------------------------------- s08-diode
// Regions (760 x 450):
//   left 24..350: title y 34 · light label x 24, y 84 · supply label centred 178, y 80
//     loop x 96..256, y 112..330: diode x 96 (y 170..270), resistor x 256 (y 170..270), source 178/112 r 16
//     rays x 24..76, y 150..262 · U arrow x 124, value x 134 · U_R arrow x 282, value x 292..350
//     R value right-aligned at 238, y 192 · result lines y 372, 394, 416
//   right: plot x 420..734, y 58..338, tick labels y 353, axis title y 369 · legend y 398 (x 372..)
//     operating point y 424 (x 372..)
const LOOP = { l: 96, r: 256, t: 112, b: 330, p0: 170, p1: 270, s: 178 };
const PLOT = { x: 420, y: 58, w: 314, h: 280, y0: -120, y1: 20 };
const RANGE = { diode: { x0: -5.5, x1: 1, xt: [-5, -4, -3, -2, -1, 0, 1], dec: 0 }, pv: { x0: -0.1, x1: 0.3, xt: [-0.1, 0, 0.1, 0.2, 0.3], dec: 1 } };
const RAYS = 6;

const diodeAnim = {
  id: 's08-diode',
  title: { de: 'Licht schiebt die Diodenkennlinie nach unten', en: 'Light shifts the diode curve down' },
  hint: {
    de: 'Der rote Punkt ist der Arbeitspunkt: Dort treffen sich Diode und Widerstand. Die Quelle $U_b$ wirkt nur im Fotodiodenbetrieb. Die Spannungsachse wechselt mit der Betriebsart.',
    en: 'The red dot is the operating point: there the diode and the resistor meet. The supply $U_b$ only acts in photodiode mode. The voltage axis changes with the mode.',
  },
  height: 450,
  build(st) {
    const { D, C, t, ctx } = st;
    const mode = st.select({ label: { de: 'Betrieb', en: 'Mode' }, value: 'diode', options: [{ v: 'diode', label: { de: 'Fotodiode', en: 'Photodiode' } }, { v: 'pv', label: { de: 'Solarzelle', en: 'Solar cell' } }] });
    const ES = st.slider({ label: { de: 'Beleuchtung $E$', en: 'Illuminance $E$' }, min: 0, max: 1000, step: 50, value: 500, unit: 'lx' });
    const RS = st.slider({ label: { de: 'Widerstand $R$', en: 'Resistor $R$' }, min: 0, max: 36, step: 1, value: 24, fmt: (k) => st.si(e12(k), 'Ω', 2) });
    const US = st.slider({ label: { de: 'Quelle $U_b$', en: 'Supply $U_b$' }, min: 1, max: 5, step: 0.5, value: 5, unit: 'V' });
    let photons = 0, charge = 0;

    const drawRays = (E) => {
      const n = Math.ceil((E / 1000) * RAYS);
      for (let k = 0; k < n; k++) {
        const y = 150 + (k + (RAYS - n) / 2) * 15;
        D.arrow(24, y, 76, y + 30, C.warn, 2);
        const f = (photons + k * 0.37) % 1;
        D.circle(24 + 40 * f, y + 23 * f, 3.6, { fill: C.warn });
      }
      D.text(`${t({ de: 'Licht', en: 'light' })} ${st.fix(E, 0)} lx`, 24, 84, { size: 13.5, bold: true });
    };

    const drawCircuit = (pv, op, R, Ub) => {
      const { l, r, t: top, b, p0, p1, s } = LOOP;
      D.wire([[l, p0], [l, top], [r, top], [r, p0]]);
      D.wire([[l, p1], [l, b], [r, b], [r, p1]]);
      if (Math.abs(op.I) > 1e-7) D.flow([[l, p1], [l, p0], [l, top], [r, top], [r, b], [l, b], [l, p1]], charge);
      D.diode(l, p0, l, p1);
      D.resistor(r, p0, r, p1);
      if (!pv) {
        D.source(s, top, 16, { horizontal: true });
        D.text('−', s - 28, top - 12, { size: 16, bold: true, align: 'center', base: 'middle' });
        D.text('+', s + 28, top - 12, { size: 16, bold: true, align: 'center', base: 'middle' });
        D.text(`U_b = ${st.fix(Ub, 1)} V`, s, 80, { size: 13.5, bold: true, align: 'center', col: C.U });
      }
      const UR = pv ? op.U : op.UR;
      D.arrow(124, 186, 124, 256, C.U, 1.8);
      D.text('U', 134, 218, { size: 13.5, bold: true, col: C.U });
      D.text(`${st.fix(op.U, 2)} V`, 134, 238, { size: 13.5, bold: true, col: C.U });
      D.arrow(282, 186, 282, 256, C.U, 1.8);
      D.text('U_R', 292, 218, { size: 13.5, bold: true, col: C.U });
      D.text(`${st.fix(UR, 2)} V`, 292, 238, { size: 13.5, bold: true, col: C.U });
      D.text(st.si(R, 'Ω', 2), 238, 192, { size: 13.5, bold: true, align: 'right' });
    };

    const drawPlot = (pv, op, Iph, R, Ub) => {
      const g = pv ? RANGE.pv : RANGE.diode;
      const m = D.map({ ...PLOT, x0: g.x0, x1: g.x1 });
      D.axes(m, { xt: g.xt, yt: [-100, -80, -60, -40, -20, 0, 20], xf: (v) => st.fix(v, g.dec), yf: (v) => st.fix(v, 0), xl: t({ de: 'Diodenspannung U in V', en: 'diode voltage U in V' }), yl: t({ de: 'Strom I in µA', en: 'current I in µA' }) });
      D.line(m.X(0), m.y, m.X(0), m.y + m.h, C.dim, 1);
      if (pv && op.P > 0) {
        ctx.globalAlpha = 0.2;
        D.rect(m.X(0), m.Y(0), m.X(op.U) - m.X(0), m.Y(op.I * 1e6) - m.Y(0), { fill: C.ok });
        ctx.globalAlpha = 1;
      }
      D.curve(m, (u) => diodeCurrent(u) * 1e6, g.x0, g.x1, C.dim, 2, [6, 4]);
      D.curve(m, (u) => diodeCurrent(u, Iph) * 1e6, g.x0, g.x1, C.i, 2.8);
      const Us = pv ? 0 : Ub;
      D.series(m, [PLOT.y1, PLOT.y0].map((uA) => [-uA * 1e-6 * R - Us, uA]), C.U, 2);
      D.text(pv ? t({ de: 'Quadrant IV', en: 'quadrant IV' }) : t({ de: 'Quadrant III', en: 'quadrant III' }), m.X(pv ? 0.3 : 0) - 8, m.y + m.h - 8, { size: 12.5, col: C.dim, align: 'right', bg: C.panel });
      if (pv && Iph >= 5e-6) {
        const UL = openCircuitVoltage(Iph), IK = shortCircuitCurrent(Iph) * 1e6;
        D.dot(m, UL, 0, C.ink, 4); D.dot(m, 0, IK, C.ink, 4);
        D.text('U_L', m.X(UL) + 9, m.Y(0) + 17, { size: 13.5, bold: true });
        D.text('I_K', m.X(0) - 10, m.Y(IK), { size: 13.5, bold: true, align: 'right', base: 'middle' });
      }
      D.dot(m, op.U, op.I * 1e6, C.bad, 6);
      D.legend([[t({ de: 'dunkel', en: 'dark' }), C.dim], [t({ de: 'beleuchtet', en: 'lit' }), C.i], [t({ de: 'Lastgerade von R', en: 'load line of R' }), C.U]], 372, 398);
      D.text(`${t({ de: 'Arbeitspunkt', en: 'operating point' })}: U = ${st.fix(op.U, 3)} V, I = ${st.fix(op.I * 1e6, 1)} µA`, 372, 424, { size: 13.5, bold: true });
    };

    const drawResult = (pv, op) => {
      const line = (a, y, o = {}) => D.text(t(a), 24, y, { size: 13.5, ...o });
      if (pv) {
        line({ de: 'Die Diode ist selbst die Quelle.', en: 'The diode itself is the source.' }, 372);
        line({ de: `Leistung an R: ${st.fix(op.P * 1e6, 1)} µW`, en: `power in R: ${st.fix(op.P * 1e6, 1)} µW` }, 394, { bold: true });
        line({ de: 'Sie ist die grüne Fläche im Plot.', en: 'It is the green area in the plot.' }, 416, { col: C.dim });
      } else if (op.saturated) {
        line({ de: 'R ist zu groß: Die Quelle reicht nicht.', en: 'R is too large: the supply is not enough.' }, 372, { bold: true, col: C.bad });
        line({ de: 'Mehr Licht ändert U_R kaum noch.', en: 'More light hardly changes U_R any more.' }, 394);
      } else {
        line({ de: 'Der Strom folgt dem Licht.', en: 'The current follows the light.' }, 372);
        line({ de: `Signal: U_R = ${st.fix(op.UR, 2)} V`, en: `signal: U_R = ${st.fix(op.UR, 2)} V` }, 394, { bold: true });
      }
    };

    st.loop((dt) => {
      const pv = mode.value === 'pv', Iph = photoCurrent(ES.value), R = e12(RS.value), Ub = US.value;
      const op = pv ? photovoltaicPoint(Iph, R) : photodiodePoint(Iph, R, Ub);
      photons = (photons + dt * 0.9) % 1;
      charge += -op.I * 1e6 * 0.8 * dt;

      D.clear();
      D.text(t(pv ? { de: 'Solarzelle: ohne Quelle, nur mit Last', en: 'Solar cell: no supply, only a load' } : { de: 'Fotodiode: Quelle in Sperrrichtung', en: 'Photodiode: supply in reverse direction' }), 24, 34, { size: 14, bold: true });
      drawRays(ES.value);
      drawCircuit(pv, op, R, Ub);
      drawPlot(pv, op, Iph, R, Ub);
      drawResult(pv, op);
      st.readout(`$I_{Ph}$ = <span class="i"><b>${st.fix(Iph * 1e6, 0)} µA</b></span> &nbsp;·&nbsp; ${pv ? `$U_L$ = <span class="U">${st.fix(openCircuitVoltage(Iph), 3)} V</span> &nbsp;·&nbsp; $P$ = <b>${st.fix(op.P * 1e6, 1)} µW</b>` : `$U_R = R·|I|$ = <span class="U"><b>${st.fix(op.UR, 2)} V</b></span>`}`);
    });
  },
};

// ---------------------------------------------------------------- s08-barrier
// Regions (760 x 460), belt seen from above:
//   belt x 16..744, y 70..170 · boxes y 92..148 · beam x 300: sender y 34..58, receiver y 182..206, names x 326
//   captions y 40 (x 24) · speed arrow y 197, x 24..84, label x 96
//   plots x 66..480: voltage y 248..322 · digital y 362..412, tick labels y 427, axis title y 443
//   right x 520..744: counter y 256..300, measurement lines y 338..420
const BELT = { x0: 16, x1: 744, y: 70, h: 100, boxY: 92, boxH: 56 };
const BEAM = { x: 300, w: 6 };
const PX_M = 500, GAP_M = 0.25; // px per metre, gap between two boxes
const U_LIT = 4.8, U_DARK = 0.2, U_TH = 2.5, WIN_S = 6;

const barrierAnim = {
  id: 's08-barrier',
  title: { de: 'Lichtschranke zählt und misst Kisten', en: 'A light barrier counts and measures boxes' },
  hint: {
    de: 'Das Band ist von oben gezeichnet. Eine neue Kistenlänge gilt erst für die nächste Kiste, die links hereinkommt.',
    en: 'The belt is drawn from above. A new box length only applies to the next box that enters on the left.',
  },
  height: 460,
  build(st) {
    const { D, C, t } = st;
    const LS = st.slider({ label: { de: 'Kistenlänge', en: 'Box length' }, min: 5, max: 20, step: 1, value: 10, unit: 'cm' });
    let startT = null; // moment the beam was interrupted; null: nothing to time
    const vS = st.slider({ label: { de: 'Bandgeschwindigkeit $v$', en: 'Belt speed $v$' }, min: 0.1, max: 0.5, step: 0.05, value: 0.25, unit: 'm/s', on: () => { startT = null; } });
    let now = 0, count = 0, belt = 0, last = null;
    st.button({ de: 'Zähler auf 0', en: 'Counter to 0' }, () => { count = 0; });
    const volt = new Trace(900), bit = new Trace(900);

    const spawn = (front) => ({ front, len: (LS.value / 100) * PX_M });
    let boxes = [spawn(640), spawn(465), spawn(255), spawn(80)];

    const step = (dt) => {
      const v = vS.value, dx = v * PX_M * dt, before = boxes;
      now += dt;
      belt = (belt + dx) % 40;
      boxes = before.map((b) => ({ ...b, front: b.front + dx })).filter((b) => b.front - b.len < BELT.x1 + 10);
      const tail = Math.min(...boxes.map((b) => b.front - b.len));
      if (tail > BELT.x0 + GAP_M * PX_M) boxes = [...boxes, spawn(tail - GAP_M * PX_M)];
      const crossed = (oldX, newX) => oldX < BEAM.x && newX >= BEAM.x;
      before.forEach((b) => {
        const back = b.front - b.len;
        if (crossed(b.front, b.front + dx)) { count += 1; startT = now - (b.front + dx - BEAM.x) / (v * PX_M); }
        if (crossed(back, back + dx) && startT !== null) {
          const dark = now - (back + dx - BEAM.x) / (v * PX_M) - startT;
          last = { v, dark, len: blockedLength(v, dark) };
          startT = null;
        }
      });
    };

    const drawBelt = (cover) => {
      D.rect(BELT.x0, BELT.y, BELT.x1 - BELT.x0, BELT.h, { fill: C.shade, stroke: C.ink, lw: 1.5 });
      for (let x = BELT.x0 + belt; x < BELT.x1; x += 40) D.line(x, BELT.y + 2, x, BELT.y + BELT.h - 2, C.faint, 1);
      D.line(BEAM.x, 58, BEAM.x, cover > 0 ? BELT.boxY : 182, C.warn, BEAM.w);
      if (cover > 0 && cover < 1) D.line(BEAM.x, BELT.boxY, BEAM.x, 182, C.warn, BEAM.w * (1 - cover));
      boxes.forEach((b) => {
        const a = Math.max(BELT.x0, b.front - b.len), e = Math.min(BELT.x1, b.front);
        if (e - a < 2) return;
        D.rect(a, BELT.boxY, e - a, BELT.boxH, { fill: C.pcb, stroke: C.ink, lw: 2 });
      });
      D.rect(BEAM.x - 18, 34, 36, 24, { fill: C.warn, stroke: C.ink, lw: 2, r: 3 });
      D.rect(BEAM.x - 18, 182, 36, 24, { fill: C.panel, stroke: C.ink, lw: 2, r: 3 });
      D.text(t({ de: 'Sender (LED)', en: 'emitter (LED)' }), 326, 51, { size: 13, bold: true });
      D.text(t({ de: 'Empfänger (Fototransistor)', en: 'receiver (phototransistor)' }), 326, 199, { size: 13, bold: true });
      D.arrow(24, 194, 24 + 120 * vS.value, 194, C.w, 3);
      D.text(`v = ${st.fix(vS.value, 2)} m/s`, 96, 199, { size: 13.5, bold: true, col: C.w });
    };

    const drawPlots = () => {
      const a = D.map({ x: 66, y: 248, w: 414, h: 74, x0: -WIN_S, x1: 0, y0: 0, y1: 5 });
      D.axes(a, { xt: [], yt: [0, 2.5, 5], yf: (v) => st.num(v, 2), yl: t({ de: 'Spannung am Empfänger in V', en: 'voltage at the receiver in V' }) });
      D.hline(a, U_TH, C.bad);
      D.text(t({ de: 'gestrichelt: Schwelle', en: 'dashed: threshold' }), 480, 240, { size: 12.5, align: 'right', col: C.bad });
      const rel = (trace) => trace.pts.map(([x, y]) => [x - now, y]);
      D.series(a, rel(volt), C.U, 2.4);
      const b = D.map({ x: 66, y: 362, w: 414, h: 50, x0: -WIN_S, x1: 0, y0: -0.15, y1: 1.2 });
      D.axes(b, { xt: [-6, -5, -4, -3, -2, -1, 0], yt: [0, 1], xf: (v) => st.fix(v, 0), yf: (v) => st.fix(v, 0), zero: false, xl: t({ de: 'Zeit in s', en: 'time in s' }), yl: t({ de: 'digitaler Ausgang: 1 = Kiste da', en: 'digital output: 1 = box present' }) });
      D.series(b, rel(bit), C.ink, 2.4);
    };

    const drawNumbers = () => {
      D.text(t({ de: 'Zähler', en: 'counter' }), 520, 254, { size: 14, bold: true });
      D.text(st.fix(count, 0), 520, 296, { size: 38, bold: true });
      D.text(t({ de: 'letzte gemessene Kiste', en: 'last measured box' }), 520, 338, { size: 14, bold: true });
      if (!last) { D.text(t({ de: 'noch keine', en: 'none yet' }), 520, 364, { size: 13.5, col: C.dim }); return; }
      D.text(`${t({ de: 'Dunkelzeit', en: 'dark time' })} t = ${st.fix(last.dark, 2)} s`, 520, 364, { size: 14 });
      D.text(`L = v · t = ${st.fix(last.v, 2)} · ${st.fix(last.dark, 2)}`, 520, 390, { size: 14 });
      D.text(`L = ${st.fix(last.len * 100, 1)} cm`, 520, 418, { size: 18, bold: true, col: C.w });
    };

    st.loop((dt) => {
      if (dt > 0) step(dt);
      const cover = boxes.reduce((s, b) => Math.max(s, beamCover(b.front - b.len, b.front, BEAM.x, BEAM.w)), 0);
      const U = U_LIT - (U_LIT - U_DARK) * cover, blocked = U < U_TH ? 1 : 0;
      if (dt > 0) {
        volt.push(now, U);
        if (bit.last && bit.last[1] !== blocked) bit.push(now, bit.last[1]);
        bit.push(now, blocked);
      }
      D.clear();
      D.text(t({ de: 'Blick von oben auf das Band', en: 'the belt seen from above' }), 24, 40, { size: 13.5, bold: true });
      drawBelt(cover);
      drawPlots();
      drawNumbers();
      st.readout(`${t({ de: 'Strahl', en: 'beam' })}: <b>${blocked ? t({ de: 'unterbrochen', en: 'blocked' }) : t({ de: 'frei', en: 'free' })}</b> &nbsp;·&nbsp; ${t({ de: 'Zähler', en: 'counter' })}: <b>${st.fix(count, 0)}</b>${last ? ` &nbsp;·&nbsp; $L = v·t$ = <span class="w"><b>${st.fix(last.len * 100, 1)} cm</b></span>` : ''}`);
    });
  },
};

export default {
  id: 's08',
  blocks: [
    h({ de: 'Licht macht Strom', en: 'Light makes current' }),
    p({
      de: 'Eine Diode besteht aus zwei Halbleiterschichten, p und n. Die Grenze dazwischen heißt <b>pn-Übergang</b>. Trifft dort Licht auf, löst es Elektronen aus ihren Plätzen.',
      en: 'A diode consists of two semiconductor layers, p and n. The boundary between them is the <b>pn junction</b> (pn-Übergang). Light that hits it knocks electrons out of their places.',
    }),
    p({
      de: 'Ein inneres Feld schiebt die freien Ladungen sofort weg. So fließt der <b>Fotostrom</b> $I_{Ph}$ in Ampere. Doppeltes Licht gibt doppelten Fotostrom.',
      en: 'An inner field pushes the freed charges away at once. So the <b>photocurrent</b> (Fotostrom) $I_{Ph}$ flows, in amperes. Twice the light gives twice the photocurrent.',
    }),
    p({
      de: 'Unsere Beispieldiode liefert 0,1 µA pro <b>Lux</b>. Lux (lx) misst, wie hell eine Fläche beleuchtet ist. Ein Schreibtisch hat etwa 500 lx. Das ergibt 50 µA.',
      en: 'Our example diode gives 0.1 µA per <b>lux</b>. Lux (lx) measures how brightly a surface is lit. A desk has about 500 lx. That gives 50 µA.',
    }),
    anim(diodeAnim),
    tryIt({
      de: [
        'Fahr die Beleuchtung von 0 auf 1000 lx. Die orange Kurve rutscht nach unten, die gestrichelte bleibt.',
        'Lies $U_R$ ab: 500 lx geben 0,50 V, 1000 lx geben 1,00 V. Das Signal folgt dem Licht.',
        'Bleib bei 1000 lx und stell $R$ auf 100 kΩ. Die Quelle reicht nicht mehr, das Signal bleibt hängen.',
        'Wechsle zu <b>Solarzelle</b>, 500 lx und 4,7 kΩ. Jetzt liefert die Diode selbst 7,0 µW.',
      ],
      en: [
        'Raise the illuminance from 0 to 1000 lx. The orange curve slides down, the dashed one stays.',
        'Read $U_R$: 500 lx gives 0.50 V, 1000 lx gives 1.00 V. The signal follows the light.',
        'Stay at 1000 lx and set $R$ to 100 kΩ. The supply is no longer enough, and the signal gets stuck.',
        'Change to <b>Solar cell</b>, 500 lx and 4.7 kΩ. Now the diode itself delivers 7.0 µW.',
      ],
    }),

    h({ de: 'Die Kennlinie Stück für Stück', en: 'The curve piece by piece' }),
    p({
      de: 'Zuerst im Dunkeln. $U$ ist die Spannung an der Diode in Durchlassrichtung. $I$ ist der Strom in dieselbe Richtung.',
      en: 'First in the dark. $U$ is the voltage across the diode in forward direction. $I$ is the current in the same direction.',
    }),
    formula('$I = I_s·(exp([[U|n·U_T]]) − 1)$', {
      de: [['I_s', 'Sperrstrom in A: der winzige Strom in Sperrrichtung. Hier 10 nA.'], ['exp( … )', 'die e-Funktion: 2,718 hoch den Inhalt der Klammer. Sie wächst sehr schnell.'], ['n', 'Emissionskoeffizient, ohne Einheit, zwischen 1 und 2. Hier 1.'], ['U_T', 'Temperaturspannung in V. Bei 300 K (27 °C) sind es 25,85 mV.'], ['− 1', 'sorgt dafür, dass bei $U = 0$ kein Strom fließt.']],
      en: [['I_s', 'reverse current (Sperrstrom) in A: the tiny current in reverse direction. Here 10 nA.'], ['exp( … )', 'the exponential function: 2.718 to the power of the bracket. It grows very fast.'], ['n', 'emission coefficient, no unit, between 1 and 2. Here 1.'], ['U_T', 'thermal voltage (Temperaturspannung) in V. At 300 K (27 °C) it is 25.85 mV.'], ['− 1', 'makes sure that no current flows at $U = 0$.']],
    }),
    p({
      de: 'Die Temperaturspannung ist $U_T = k·T/q$. Dabei ist $k = 1,38·10^{-23}$ J/K die Boltzmann-Konstante, $T$ die Temperatur in Kelvin und $q = 1,602·10^{-19}$ C die Ladung eines Elektrons.',
      en: 'The thermal voltage is $U_T = k·T/q$. Here $k = 1.38·10^{-23}$ J/K is the Boltzmann constant, $T$ the temperature in kelvin and $q = 1.602·10^{-19}$ C the charge of an electron.',
    }),
    p({
      de: 'Zahlen bei $U = 0,1$ V: $0,1/0,02585 = 3,868$. Die e-Funktion davon ist 47,8. Also $I = 10·(47,8 − 1) = 468$ nA, rund 0,47 µA.',
      en: 'Numbers at $U = 0.1$ V: $0.1/0.02585 = 3.868$. The exponential function of it is 47.8. So $I = 10·(47.8 − 1) = 468$ nA, about 0.47 µA.',
    }),
    p({
      de: 'Jetzt kommt das Licht. Der Fotostrom fließt in <b>Sperrrichtung</b>, also gegen den Zählpfeil. Darum wird er abgezogen:',
      en: 'Now comes the light. The photocurrent flows in <b>reverse direction</b> (Sperrrichtung), so against the reference arrow. That is why it is subtracted:',
    }),
    formula('$I = I_s·(exp([[U|n·U_T]]) − 1) − I_{Ph}$', {
      de: [['I_{Ph}', 'Fotostrom in A. Er wächst proportional zum Licht.']],
      en: [['I_{Ph}', 'photocurrent in A. It grows in proportion to the light.']],
    }),
    p({
      de: 'In Worten: Die Form der Kurve bleibt gleich. Sie rutscht nur als Ganzes um $I_{Ph}$ nach unten. Bei $U = 0$ und 500 lx fließen also −50 µA.',
      en: 'In words: the shape of the curve stays the same. It only slides down as a whole by $I_{Ph}$. So at $U = 0$ and 500 lx the current is −50 µA.',
    }),

    h({ de: 'Betriebsart 1: Fotodiode zum Messen', en: 'Mode 1: photodiode for measuring' }),
    p({
      de: 'Eine Quelle legt die Diode in <b>Sperrrichtung</b>. $U$ und $I$ sind negativ, das ist der dritte Quadrant (links unten). Die e-Funktion ist dort fast null.',
      en: 'A supply biases the diode in <b>reverse direction</b>. $U$ and $I$ are negative, which is the third quadrant (bottom left). The exponential function is almost zero there.',
    }),
    p({
      de: 'Übrig bleibt $I ≈ −I_{Ph}$. Der Strom hängt nur noch vom Licht ab, und zwar <b>linear</b>. Ein Widerstand macht daraus eine Spannung: $U_R = R·I_{Ph}$.',
      en: 'What remains is $I ≈ −I_{Ph}$. The current now depends only on the light, and it does so <b>linearly</b>. A resistor turns it into a voltage: $U_R = R·I_{Ph}$.',
    }),
    p({
      de: 'Zahlen: 10 kΩ mal 50 µA ergibt 0,5 V. Von 5 V Quelle bleiben 4,5 V in Sperrrichtung an der Diode, also $U = −4,5$ V.',
      en: 'Numbers: 10 kΩ times 50 µA gives 0.5 V. Of the 5 V supply, 4.5 V remain across the diode in reverse direction, so $U = −4.5$ V.',
    }),
    p({
      de: 'Die Diode ist so auch <b>schnell</b>. Die Sperrspannung macht die Zone ohne freie Ladung am Übergang breiter. Dadurch sinkt die Kapazität, und es muss weniger Ladung bewegt werden.',
      en: 'The diode is also <b>fast</b> this way. The reverse voltage widens the zone without free charge at the junction. This lowers the capacitance, so less charge has to be moved.',
    }),
    p({
      de: 'Die <b>Lastgerade</b> im Plot zeigt, welche Paare aus $U$ und $I$ der Widerstand zulässt. Die Kurve zeigt, was die Diode zulässt. Beide gelten nur im Schnittpunkt, dem Arbeitspunkt.',
      en: 'The <b>load line</b> (Lastgerade) in the plot shows which pairs of $U$ and $I$ the resistor allows. The curve shows what the diode allows. Both hold only where they cross, at the operating point.',
    }),

    h({ de: 'Betriebsart 2: Solarzelle', en: 'Mode 2: solar cell' }),
    p({
      de: 'Ohne Quelle treibt das Licht den Strom selbst durch die Last. $U$ ist positiv, $I$ negativ: vierter Quadrant (rechts unten). Hier <b>liefert</b> die Diode Leistung. Sie heißt dann auch Fotoelement.',
      en: 'Without a supply, the light itself drives the current through the load. $U$ is positive, $I$ negative: fourth quadrant (bottom right). Here the diode <b>delivers</b> power. This is photovoltaic mode (Fotoelement).',
    }),
    p({
      de: 'Zwei Grenzfälle beschreiben sie. Im <b>Kurzschluss</b> ist $U = 0$. Dann fließt $I_K = −I_{Ph}$. Im <b>Leerlauf</b> ist nichts angeschlossen, also $I = 0$. Dann misst man die Leerlaufspannung $U_L$.',
      en: 'Two limits describe it. In a <b>short circuit</b> (Kurzschluss) $U = 0$. Then $I_K = −I_{Ph}$ flows. In an <b>open circuit</b> (Leerlauf) nothing is connected, so $I = 0$. Then you measure the open-circuit voltage $U_L$.',
    }),
    p({
      de: 'Wie groß ist $U_L$? Setze $I = 0$ und löse nach der Spannung auf. Der Logarithmus $ln$ macht dabei die e-Funktion rückgängig.',
      en: 'How large is $U_L$? Set $I = 0$ and solve for the voltage. The logarithm $ln$ undoes the exponential function.',
    }),
    steps({
      de: [
        'Start mit $I = 0$: $0 = I_s·(exp([[U_L|n·U_T]]) − 1) − I_{Ph}$.',
        'Auf beiden Seiten $I_{Ph}$ addieren: $I_{Ph} = I_s·(exp([[U_L|n·U_T]]) − 1)$.',
        'Durch $I_s$ teilen: $[[I_{Ph}|I_s]] = exp([[U_L|n·U_T]]) − 1$.',
        'Auf beiden Seiten 1 addieren: $[[I_{Ph}|I_s]] + 1 = exp([[U_L|n·U_T]])$.',
        'Auf beiden Seiten $ln$ nehmen: $ln([[I_{Ph}|I_s]] + 1) = [[U_L|n·U_T]]$.',
        'Mal $n·U_T$: $U_L = n·U_T·ln([[I_{Ph}|I_s]] + 1)$.',
      ],
      en: [
        'Start with $I = 0$: $0 = I_s·(exp([[U_L|n·U_T]]) − 1) − I_{Ph}$.',
        'Add $I_{Ph}$ on both sides: $I_{Ph} = I_s·(exp([[U_L|n·U_T]]) − 1)$.',
        'Divide by $I_s$: $[[I_{Ph}|I_s]] = exp([[U_L|n·U_T]]) − 1$.',
        'Add 1 on both sides: $[[I_{Ph}|I_s]] + 1 = exp([[U_L|n·U_T]])$.',
        'Take $ln$ on both sides: $ln([[I_{Ph}|I_s]] + 1) = [[U_L|n·U_T]]$.',
        'Times $n·U_T$: $U_L = n·U_T·ln([[I_{Ph}|I_s]] + 1)$.',
      ],
    }),
    example({
      title: { de: 'Leerlaufspannung bei 500 lx', en: 'Open-circuit voltage at 500 lx' },
      given: {
        de: ['$I_{Ph} = 50$ µA', '$I_s = 10$ nA $= 0,01$ µA', '$n = 1$', '$U_T = 25,85$ mV'],
        en: ['$I_{Ph} = 50$ µA', '$I_s = 10$ nA $= 0.01$ µA', '$n = 1$', '$U_T = 25.85$ mV'],
      },
      steps: {
        de: ['Teilen: $50/0,01 = 5000$.', 'Eins addieren: 5001.', 'Logarithmus (Taste ln): $ln(5001) = 8,517$.', 'Mal $U_T$: $8,517·25,85 = 220$ mV.'],
        en: ['Divide: $50/0.01 = 5000$.', 'Add one: 5001.', 'Logarithm (key ln): $ln(5001) = 8.517$.', 'Times $U_T$: $8.517·25.85 = 220$ mV.'],
      },
      result: { de: '$U_L = 0,220$ V.', en: '$U_L = 0.220$ V.' },
    }),
    p({
      de: 'Doppeltes Licht verdoppelt $I_K$ auf −100 µA. $U_L$ steigt aber nur um 18 mV. Zum Messen von Licht nimmt man darum den Strom, nicht die Leerlaufspannung.',
      en: 'Twice the light doubles $I_K$ to −100 µA. But $U_L$ rises by only 18 mV. So to measure light, you use the current, not the open-circuit voltage.',
    }),
    p({
      de: 'Leistung ist $P = U·|I|$ in Watt. Im Leerlauf und im Kurzschluss ist sie null. Dazwischen gibt es eine beste Last. Bei 500 lx liegt sie nahe 3,9 kΩ mit 7,3 µW.',
      en: 'Power is $P = U·|I|$ in watts. It is zero in open circuit and in short circuit. In between there is a best load. At 500 lx it is near 3.9 kΩ with 7.3 µW.',
    }),
    table({
      head: { de: ['', 'Fotodiode', 'Solarzelle'], en: ['', 'Photodiode', 'Solar cell'] },
      rows: [
        [{ de: 'Äußere Quelle', en: 'External supply' }, { de: 'ja, in Sperrrichtung', en: 'yes, in reverse direction' }, { de: 'nein', en: 'no' }],
        [{ de: 'Quadrant', en: 'Quadrant' }, 'III', 'IV'],
        [{ de: 'Leistung', en: 'Power' }, { de: 'wird aufgenommen', en: 'is absorbed' }, { de: 'wird geliefert', en: 'is delivered' }],
        [{ de: 'Stärke', en: 'Strength' }, { de: 'linear und schnell', en: 'linear and fast' }, { de: 'braucht keine Versorgung', en: 'needs no supply' }],
        [{ de: 'Einsatz', en: 'Use' }, { de: 'Licht messen, Daten empfangen', en: 'measuring light, receiving data' }, { de: 'Energie gewinnen', en: 'harvesting energy' }],
      ],
    }),

    h({ de: 'Mehr Signal: der Fototransistor', en: 'More signal: the phototransistor' }),
    p({
      de: 'Ein <b>Fototransistor</b> ist eine Fotodiode mit eingebautem Verstärker. Der Fotostrom wirkt als Basisstrom. Am Ausgang fließt ein Vielfaches davon.',
      en: 'A <b>phototransistor</b> (Fototransistor) is a photodiode with a built-in amplifier. The photocurrent acts as the base current. A multiple of it flows at the output.',
    }),
    p({
      de: 'Zahlen: 0,5 µA Fotostrom mal Verstärkung 200 ergibt 0,1 mA. Dafür ist er langsamer und weniger linear als die Fotodiode. Für „hell oder dunkel“ genügt er völlig.',
      en: 'Numbers: 0.5 µA of photocurrent times a gain of 200 gives 0.1 mA. In return it is slower and less linear than the photodiode. For “light or dark” it is perfectly sufficient.',
    }),

    h({ de: 'Die Lichtschranke', en: 'The light barrier' }),
    p({
      de: 'Ein Sender strahlt auf einen Empfänger. Steht etwas im Weg, sinkt die Spannung am Empfänger. Ein Vergleicher prüft die <b>Schwelle</b> und macht daraus 0 oder 1.',
      en: 'An emitter shines at a receiver. If something is in the way, the voltage at the receiver falls. A comparator checks the <b>threshold</b> (Schwelle) and turns it into 0 or 1.',
    }),
    anim(barrierAnim),
    tryIt({
      de: [
        'Verfolge eine Kiste. Sobald sie den Strahl trifft, fällt die Spannung unter die Schwelle. Der Zähler springt um eins.',
        'Verdopple die Geschwindigkeit auf 0,50 m/s. Die Pulse werden halb so lang. Die berechnete Länge bleibt gleich.',
        'Stell die Kistenlänge auf 20 cm. Warte, bis die erste lange Kiste ankommt. Der Puls wird länger.',
      ],
      en: [
        'Follow one box. As soon as it hits the beam, the voltage falls below the threshold. The counter goes up by one.',
        'Double the speed to 0.50 m/s. The pulses become half as long. The calculated length stays the same.',
        'Set the box length to 20 cm. Wait until the first long box arrives. The pulse becomes longer.',
      ],
    }),
    formula('$L = v·t$', {
      de: [['L', 'Länge der Kiste in m.'], ['v', 'Geschwindigkeit des Bandes in m/s.'], ['t', 'Dunkelzeit in s: So lange ist der Strahl unterbrochen.']],
      en: [['L', 'length of the box in m.'], ['v', 'speed of the belt in m/s.'], ['t', 'dark time in s: this is how long the beam is blocked.']],
    }),
    p({
      de: 'Zahlen: 0,25 m/s mal 0,6 s ergibt 0,15 m, also 15 cm.',
      en: 'Numbers: 0.25 m/s times 0.6 s gives 0.15 m, so 15 cm.',
    }),
    p({
      de: 'Ein <b>Optokoppler</b> ist eine winzige Lichtschranke im geschlossenen Gehäuse. Links sitzt eine LED, rechts ein Fototransistor. Das Signal geht als Licht hinüber. So bleiben zwei Stromkreise elektrisch getrennt.',
      en: 'An <b>optocoupler</b> (Optokoppler) is a tiny light barrier in a closed package. On the left is an LED, on the right a phototransistor. The signal crosses as light. So two circuits stay electrically separate.',
    }),
    note({
      de: [
        'Licht erzeugt den Fotostrom $I_{Ph}$. Er schiebt die Diodenkennlinie nach unten.',
        'Fotodiode: Sperrspannung, Quadrant III, Strom linear zum Licht, schnell.',
        'Solarzelle: Quadrant IV, liefert Leistung. $U_L = n·U_T·ln(I_{Ph}/I_s + 1)$ wächst nur langsam.',
      ],
      en: [
        'Light creates the photocurrent $I_{Ph}$. It shifts the diode curve down.',
        'Photodiode: reverse voltage, quadrant III, current linear in the light, fast.',
        'Solar cell: quadrant IV, delivers power. $U_L = n·U_T·ln(I_{Ph}/I_s + 1)$ grows only slowly.',
      ],
    }),
    quiz([
      {
        q: { de: 'Eine Fotodiode in Sperrrichtung liefert 0,1 µA pro Lux. Wie groß ist $U_R$ an 20 kΩ bei 300 lx?', en: 'A reverse-biased photodiode gives 0.1 µA per lux. How large is $U_R$ across 20 kΩ at 300 lx?' },
        answer: 0.6, unit: 'V', decimals: 1,
        why: { de: '300 · 0,1 µA = 30 µA. Mal 20 kΩ ergibt 0,6 V.', en: '300 · 0.1 µA = 30 µA. Times 20 kΩ gives 0.6 V.' },
      },
      {
        q: { de: 'In welchem Quadranten liefert die Diode Leistung?', en: 'In which quadrant does the diode deliver power?' },
        options: {
          de: ['Im dritten: $U$ und $I$ negativ', 'Im vierten: $U$ positiv, $I$ negativ', 'Im ersten: $U$ und $I$ positiv'],
          en: ['In the third: $U$ and $I$ negative', 'In the fourth: $U$ positive, $I$ negative', 'In the first: $U$ and $I$ positive'],
        },
        correct: 1,
        why: { de: 'Haben $U$ und $I$ verschiedene Vorzeichen, gibt das Bauteil Leistung ab.', en: 'If $U$ and $I$ have different signs, the part gives off power.' },
      },
      {
        q: { de: 'Eine Kiste unterbricht den Strahl 0,4 s lang. Das Band läuft mit 0,25 m/s. Wie lang ist die Kiste?', en: 'A box blocks the beam for 0.4 s. The belt runs at 0.25 m/s. How long is the box?' },
        answer: 10, unit: 'cm', decimals: 0,
        why: { de: '0,25 m/s · 0,4 s = 0,1 m = 10 cm.', en: '0.25 m/s · 0.4 s = 0.1 m = 10 cm.' },
      },
      {
        q: { de: 'Das Licht wird doppelt so stark. Was passiert mit $I_K$ und $U_L$?', en: 'The light becomes twice as strong. What happens to $I_K$ and $U_L$?' },
        options: {
          de: ['Beide verdoppeln sich', '$I_K$ verdoppelt sich, $U_L$ steigt nur wenig', '$U_L$ verdoppelt sich, $I_K$ bleibt gleich'],
          en: ['Both double', '$I_K$ doubles, $U_L$ rises only a little', '$U_L$ doubles, $I_K$ stays the same'],
        },
        correct: 1,
        why: { de: 'Der Strom folgt dem Licht direkt. Die Spannung wächst nur mit dem Logarithmus.', en: 'The current follows the light directly. The voltage only grows with the logarithm.' },
      },
    ]),
  ],
};
