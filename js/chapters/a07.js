// A07 — The block diagram: symbols, integrator, building the motor diagram, wiring rules, Ω(s)/U(s).

import { h, p, anim, formula, tryIt, note, steps, example, quiz, table } from '../core/dsl.js';
import { Trace } from '../core/draw.js';
import { EXAMPLE_MOTOR, stepMotor } from '../physics/dcmotor.js';
import { integratorStep, motorSignals } from '../physics/blocks.js';

// ------------------------------------------------------------------ animation 1: the integrator
const INT_SPAN = 12; // seconds shown in the plots
const INT_LIMIT = 5; // the output stops here so that the plot stays readable

const integrator = {
  id: 'a07-integrator',
  title: { de: 'Der Block 1/s: Er sammelt seinen Eingang auf', en: 'The block 1/s: it collects its input' },
  hint: {
    de: 'Echtzeit, keine Zeitlupe: Eine Sekunde ist eine Sekunde. Die Punkte laufen mit dem Pfeil: je schneller, desto größer der Betrag.',
    en: 'Real time, no slow motion: one second is one second. The dots run along the arrow: the faster, the larger the size of the signal.',
  },
  height: 390,
  build(st) {
    const { D, C, t } = st;
    let y = 0, time = 0, above = 0, below = 0, flowX = 0, flowY = 0;
    const trX = new Trace(1000), trY = new Trace(1000);

    const xS = st.slider({ label: { de: 'Eingang $x$', en: 'Input $x$' }, min: -1, max: 1, step: 0.1, value: 0.5 });
    st.button({ de: 'Neu starten bei 0', en: 'Restart from 0' }, () => {
      y = 0; time = 0; above = 0; below = 0; trX.clear(); trY.clear(); st.play();
    }, 'primary');

    // left 24..320:  block row y = 110 (block 130..210), sum of areas y = 216..300, message y = 344
    // right 400..732: input plot y 44..144, output plot y 216..340 (time title at y = 371)
    const sumRow = (yy, sign, value, label, o = {}) => {
      D.text(sign, 28, yy, { size: 15, bold: true });
      D.text(st.fix(value, 2), 96, yy, { size: 15, bold: true, align: 'right', col: o.col });
      D.text(label, 112, yy, { size: 13, col: C.dim });
    };

    st.loop((dt) => {
      const x = xS.value;
      if (dt > 0) {
        const next = integratorStep(y, x, dt, INT_LIMIT);
        const area = next - y;
        if (area > 0) above += area; else below -= area;
        y = next;
        time += dt;
        trX.push(time, x); trY.push(time, y);
      }
      flowX += Math.abs(x) * 60 * dt;
      flowY += (Math.abs(y) / INT_LIMIT) * 60 * dt;
      const stuck = Math.abs(y) >= INT_LIMIT && x * y > 0;

      D.clear();
      // --- the block
      D.text('Integrator', 170, 66, { size: 13, col: C.dim, align: 'center' });
      D.arrow(24, 110, 130, 110, C.ink, 2.2);
      D.flow([[24, 110], [116, 110]], flowX, { col: C.ink, r: 3.4, gap: 23 });
      D.rect(130, 80, 80, 60, { fill: C.panel, stroke: C.ink, lw: 2.2, r: 3 });
      D.text('1/s', 170, 110, { size: 21, bold: true, align: 'center', base: 'middle' });
      D.arrow(210, 110, 320, 110, C.w, 2.2);
      D.flow([[210, 110], [306, 110]], flowY, { col: C.w, r: 3.4, gap: 24 });
      D.text(t({ de: 'Eingang x', en: 'input x' }), 74, 96, { size: 13, align: 'center' });
      D.text(st.fix(x, 1), 74, 136, { size: 16, bold: true, align: 'center' });
      D.text(t({ de: 'Ausgang y', en: 'output y' }), 264, 96, { size: 13, align: 'center' });
      D.text(st.fix(y, 2), 264, 136, { size: 16, bold: true, align: 'center', col: C.w });

      // --- output = area above the zero line minus area below it
      D.text(t({ de: 'Flächen seit dem Neustart', en: 'Areas since the restart' }), 28, 192, { size: 13, bold: true });
      sumRow(220, '+', above, t({ de: 'Fläche über der Nulllinie', en: 'area above the zero line' }));
      sumRow(246, '−', below, t({ de: 'Fläche unter der Nulllinie', en: 'area below the zero line' }));
      D.line(28, 256, 310, 256, C.ink, 1.5);
      sumRow(278, '=', y, t({ de: 'Ausgang y', en: 'output y' }), { col: C.w });
      const msg = stuck ? t({ de: 'Rand der Zeichnung: Ausgang bleibt stehen', en: 'Edge of the drawing: the output stops' })
        : x > 0 ? t({ de: 'Eingang positiv: Ausgang steigt', en: 'Input positive: the output climbs' })
          : x < 0 ? t({ de: 'Eingang negativ: Ausgang fällt', en: 'Input negative: the output falls' })
            : t({ de: 'Eingang null: Ausgang bleibt stehen', en: 'Input zero: the output holds' });
      D.text(msg, 28, 330, { size: 14, bold: true });

      // --- plots
      const x0 = Math.max(0, time - INT_SPAN);
      const mx = D.map({ x: 400, y: 44, w: 332, h: 100, x0, x1: x0 + INT_SPAN, y0: -1.2, y1: 1.2 });
      const my = D.map({ x: 400, y: 216, w: 332, h: 124, x0, x1: x0 + INT_SPAN, y0: -5.5, y1: 5.5 });
      D.axes(mx, { xt: [], yt: [-1, 0, 1], yf: (v) => st.num(v), yl: t({ de: 'Eingang x', en: 'input x' }) });
      D.axes(my, { xt: [], yt: [-5, 0, 5], yf: (v) => st.num(v), yl: t({ de: 'Ausgang y', en: 'output y' }), xl: t({ de: 'Zeit →', en: 'time →' }) });
      const seen = trX.pts.filter(([tx]) => tx >= x0);
      if (seen.length > 1) {
        const first = seen[0][0], last = seen[seen.length - 1][0];
        const outline = [[first, 0], ...seen, [last, 0]].map(([tx, v]) => [mx.X(tx), mx.Y(v)]);
        D.poly(outline, null, 0, { close: true, fill: C.hi });
      }
      D.series(mx, trX.pts, C.ink, 2.4);
      D.series(my, trY.pts, C.w, 2.6);
      D.dot(mx, time, x, C.ink, 4);
      D.dot(my, time, y, C.w, 4);

      st.readout(`${t({ de: 'Eingang', en: 'input' })} $x$ = <b>${st.fix(x, 1)}</b> &nbsp;·&nbsp; <span class="w">${t({ de: 'Ausgang', en: 'output' })} $y$ = <b>${st.fix(y, 2)}</b></span> &nbsp;·&nbsp; ${stuck
        ? t({ de: 'Rand erreicht. Dreh das Vorzeichen um oder starte neu.', en: 'Limit reached. Change the sign or restart.' })
        : t({ de: 'Der Ausgang ist die Fläche unter dem Eingang.', en: 'The output is the area under the input.' })}`);
    });
  },
};

// ------------------------------------------------------------------ animation 2: the motor diagram
const SLOW = 1 / 80; // simulated seconds per real second

// Coordinate grid (760 × 460), nothing else may enter these lanes:
//   y  31  caption (x 20..480) and equation (x 500..740)
//   y  72  lane of the k_e feedback, right to left, joined by verticals at x = 575 and x = 110
//   y 150  electrical row: U 24 → sum 110 → 1/L 205..259 → 1/s 339..393 → I, tap at 470
//   y 206  R feedback, right to left: tap 470 → R 263..317 → up at x = 110
//   y 248  way back of I: down at x = 540, left to x = 40, down to the mechanical row
//   y 330  mechanical row: k_m 66..116 → sum 200 → 1/J 292..342 → 1/s 432..482 → Ω, tap at 575
//          → 1/s 620..670 → Φ 744
//   y 392  C_r feedback, right to left: tap 575 → C_r 360..414 → up at x = 200
//   y 440  legend;  rotor picture: centre (660, 165), radius 38
// Symbol 10 px above its wire, value 17 px below it, both centred in the gap between two parts.
const BLOCKS = [
  { s: 1, x: 205, y: 150, w: 54, text: '1/L' },
  { s: 1, x: 339, y: 150, w: 54, text: '1/s' },
  { s: 2, x: 263, y: 206, w: 54, text: 'R' },
  { s: 3, x: 66, y: 330, w: 50, text: 'k_m' },
  { s: 3, x: 292, y: 330, w: 50, text: '1/J' },
  { s: 3, x: 432, y: 330, w: 50, text: '1/s' },
  { s: 4, x: 360, y: 392, w: 54, text: 'C_r' },
  { s: 5, x: 303, y: 72, w: 54, text: 'k_e' },
  { s: 6, x: 620, y: 330, w: 50, text: '1/s' },
];
const SUMS = [{ s: 1, x: 110, y: 150 }, { s: 3, x: 200, y: 330 }];
const SIGNS = [
  { s: 1, x: 87, y: 143, text: '+' }, { s: 2, x: 122, y: 181, text: '−' }, { s: 5, x: 122, y: 131, text: '−' },
  { s: 3, x: 178, y: 323, text: '+' }, { s: 4, x: 212, y: 361, text: '−' }, { s: 4, x: 212, y: 311, text: '−' },
];
const TAPS = [{ s: 2, x: 470, y: 150, kind: 'i' }, { s: 4, x: 575, y: 330, kind: 'w' }];
// kind = colour key, sig = signal that sets the speed of the dots, label at x = lx
const WIRES = [
  { s: 1, kind: 'U', sig: 'U', pts: [[24, 150], [98, 150]], label: 'U', lx: 54 },
  { s: 1, kind: 'U', sig: 'uL', pts: [[122, 150], [205, 150]], label: 'U_L', lx: 165 },
  { s: 1, kind: 'i', sig: 'dI', pts: [[259, 150], [339, 150]], label: 's·I', lx: 299 },
  { s: 1, kind: 'i', sig: 'i', pts: [[393, 150], [470, 150]], label: 'I', lx: 430, endless: true },
  { s: 2, kind: 'i', sig: 'i', pts: [[470, 150], [470, 206], [317, 206]] },
  { s: 2, kind: 'U', sig: 'uR', pts: [[263, 206], [110, 206], [110, 162]], label: 'R·I', lx: 185 },
  { s: 3, kind: 'i', sig: 'i', pts: [[470, 150], [540, 150], [540, 248], [40, 248], [40, 330], [66, 330]] },
  { s: 3, kind: 'M', sig: 'mM', pts: [[116, 330], [188, 330]], label: 'M_M', lx: 147 },
  { s: 3, kind: 'M', sig: 'mB', pts: [[212, 330], [292, 330]], label: 'M_B', lx: 252 },
  { s: 3, kind: 'w', sig: 'dW', pts: [[342, 330], [432, 330]], label: 's·Ω', lx: 385 },
  { s: 3, kind: 'w', sig: 'w', pts: [[482, 330], [575, 330]], label: 'Ω', lx: 527, endless: true },
  { s: 4, kind: 'w', sig: 'w', pts: [[575, 330], [575, 392], [414, 392]] },
  { s: 4, kind: 'M', sig: 'mF', pts: [[360, 392], [200, 392], [200, 342]], label: 'C_r·Ω', lx: 282 },
  { s: 4, kind: 'M', sig: 'Ml', pts: [[200, 270], [200, 318]] },
  { s: 5, kind: 'w', sig: 'w', pts: [[575, 330], [575, 72], [357, 72]] },
  { s: 5, kind: 'U', sig: 'uI', pts: [[303, 72], [110, 72], [110, 138]], label: 'k_e·Ω', lx: 210 },
  { s: 6, kind: 'w', sig: 'w', pts: [[575, 330], [620, 330]] },
  { s: 6, kind: 'w', sig: 'phi', pts: [[670, 330], [744, 330]], label: 'Φ', lx: 706 },
];

// equation pieces: [text, step in which the piece appears]
const EQ_EL = [['s·I = (1/L)·(U', 1], [' − R·I', 2], [' − k_e·Ω', 5], [')', 1]];
const EQ_ME = [['s·Ω = (1/J)·(k_m·I', 3], [' − C_r·Ω', 4], [' − M_L', 4], [')', 3]];
const EQ_PHI = [['s·Φ = Ω', 6]];
const CAPTIONS = [
  { eq: EQ_EL, text: { de: 'Elektrischer Teil: Spannung wird zu Strom', en: 'Electrical part: voltage becomes current' } },
  { eq: EQ_EL, text: { de: 'Rückführung R·I: R nimmt Spannung weg', en: 'Feedback R·I: R takes away voltage' } },
  { eq: EQ_ME, text: { de: 'Mechanischer Teil: Strom wird zu Drehzahl', en: 'Mechanical part: current becomes speed' } },
  { eq: EQ_ME, text: { de: 'Reibung C_r·Ω und Last M_L bremsen', en: 'Friction C_r·Ω and load M_L slow it down' } },
  { eq: EQ_EL, text: { de: 'Die Gegenspannung k_e·Ω wirkt zurück', en: 'The back-EMF k_e·Ω acts back on the input' } },
  { eq: EQ_PHI, text: { de: 'Noch ein Integrator: Drehzahl wird zu Winkel', en: 'One more integrator: speed becomes angle' } },
];
const STEPS = CAPTIONS.length;

// full scale of every signal for the speed of the dots
const FULL = { U: 12, uL: 12, uR: 12, uI: 12, i: 2.4, dI: 30000, mM: 0.0576, mB: 0.0576, mF: 0.0576, Ml: 0.0576, w: 487, dW: 19200, phi: 100 };

const buildDiagram = {
  id: 'a07-build',
  title: { de: 'Das Blockschaltbild des Motors in sechs Schritten', en: 'The block diagram of the motor in six steps' },
  hint: {
    de: 'Zeitlupe, 80-mal langsamer. Es rechnet immer der ganze Motor, auch die blassen Teile. Schnelle Punkte bedeuten einen großen Betrag.',
    en: 'Slow motion, 80 times slower. The whole motor is always computed, including the faint parts. Fast dots mean a large size.',
  },
  height: 460,
  build(st) {
    const { D, C, t } = st;
    const P = EXAMPLE_MOTOR;
    const START = { i: 0, w: 0, phi: 0 };
    let state = START;
    let phase = WIRES.map(() => 0);

    const stepS = st.slider({ label: { de: 'Schritt', en: 'Step' }, min: 1, max: STEPS, step: 1, value: 1 });
    const go = (d) => () => stepS.set(Math.min(STEPS, Math.max(1, stepS.value + d)));
    st.button({ de: '◀ Zurück', en: '◀ Back' }, go(-1));
    st.button({ de: 'Weiter ▶', en: 'Next ▶' }, go(1), 'primary');
    const uS = st.slider({ label: { de: 'Spannung $U$', en: 'Voltage $U$' }, min: 0, max: 12, step: 0.5, value: 12, unit: 'V' });
    const mS = st.slider({ label: { de: 'Lastmoment $M_L$', en: 'Load torque $M_L$' }, min: 0, max: 40, step: 1, value: 0, unit: 'mNm' });
    st.button({ de: 'Neu einschalten', en: 'Switch on again' }, () => { state = START; st.play(); });

    // rounding residue far below the display resolution is shown as zero
    const si = (v, unit, eps) => st.si(Math.abs(v) < eps ? 0 : v, unit);
    const FORMAT = {
      U: (v) => si(v, 'V', 1e-3), uL: (v) => si(v, 'V', 1e-3), uR: (v) => si(v, 'V', 1e-3), uI: (v) => si(v, 'V', 1e-3),
      i: (v) => si(v, 'A', 1e-4), dI: (v) => si(v, 'A/s', 2.5),
      mM: (v) => si(v, 'Nm', 1e-5), mB: (v) => si(v, 'Nm', 1e-5), mF: (v) => si(v, 'Nm', 1e-5), Ml: (v) => si(v, 'Nm', 1e-5),
      w: (v) => `${st.fix(v, 0)} rad/s`, dW: (v) => si(v, 'rad/s²', 3.4), phi: (v) => `${st.fix(v, 0)} rad`,
    };

    const drawWire = (wire, k, step, sig) => {
      const on = wire.s <= step;
      const col = on ? C[wire.kind] : C.faint;
      const n = wire.pts.length;
      const [ax, ay] = wire.pts[n - 2], [bx, by] = wire.pts[n - 1];
      if (n > 2) D.wire(wire.pts.slice(0, n - 1), col, on ? 2.2 : 1.4);
      // I and Ω end at a tap; they get an arrow head only while nothing continues from there
      if (wire.endless && step !== wire.s) D.line(ax, ay, bx, by, col, on ? 2.2 : 1.4);
      else D.arrow(ax, ay, bx, by, col, on ? 2.2 : 1.4);
      if (!on) return;
      D.flow(wire.pts, phase[k], { col, r: 3.2, gap: 25 });
      if (!wire.label) return;
      const ly = wire.pts[0][1];
      D.text(wire.label, wire.lx, ly - 10, { size: 14, bold: true, align: 'center', col });
      D.text(FORMAT[wire.sig](sig[wire.sig]), wire.lx, ly + 17, { size: 12, align: 'center' });
    };

    const drawParts = (step) => {
      BLOCKS.forEach((b) => {
        const on = b.s <= step;
        D.rect(b.x, b.y - 17, b.w, 34, { fill: C.panel, r: 3 });
        D.rect(b.x, b.y - 17, b.w, 34, { fill: b.s === step ? C.hi : null, stroke: on ? C.ink : C.faint, lw: on ? 2 : 1.4, r: 3 });
        D.text(b.text, b.x + b.w / 2, b.y, { size: 15, bold: true, align: 'center', base: 'middle', col: on ? C.ink : C.faint });
      });
      SUMS.forEach((c) => {
        const on = c.s <= step;
        D.circle(c.x, c.y, 12, { fill: C.panel });
        D.circle(c.x, c.y, 12, { fill: c.s === step ? C.hi : null, stroke: on ? C.ink : C.faint, lw: on ? 2 : 1.4 });
      });
      SIGNS.forEach((g) => D.text(g.text, g.x, g.y, { size: 15, bold: true, align: 'center', col: g.s <= step ? C.ink : C.faint }));
      TAPS.forEach((n) => D.node(n.x, n.y, n.s <= step ? C[n.kind] : C.faint));
    };

    const drawCaption = (step) => {
      const cap = CAPTIONS[step - 1];
      D.circle(32, 26, 12, { fill: C.ink });
      D.text(String(step), 32, 26, { size: 14, bold: true, align: 'center', base: 'middle', col: C.paper });
      D.text(t(cap.text), 54, 31, { size: 14, bold: true });
      const firstOfEq = cap.eq[0][1] === step;
      let x = 500;
      cap.eq.forEach(([text, s]) => {
        const isNew = s === step;
        x += D.text(text, x, 31, { size: 14, bold: isNew, col: s <= step ? C.ink : C.faint, bg: isNew && !firstOfEq ? C.hi : null });
      });
    };

    const drawRotor = () => {
      const cx = 660, cy = 165, r = 38;
      D.circle(cx, cy, r, { fill: C.panel, stroke: C.ink, lw: 2 });
      D.line(cx, cy, cx + (r - 5) * Math.cos(state.phi), cy + (r - 5) * Math.sin(state.phi), C.w, 4);
      D.circle(cx, cy, 5, { fill: C.ink });
      D.text(t({ de: 'Rotor, Winkel φ', en: 'rotor, angle φ' }), cx, 224, { size: 12.5, col: C.dim, align: 'center' });
    };

    const minusTerm = (v, dec) => (v < 0 ? `− (${st.fix(v, dec)})` : `− ${st.fix(v, dec)}`);

    st.loop((dt) => {
      const step = stepS.value;
      const input = { U: uS.value, Ml: mS.value / 1000 };
      state = stepMotor(state, input, P, dt * SLOW);
      const sig = { ...motorSignals(state, input, P), ...input, ...state };
      phase = phase.map((v, k) => v + Math.min(1, Math.abs(sig[WIRES[k].sig]) / FULL[WIRES[k].sig]) * 60 * dt);

      D.clear();
      drawCaption(step);
      // faint wires first, so that they never cover a revealed one
      WIRES.forEach((wire, k) => { if (wire.s > step) drawWire(wire, k, step, sig); });
      WIRES.forEach((wire, k) => { if (wire.s <= step) drawWire(wire, k, step, sig); });
      drawParts(step);
      if (step >= 3) D.text('I', 400, 240, { size: 14, bold: true, align: 'center', col: C.i });
      if (step >= 4) {
        D.text('M_L', 214, 285, { size: 14, bold: true, col: C.M });
        D.text(FORMAT.Ml(input.Ml), 246, 285, { size: 12 });
      }
      D.text(t({ de: 'elektrisch', en: 'electrical' }), 24, 112, { size: 12.5, col: C.dim });
      D.text(t({ de: 'mechanisch', en: 'mechanical' }), 24, 376, { size: 12.5, col: C.dim });
      drawRotor();
      D.legend([
        [t({ de: 'Spannung', en: 'voltage' }), C.U], [t({ de: 'Strom', en: 'current' }), C.i],
        [t({ de: 'Drehmoment', en: 'torque' }), C.M], [t({ de: 'Drehzahl, Winkel', en: 'speed, angle' }), C.w],
      ], 24, 440);
      D.text(t({ de: 'blass = kommt noch', en: 'faint = comes later' }), 744, 440, { size: 12, col: C.dim, align: 'right' });

      const mNm = (v) => v * 1000;
      st.readout(`<span class="U">$U_L$ = $U − R·I − k_e·Ω$ = ${st.fix(input.U, 2)} ${minusTerm(sig.uR, 2)} ${minusTerm(sig.uI, 2)} = <b>${st.fix(sig.uL, 2)} V</b></span> &nbsp;·&nbsp; <span class="M">$M_B$ = $k_m·I − C_r·Ω − M_L$ = ${st.fix(mNm(sig.mM), 1)} ${minusTerm(mNm(sig.mF), 1)} ${minusTerm(mS.value, 1)} = <b>${st.fix(mNm(sig.mB), 1)} mNm</b></span>`);
    });
  },
};

// ------------------------------------------------------------------ the sheet
export default {
  id: 'a07',
  blocks: [
    h({ de: 'Vier Zeichen genügen', en: 'Four symbols are enough' }),
    p({
      de: 'Ein <b>Blockschaltbild</b> ist eine gezeichnete Gleichung. Pfeile tragen Größen, zum Beispiel einen Strom. Kästen rechnen mit diesen Größen.',
      en: 'A <b>block diagram</b> (Blockschaltbild) is a drawn equation. Arrows carry quantities, a current for example. Boxes calculate with these quantities.',
    }),
    table({
      head: { de: ['Zeichen', 'Name', 'Was es tut'], en: ['Symbol', 'Name', 'What it does'] },
      rows: [
        ['<b>→</b>', { de: 'Pfeil', en: 'Arrow' }, { de: 'Er trägt ein Signal. Ein Signal ist eine Größe, die sich mit der Zeit ändern kann.', en: 'It carries a signal. A signal is a quantity that can change with time.' }],
        ['<b>○</b> &nbsp;+ −', { de: 'Summierer', en: 'Summing point (Summierer)' }, { de: 'Er addiert die Pfeile mit +. Er zieht die Pfeile mit − ab.', en: 'It adds the arrows marked +. It subtracts the arrows marked −.' }],
        ['<b>[ R ]</b>', { de: 'Verstärker (P-Glied)', en: 'Gain block (P-Glied)' }, { de: 'Er multipliziert mit einer festen Zahl, hier mit R.', en: 'It multiplies by a fixed number, here by R.' }],
        ['<b>[ 1/s ]</b>', { de: 'Integrator (I-Glied)', en: 'Integrator (I-Glied)' }, { de: 'Er sammelt seinen Eingang über die Zeit auf.', en: 'It collects its input over time.' }],
      ],
    }),
    anim(integrator),
    tryIt({
      de: [
        'Stell den Eingang auf 1 und starte neu. Nach 3 Sekunden steht der Ausgang bei 3.',
        'Schieb den Eingang auf 0. Der Ausgang fällt <b>nicht</b> auf null. Er bleibt stehen, denn er hat ein Gedächtnis.',
        'Mach den Eingang negativ. Erst jetzt geht der Ausgang wieder nach unten.',
      ],
      en: [
        'Set the input to 1 and restart. After 3 seconds the output is at 3.',
        'Move the input to 0. The output does <b>not</b> drop to zero. It holds, because it has a memory.',
        'Make the input negative. Only now does the output go down again.',
      ],
    }),

    h({ de: 'Laplace: Ableiten heißt „mal s“', en: 'Laplace: a derivative becomes “times s”' }),
    p({
      de: 'Die Laplace-Transformation macht aus $[[d|dt]]$ ein einfaches „mal $s$“. Umgekehrt heißt „durch $s$“: integrieren. Darum steht $1/s$ im Integrator.',
      en: 'The Laplace transform turns $[[d|dt]]$ into a simple “times $s$”. The other way round, “divided by $s$” means integrating. That is why the integrator carries $1/s$.',
    }),
    formula('$[[di|dt]]   →   s·I(s)$', {
      de: [['di/dt', 'Änderung des Stroms pro Sekunde, in A/s.'], ['s', 'Laplace-Variable, ein Rechenzeichen für „ableiten“; Einheit: 1 pro Sekunde.'], ['I(s)', 'derselbe Strom nach der Transformation, darum groß geschrieben.'], ['→', 'wird zu; gilt, wenn der Strom bei null startet.']],
      en: [['di/dt', 'change of the current per second, in A/s.'], ['s', 'Laplace variable, a symbol for “take the derivative”; unit: 1 per second.'], ['I(s)', 'the same current after the transform, therefore a capital letter.'], ['→', 'becomes; valid when the current starts at zero.']],
    }),
    p({
      de: 'Große Buchstaben zeigen: Dieses Signal ist transformiert. Das „(s)“ dahinter lassen wir oft weg.',
      en: 'Capital letters show: this signal has been transformed. We often leave out the “(s)” behind them.',
    }),
    table({
      head: { de: ['Größe', 'Zeit', 'Laplace', 'Einheit vor der Transformation'], en: ['Quantity', 'Time', 'Laplace', 'Unit before the transform'] },
      rows: [
        [{ de: 'Klemmenspannung', en: 'Terminal voltage' }, '$u(t)$', '$U(s)$', 'V'],
        [{ de: 'Strom', en: 'Current' }, '$i(t)$', '$I(s)$', 'A'],
        [{ de: 'Drehzahl (Winkelgeschwindigkeit)', en: 'Speed (angular velocity)' }, '$ω(t)$', '$Ω(s)$', 'rad/s'],
        [{ de: 'Drehwinkel', en: 'Angle of rotation' }, '$φ(t)$', '$Φ(s)$', 'rad'],
      ],
    }),

    h({ de: 'Das Rezept: von der Gleichung zum Bild', en: 'The recipe: from the equation to the picture' }),
    p({
      de: 'Eine <b>Speichergröße</b> kann nicht springen. Der Motor hat zwei wichtige: den Strom in $L$ und die Drehzahl von $J$. Jede Speichergröße bekommt einen Integrator.',
      en: 'A <b>storage quantity</b> cannot jump. The motor has two important ones: the current in $L$ and the speed of $J$. Each storage quantity gets one integrator.',
    }),
    steps({
      de: [
        'Nimm <b>eine</b> Gleichung.',
        'Löse sie nach der Ableitung der Speichergröße auf, also nach $s·I$ oder $s·Ω$.',
        'Die Klammer wird zum <b>Summierer</b>. Die Vorzeichen übernimmst du.',
        'Der Faktor vor der Klammer wird zum <b>Verstärker</b>.',
        'Dahinter kommt der <b>Integrator</b> $1/s$. Er liefert die Größe selbst.',
        'Manche Signale in der Klammer entstehen erst weiter rechts. Führe sie von dort <b>zurück</b>.',
      ],
      en: [
        'Take <b>one</b> equation.',
        'Solve it for the derivative of the storage quantity, so for $s·I$ or $s·Ω$.',
        'The bracket becomes a <b>summing point</b>. You keep the signs.',
        'The factor in front of the bracket becomes a <b>gain</b>.',
        'After it comes the <b>integrator</b> $1/s$. It delivers the quantity itself.',
        'Some signals in the bracket only appear further right. Feed them <b>back</b> from there.',
      ],
    }),

    h({ de: 'Gleichung 1 umstellen: der Strom', en: 'Rearranging equation 1: the current' }),
    p({
      de: 'Wir starten mit der Masche des Motors. Ziel: $s·I$ steht allein. Pro Zeile ändert sich nur eine Sache.',
      en: 'We start with the voltage loop of the motor. Goal: $s·I$ stands alone. Only one thing changes per line.',
    }),
    steps({
      de: [
        'Start: $U = R·i + L·[[di|dt]] + k_e·ω$.',
        'Laplace, aus $[[d|dt]]$ wird „mal $s$“: $U = R·I + L·s·I + k_e·Ω$.',
        'Auf beiden Seiten $R·I$ abziehen: $U − R·I = L·s·I + k_e·Ω$.',
        'Auf beiden Seiten $k_e·Ω$ abziehen: $U − R·I − k_e·Ω = L·s·I$.',
        'Beide Seiten durch $L$ teilen: $[[1|L]]·(U − R·I − k_e·Ω) = s·I$.',
        'Seiten tauschen. Fertig.',
      ],
      en: [
        'Start: $U = R·i + L·[[di|dt]] + k_e·ω$.',
        'Laplace, $[[d|dt]]$ becomes “times $s$”: $U = R·I + L·s·I + k_e·Ω$.',
        'Subtract $R·I$ on both sides: $U − R·I = L·s·I + k_e·Ω$.',
        'Subtract $k_e·Ω$ on both sides: $U − R·I − k_e·Ω = L·s·I$.',
        'Divide both sides by $L$: $[[1|L]]·(U − R·I − k_e·Ω) = s·I$.',
        'Swap the sides. Done.',
      ],
    }),
    formula('$s·I = [[1|L]]·(U − R·I − k_e·Ω)$', {
      de: [['s·I', 'Änderung des Stroms, in A/s.'], ['L', 'Induktivität der Wicklung in H (Henry).'], ['1/L', 'Verstärker: Eine kleine Induktivität lässt den Strom schnell steigen.'], ['U', 'Klemmenspannung in V, der Eingang.'], ['R·I', 'Spannung am Wicklungswiderstand $R$ (in Ω), in V.'], ['k_e·Ω', 'Gegenspannung durch die Drehung, in V; $k_e$ ist die Generatorkonstante in V·s.'], ['(…)', 'der Summierer; sein Ergebnis ist $U_L$, die Spannung an der Induktivität.']],
      en: [['s·I', 'change of the current, in A/s.'], ['L', 'inductance of the winding in H (henry).'], ['1/L', 'gain: a small inductance lets the current rise quickly.'], ['U', 'terminal voltage in V, the input.'], ['R·I', 'voltage across the winding resistance $R$ (in Ω), in V.'], ['k_e·Ω', 'back-EMF (Gegenspannung) caused by the rotation, in V; $k_e$ is the generator constant in V·s.'], ['(…)', 'the summing point; its result is $U_L$, the voltage across the inductance.']],
    }),
    p({
      de: 'In Worten: Von $U$ geht erst weg, was $R$ und die Drehung brauchen. Nur der Rest verändert den Strom.',
      en: 'In words: $R$ and the rotation first take their share of $U$. Only the rest changes the current.',
    }),

    h({ de: 'Gleichung 2 umstellen: die Drehzahl', en: 'Rearranging equation 2: the speed' }),
    steps({
      de: [
        'Start: $J·[[dω|dt]] = k_m·i − C_r·ω − M_L$.',
        'Laplace: $J·s·Ω = k_m·I − C_r·Ω − M_L$.',
        'Beide Seiten durch $J$ teilen: $s·Ω = [[1|J]]·(k_m·I − C_r·Ω − M_L)$.',
      ],
      en: [
        'Start: $J·[[dω|dt]] = k_m·i − C_r·ω − M_L$.',
        'Laplace: $J·s·Ω = k_m·I − C_r·Ω − M_L$.',
        'Divide both sides by $J$: $s·Ω = [[1|J]]·(k_m·I − C_r·Ω − M_L)$.',
      ],
    }),
    formula('$s·Ω = [[1|J]]·(k_m·I − C_r·Ω − M_L)$', {
      de: [['s·Ω', 'Änderung der Drehzahl, also die Winkelbeschleunigung in rad/s².'], ['J', 'Trägheitsmoment des Rotors in kg·m².'], ['1/J', 'Verstärker: Ein leichter Rotor beschleunigt schnell.'], ['k_m·I', 'Motormoment $M_M$ in N·m; $k_m$ ist die Drehmomentkonstante in N·m/A.'], ['C_r·Ω', 'Reibmoment in N·m; $C_r$ ist die Reibkonstante in N·m·s.'], ['M_L', 'Lastmoment in N·m, der zweite Eingang.'], ['(…)', 'der Summierer; sein Ergebnis ist $M_B$, das Moment zum Beschleunigen.']],
      en: [['s·Ω', 'change of the speed, so the angular acceleration in rad/s².'], ['J', 'moment of inertia of the rotor in kg·m².'], ['1/J', 'gain: a light rotor accelerates quickly.'], ['k_m·I', 'motor torque $M_M$ in N·m; $k_m$ is the torque constant in N·m/A.'], ['C_r·Ω', 'friction torque in N·m; $C_r$ is the friction constant in N·m·s.'], ['M_L', 'load torque in N·m, the second input.'], ['(…)', 'the summing point; its result is $M_B$, the torque left for acceleration.']],
    }),
    p({
      de: 'In Worten: Reibung und Last nehmen einen Teil des Motormoments weg. Nur der Rest beschleunigt den Rotor.',
      en: 'In words: friction and load take away part of the motor torque. Only the rest accelerates the rotor.',
    }),
    formula('$s·Φ = Ω$', {
      de: [['Φ', 'Drehwinkel in rad.'], ['Ω', 'Drehzahl in rad/s; ein Integrator $1/s$ macht daraus den Winkel.']],
      en: [['Φ', 'angle of rotation in rad.'], ['Ω', 'speed in rad/s; one integrator $1/s$ turns it into the angle.']],
    }),

    h({ de: 'Jetzt wächst das Bild', en: 'Now the picture grows' }),
    anim(buildDiagram),
    tryIt({
      de: [
        'Geh mit <b>Weiter</b> durch alle sechs Schritte. Lies oben mit, welches Stück der Gleichung neu ist.',
        'Bleib bei Schritt 5 und drück <b>Neu einschalten</b>. Der Strom $I$ springt hoch. Dann wächst $k_e·Ω$ und der Strom sinkt.',
        'Warte, bis die Drehzahl steht. Beide Summierer liefern jetzt null. Darum halten die Integratoren ihren Wert.',
        'Stell $M_L$ auf 20 mNm. Am Ende steigt $I$ von 61 mA auf 873 mA. Die Drehzahl sinkt von 487 auf 318 rad/s.',
      ],
      en: [
        'Go through all six steps with <b>Next</b>. Read at the top which piece of the equation is new.',
        'Stay at step 5 and press <b>Switch on again</b>. The current $I$ jumps up. Then $k_e·Ω$ grows and the current falls.',
        'Wait until the speed is steady. Both summing points now deliver zero. That is why the integrators hold their value.',
        'Set $M_L$ to 20 mNm. In the end $I$ rises from 61 mA to 873 mA. The speed drops from 487 to 318 rad/s.',
      ],
    }),

    h({ de: 'Drei Regeln zum Zusammenfassen', en: 'Three rules for combining blocks' }),
    p({
      de: 'Jeder Block hat eine <b>Übertragungsfunktion</b> $G$. Das ist Ausgang geteilt durch Eingang. Mehrere Blöcke lassen sich zu einem einzigen zusammenfassen.',
      en: 'Every block has a <b>transfer function</b> (Übertragungsfunktion) $G$. That is output divided by input. Several blocks can be combined into a single one.',
    }),
    table({
      head: { de: ['Schaltung', 'So sieht es aus', 'Ergebnis', 'Mit Zahlen'], en: ['Wiring', 'What it looks like', 'Result', 'With numbers'] },
      rows: [
        [{ de: 'Reihe', en: 'Series' }, { de: 'ein Block nach dem anderen', en: 'one block after the other' }, '$G_1·G_2$', '$4·5 = 20$'],
        [{ de: 'Parallel', en: 'Parallel' }, { de: 'gleicher Eingang, Ausgänge addiert', en: 'same input, outputs added' }, '$G_1 + G_2$', '$4 + 5 = 9$'],
        [{ de: 'Rückführung', en: 'Feedback' }, { de: 'Ausgang geht durch $H$ zurück und wird abgezogen', en: 'output goes back through $H$ and is subtracted' }, '$[[G|1 + G·H]]$', { de: '$[[40|1 + 40·0,1]] = 8$', en: '$[[40|1 + 40·0.1]] = 8$' }],
      ],
    }),
    formula('$[[Y|X]] = [[G|1 + G·H]]$', {
      de: [['X', 'Eingang der ganzen Schleife.'], ['Y', 'Ausgang der ganzen Schleife.'], ['G', 'Block im Vorwärtsweg, von links nach rechts.'], ['H', 'Block im Rückweg, von rechts nach links.'], ['G·H', 'einmal rundherum: beide Blöcke in Reihe.']],
      en: [['X', 'input of the whole loop.'], ['Y', 'output of the whole loop.'], ['G', 'block in the forward path, left to right.'], ['H', 'block in the feedback path, right to left.'], ['G·H', 'once around the loop: both blocks in series.']],
    }),
    p({
      de: 'Woher kommt diese Regel? Hinter dem Summierer liegt das Signal $E = X − H·Y$. Der Block $G$ macht daraus $Y = G·E$.',
      en: 'Where does this rule come from? After the summing point the signal is $E = X − H·Y$. The block $G$ turns it into $Y = G·E$.',
    }),
    steps({
      de: [
        '$E$ einsetzen: $Y = G·(X − H·Y)$.',
        'Klammer auflösen: $Y = G·X − G·H·Y$.',
        'Auf beiden Seiten $G·H·Y$ addieren: $Y + G·H·Y = G·X$.',
        'Links $Y$ ausklammern: $Y·(1 + G·H) = G·X$.',
        'Durch $X$ und durch die Klammer teilen: $[[Y|X]] = [[G|1 + G·H]]$.',
      ],
      en: [
        'Insert $E$: $Y = G·(X − H·Y)$.',
        'Multiply out the bracket: $Y = G·X − G·H·Y$.',
        'Add $G·H·Y$ on both sides: $Y + G·H·Y = G·X$.',
        'Factor out $Y$ on the left: $Y·(1 + G·H) = G·X$.',
        'Divide by $X$ and by the bracket: $[[Y|X]] = [[G|1 + G·H]]$.',
      ],
    }),
    example({
      title: { de: 'Eine Schleife zusammenfassen', en: 'Reducing a feedback loop' },
      given: {
        de: ['Vorwärtsweg $G = 40$', 'Rückweg $H = 0,1$', 'Vorzeichen am Summierer: minus'],
        en: ['forward path $G = 40$', 'feedback path $H = 0.1$', 'sign at the summing point: minus'],
      },
      steps: {
        de: [
          'Einmal rundherum: $G·H = 40·0,1 = 4$.',
          'Nenner: $1 + 4 = 5$.',
          'Teilen: $40/5 = 8$.',
          'Probe mit $X = 1$: Dann ist $Y = 8$. Zurück kommen $0,1·8 = 0,8$.',
          'Der Summierer liefert $1 − 0,8 = 0,2$. Und $40·0,2 = 8$. Passt.',
        ],
        en: [
          'Once around the loop: $G·H = 40·0.1 = 4$.',
          'Denominator: $1 + 4 = 5$.',
          'Divide: $40/5 = 8$.',
          'Check with $X = 1$: then $Y = 8$. Coming back: $0.1·8 = 0.8$.',
          'The summing point delivers $1 − 0.8 = 0.2$. And $40·0.2 = 8$. It fits.',
        ],
      },
      result: { de: 'Die ganze Schleife wirkt wie ein Block mit dem Faktor 8.', en: 'The whole loop acts like one block with the factor 8.' },
    }),

    h({ de: 'Vom Bild zur Übertragungsfunktion', en: 'From the picture to the transfer function' }),
    p({
      de: 'Gesucht ist $Ω(s)/U(s)$: Wie viel Drehzahl kommt pro Volt heraus? Die Last lassen wir weg, also $M_L = 0$. Wir arbeiten von innen nach außen.',
      en: 'We want $Ω(s)/U(s)$: how much speed comes out per volt? We leave out the load, so $M_L = 0$. We work from the inside to the outside.',
    }),
    p({
      de: '<b>Teil 1: die Schleife mit $R$.</b> Der erste Summierer zieht zwei Signale ab. Das geht auch nacheinander: erst $k_e·Ω$, dann $R·I$.',
      en: '<b>Part 1: the loop with $R$.</b> The first summing point subtracts two signals. You may do that one after the other: first $k_e·Ω$, then $R·I$.',
    }),
    steps({
      de: [
        'Vorwärts liegen $1/L$ und $1/s$ in Reihe: $G = [[1|s·L]]$.',
        'Zurück geht es durch $R$: $H = R$.',
        'Zähler der Regel: $G = [[1|s·L]]$. Nenner der Regel: $1 + G·H = 1 + [[R|s·L]]$.',
        'Zähler mal $s·L$ ergibt $1$. Nenner mal $s·L$ ergibt $s·L + R$.',
        'Elektrischer Teil: $[[1|s·L + R]]$. Hinein geht $U − k_e·Ω$, heraus kommt $I$.',
      ],
      en: [
        'Forward, $1/L$ and $1/s$ are in series: $G = [[1|s·L]]$.',
        'The way back goes through $R$: $H = R$.',
        'Numerator of the rule: $G = [[1|s·L]]$. Denominator of the rule: $1 + G·H = 1 + [[R|s·L]]$.',
        'Numerator times $s·L$ gives $1$. Denominator times $s·L$ gives $s·L + R$.',
        'Electrical part: $[[1|s·L + R]]$. In goes $U − k_e·Ω$, out comes $I$.',
      ],
    }),
    p({
      de: '<b>Teil 2: die Schleife mit $C_r$.</b> Sie ist genauso gebaut. Statt $L$ steht $J$, statt $R$ steht $C_r$.',
      en: '<b>Part 2: the loop with $C_r$.</b> It is built in the same way. $J$ takes the place of $L$, and $C_r$ takes the place of $R$.',
    }),
    steps({
      de: [
        'Vorwärts: $G = [[1|s·J]]$. Zurück: $H = C_r$.',
        'Gleiche Rechnung, mechanischer Teil: $[[1|s·J + C_r]]$. Hinein geht $M_M$, heraus kommt $Ω$.',
      ],
      en: [
        'Forward: $G = [[1|s·J]]$. Back: $H = C_r$.',
        'Same calculation, mechanical part: $[[1|s·J + C_r]]$. In goes $M_M$, out comes $Ω$.',
      ],
    }),
    p({
      de: '<b>Teil 3: die große Schleife.</b> Jetzt sind nur noch vier Blöcke übrig: elektrischer Teil, $k_m$, mechanischer Teil und $k_e$ im Rückweg.',
      en: '<b>Part 3: the big loop.</b> Only four blocks are left now: electrical part, $k_m$, mechanical part, and $k_e$ in the feedback path.',
    }),
    steps({
      de: [
        'Drei Blöcke in Reihe: $G = [[1|s·L + R]]·k_m·[[1|s·J + C_r]]$.',
        'Auf einen Bruch schreiben: $G = [[k_m|(s·L + R)·(s·J + C_r)]]$.',
        'Rückweg: $H = k_e$.',
        'Nenner von $G$ kurz $N$ nennen: $N = (s·L + R)·(s·J + C_r)$. Dann ist $G = [[k_m|N]]$.',
        'Zähler der Regel: $[[k_m|N]]$. Nenner der Regel: $1 + [[k_m·k_e|N]]$.',
        'Beide mal $N$: Oben steht $k_m$. Unten steht $N + k_e·k_m$.',
        'Für $N$ wieder die Klammern einsetzen. Fertig.',
      ],
      en: [
        'Three blocks in series: $G = [[1|s·L + R]]·k_m·[[1|s·J + C_r]]$.',
        'Write it as one fraction: $G = [[k_m|(s·L + R)·(s·J + C_r)]]$.',
        'Feedback path: $H = k_e$.',
        'Call the denominator of $G$ simply $N$: $N = (s·L + R)·(s·J + C_r)$. Then $G = [[k_m|N]]$.',
        'Numerator of the rule: $[[k_m|N]]$. Denominator of the rule: $1 + [[k_m·k_e|N]]$.',
        'Multiply both by $N$: the top is $k_m$. The bottom is $N + k_e·k_m$.',
        'Put the brackets back in place of $N$. Done.',
      ],
    }),
    formula('$[[Ω(s)|U(s)]] = [[k_m|(s·L + R)·(s·J + C_r) + k_e·k_m]]$', {
      de: [['Ω(s)/U(s)', 'Drehzahl pro Spannung, in rad/(V·s).'], ['k_m', 'der Weg vom Strom zum Moment.'], ['s·L + R', 'elektrischer Teil: Induktivität und Widerstand.'], ['s·J + C_r', 'mechanischer Teil: Trägheit und Reibung.'], ['k_e·k_m', 'die große Schleife über die Gegenspannung.']],
      en: [['Ω(s)/U(s)', 'speed per voltage, in rad/(V·s).'], ['k_m', 'the way from current to torque.'], ['s·L + R', 'electrical part: inductance and resistance.'], ['s·J + C_r', 'mechanical part: inertia and friction.'], ['k_e·k_m', 'the big loop through the back-EMF.']],
    }),
    p({
      de: 'In Worten: Ein einziger Bruch ersetzt fast das ganze Bild. Nur der letzte Integrator für den Winkel fehlt. Blatt A08 schaut sich die Pole dieses Bruchs an.',
      en: 'In words: a single fraction replaces almost the whole picture. Only the last integrator for the angle is missing. Sheet A08 looks at the poles of this fraction.',
    }),
    example({
      title: { de: 'Probe im Endzustand: s = 0', en: 'Check in the final state: s = 0' },
      given: {
        de: ['$R = 5 Ω$', '$k_e = 0,024$ V·s', '$k_m = 0,024$ N·m/A', '$C_r = 3·10^{-6}$ N·m·s', '$U = 12$ V'],
        en: ['$R = 5 Ω$', '$k_e = 0.024$ V·s', '$k_m = 0.024$ N·m/A', '$C_r = 3·10^{-6}$ N·m·s', '$U = 12$ V'],
      },
      steps: {
        de: [
          'Am Ende ändert sich nichts mehr. Dann darf man $s = 0$ setzen.',
          '$s·L$ und $s·J$ fallen weg. Es bleibt $[[k_m|R·C_r + k_e·k_m]]$.',
          'Reibung: $R·C_r = 5·3·10^{-6} = 0,000015$.',
          'Schleife: $k_e·k_m = 0,024·0,024 = 0,000576$.',
          'Nenner: $0,000015 + 0,000576 = 0,000591$.',
          'Teilen: $0,024/0,000591 = 40,6$ rad/(V·s).',
          'Mal 12 V: $40,609·12 = 487$ rad/s.',
        ],
        en: [
          'In the end nothing changes any more. Then you may set $s = 0$.',
          '$s·L$ and $s·J$ disappear. What remains is $[[k_m|R·C_r + k_e·k_m]]$.',
          'Friction: $R·C_r = 5·3·10^{-6} = 0.000015$.',
          'Loop: $k_e·k_m = 0.024·0.024 = 0.000576$.',
          'Denominator: $0.000015 + 0.000576 = 0.000591$.',
          'Divide: $0.024/0.000591 = 40.6$ rad/(V·s).',
          'Times 12 V: $40.609·12 = 487$ rad/s.',
        ],
      },
      result: { de: '40,6 rad/s pro Volt. Bei 12 V sind das 487 rad/s, wie in der Animation.', en: '40.6 rad/s per volt. At 12 V that is 487 rad/s, as in the animation.' },
    }),
    note({
      de: [
        'Nach der Ableitung auflösen. Klammer = Summierer, Faktor = Verstärker, dann $1/s$.',
        'Reihe: $G_1·G_2$. Parallel: $G_1 + G_2$. Rückführung mit Minus: $[[G|1 + G·H]]$.',
        'Beim Motor von innen nach außen: Schleife mit $R$, Schleife mit $C_r$, dann die große Schleife mit $k_e$.',
      ],
      en: [
        'Solve for the derivative. Bracket = summing point, factor = gain, then $1/s$.',
        'Series: $G_1·G_2$. Parallel: $G_1 + G_2$. Feedback with minus: $[[G|1 + G·H]]$.',
        'For the motor, go from the inside out: loop with $R$, loop with $C_r$, then the big loop with $k_e$.',
      ],
    }),

    quiz([
      {
        q: { de: 'Ein Integrator startet bei 0. Sein Eingang ist 4 Sekunden lang 0,5. Wie groß ist dann der Ausgang?', en: 'An integrator starts at 0. Its input is 0.5 for 4 seconds. How large is the output then?' },
        answer: 2, unit: '', decimals: 1,
        why: { de: 'Der Ausgang ist die Fläche: $0,5·4 = 2$.', en: 'The output is the area: $0.5·4 = 2$.' },
      },
      {
        q: { de: 'Hinter $1/L$ liegt das Signal $s·I$. Welcher Block macht daraus den Strom $I$?', en: 'After $1/L$ the signal is $s·I$. Which block turns it into the current $I$?' },
        options: {
          de: ['der Verstärker $R$', 'der Integrator $1/s$', 'der Verstärker $k_m$'],
          en: ['the gain $R$', 'the integrator $1/s$', 'the gain $k_m$'],
        },
        correct: 1,
        why: { de: 'Durch $s$ teilen heißt integrieren: $s·I·[[1|s]] = I$.', en: 'Dividing by $s$ means integrating: $s·I·[[1|s]] = I$.' },
      },
      {
        q: { de: 'Mit welchem Vorzeichen kommt $k_e·Ω$ am elektrischen Summierer an?', en: 'With which sign does $k_e·Ω$ arrive at the electrical summing point?' },
        options: { de: ['mit Plus', 'mit Minus', 'Das hängt von $R$ ab.'], en: ['with plus', 'with minus', 'That depends on $R$.'] },
        correct: 1,
        why: { de: 'In der Klammer steht $U − R·I − k_e·Ω$. Die Gegenspannung wird also abgezogen.', en: 'The bracket reads $U − R·I − k_e·Ω$. So the back-EMF is subtracted.' },
      },
      {
        q: { de: 'Eine Schleife hat $G = 50$ und $H = 0,06$, Vorzeichen Minus. Welcher Faktor kommt heraus?', en: 'A loop has $G = 50$ and $H = 0.06$, sign minus. Which overall factor results?' },
        answer: 12.5, unit: '', decimals: 1,
        why: { de: '$G·H = 3$. Der Nenner ist $1 + 3 = 4$. Also $50/4 = 12,5$.', en: '$G·H = 3$. The denominator is $1 + 3 = 4$. So $50/4 = 12.5$.' },
      },
    ]),
  ],
};
