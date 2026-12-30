// A05 — Operating point, characteristic line, power and efficiency of the DC motor.

import { h, p, anim, formula, tryIt, note, steps, example, quiz, table } from '../core/dsl.js';
import { clamp, niceTicks } from '../core/draw.js';
import { EXAMPLE_MOTOR, noLoadSpeed, stallTorque, loadTorqueAt, powerAt, speedOfMaxPower, toRpm } from '../physics/dcmotor.js';
import { operatingPoint, requiredVoltage, isReachable, speedOfMaxEfficiency } from '../physics/motorline.js';

const U_REF = 12;
const W_MAX = 600; // rad/s, right end of the speed axis
const M_MAX = 0.15; // N·m, top of the torque axis: 144 mNm (12 V, 2 Ω) still fits

// ------------------------------------------------------------------ animation 1: the line
// Canvas 760 x 436.
// x  16..88   column for the stall-torque label (two lines, right-aligned, at the height of its dot)
// x  97..117  tick labels · plot x 124..532, y 44..364
// y 379 tick labels · y 397 no-load label (centred under its dot) · y 416 axis title
// right 556..744: motor 44..124 · values 146..186 · legend 224..312 · verdict 350..390
const PLOT = { x: 124, y: 44, w: 408, h: 320, x0: 0, x1: W_MAX, y0: 0, y1: M_MAX };
const PANEL = { x: 556, r: 744, cx: 650 };

const diamond = (D, x, y, s, fill, ring) => D.poly([[x, y - s], [x + s, y], [x, y + s], [x - s, y]], ring, 2, { close: true, fill });

function drawLines(st, m, motor, U) {
  const { D, C, t } = st;
  const refW0 = noLoadSpeed(EXAMPLE_MOTOR, U_REF), refM = stallTorque(EXAMPLE_MOTOR, U_REF);
  const w0 = noLoadSpeed(motor, U), mMax = stallTorque(motor, U);
  D.axes(m, {
    xt: [0, 100, 200, 300, 400, 500, 600], yt: [0, 0.03, 0.06, 0.09, 0.12, 0.15], yf: (v) => st.fix(v * 1000, 0),
    yl: t({ de: 'Drehmoment M in mNm', en: 'torque M in mNm' }),
  });
  D.text(t({ de: 'Drehzahl ω in rad/s', en: 'speed ω in rad/s' }), m.x + m.w, 416, { size: 12.5, align: 'right', bold: true });
  D.poly([[m.X(0), m.Y(0)], [m.X(0), m.Y(refM)], [m.X(refW0), m.Y(0)]], null, 0, { close: true, fill: C.shade });
  D.line(m.X(0), m.Y(refM), m.X(refW0), m.Y(0), C.dim, 1.5);
  D.line(m.X(0), m.Y(mMax), m.X(w0), m.Y(0), C.M, 3);
  D.line(m.x, m.y, m.x, m.y + m.h, C.ink, 1.5);
  D.line(m.x, m.y + m.h, m.x + m.w, m.y + m.h, C.ink, 1.5);
  // end points of the line, labelled outside the plot
  D.dot(m, 0, mMax, C.M, 4);
  D.dot(m, w0, 0, C.w, 4);
  D.text('M_{max}', 88, m.Y(mMax) - 4, { size: 12.5, align: 'right', bold: true, col: C.M });
  D.text(`${st.fix(mMax * 1000, 1)} mNm`, 88, m.Y(mMax) + 11, { size: 12.5, align: 'right', col: C.M });
  D.text(`ω_0 = ${st.fix(w0, 0)} rad/s`, m.X(w0), 397, { size: 12.5, align: 'center', bold: true, col: C.w });
}

function drawOperatingPoint(st, m, op, Ml, mMax) {
  const { D, C } = st;
  if (op.stalled) {
    // the load line never meets the motor line
    D.line(m.x, m.Y(Ml), m.x + m.w, m.Y(Ml), C.bad, 1.5, [5, 4]);
    D.dot(m, 0, mMax, C.ink, 5);
    return;
  }
  D.line(m.x, m.Y(Ml), m.X(op.w), m.Y(Ml), C.M, 1.5, [5, 4]);
  D.line(m.X(op.w), m.Y(Ml), m.X(op.w), m.Y(0), C.w, 1.5, [5, 4]);
  D.dot(m, op.w, Ml, C.ink, 5);
}

function drawRequirement(st, m, req, ok) {
  const { D, C } = st;
  const col = ok ? C.ok : C.bad;
  const lineM = loadTorqueAt(EXAMPLE_MOTOR, U_REF, req.w);
  D.line(m.X(req.w), m.Y(req.M), m.X(req.w), m.Y(Math.max(0, lineM)), col, 1.5, [2, 4]);
  diamond(D, m.X(req.w), m.Y(req.M), 8, col, C.panel);
}

function drawMotor(st, op, spin) {
  const { D, C, t } = st;
  D.motorSym(PANEL.cx, 84, 28, spin);
  if (op.w > 0) D.arcArrow(PANEL.cx, 84, 38, -2.5, -0.7, C.w, 2);
  if (op.stalled) D.text(t({ de: 'Motor bleibt stehen', en: 'motor stalls' }), PANEL.cx, 146, { size: 13.5, align: 'center', bold: true, col: C.bad });
  else D.text(`ω_a = ${st.fix(op.w, 0)} rad/s`, PANEL.cx, 146, { size: 13.5, align: 'center', bold: true, col: C.w });
  D.text(`${st.fix(toRpm(op.w), 0)} min⁻¹`, PANEL.cx, 166, { size: 12.5, align: 'center', col: C.dim });
  D.text(`i_a = ${st.si(op.i, 'A')}`, PANEL.cx, 186, { size: 13.5, align: 'center', bold: true, col: C.i });
  D.line(PANEL.x, 202, PANEL.r, 202, C.faint, 1);
}

function drawLegendAndVerdict(st, req, ok) {
  const { D, C, t } = st;
  const x = PANEL.x, tx = x + 28;
  const label = (y, text) => D.text(t(text), tx, y, { size: 12 });
  D.line(x, 220, x + 20, 220, C.M, 3);
  label(224, { de: 'Kennlinie jetzt', en: 'line right now' });
  D.line(x, 242, x + 20, 242, C.dim, 1.5);
  label(246, { de: 'Vergleich 12 V, 5 Ω', en: 'reference 12 V, 5 Ω' });
  D.rect(x, 258, 20, 12, { fill: C.shade, stroke: C.faint, lw: 1 });
  label(268, { de: 'damit erreichbar', en: 'reachable with it' });
  D.circle(x + 10, 286, 5, { fill: C.ink });
  label(290, { de: 'Arbeitspunkt', en: 'operating point' });
  diamond(D, x + 10, 308, 7, ok ? C.ok : C.bad, C.panel);
  label(312, { de: 'Forderung (ziehen)', en: 'required point (drag)' });
  D.line(x, 328, PANEL.r, 328, C.faint, 1);
  D.text(t(ok ? { de: '✓ Forderung möglich', en: '✓ requirement possible' } : { de: '✗ nicht möglich', en: '✗ not possible' }), x, 350, { size: 13, bold: true, col: ok ? C.ok : C.bad });
  D.text(`${st.fix(req.w, 0)} rad/s · ${st.fix(req.M * 1000, 1)} mNm`, x, 370, { size: 12.5 });
  D.text(`${t({ de: 'braucht', en: 'needs' })} U = ${st.fix(requiredVoltage(EXAMPLE_MOTOR, req.w, req.M), 1)} V`, x, 390, { size: 12.5 });
}

const lineAnim = {
  id: 'a05-kennlinie',
  title: { de: 'Kennlinie und Arbeitspunkt', en: 'Characteristic line and operating point' },
  hint: {
    de: 'Zieh die Raute im Diagramm. Sie steht für das, was deine Maschine verlangt. Der Motor rechts dreht in Zeitlupe.',
    en: 'Drag the diamond in the plot. It stands for what your machine demands. The motor on the right turns in slow motion.',
  },
  height: 436,
  build(st) {
    const { D, t } = st;
    let spin = 0, grabbed = false;
    let req = { w: 300, M: 0.015 };
    const uS = st.slider({ label: { de: 'Spannung $U$', en: 'Voltage $U$' }, min: 3, max: 12, step: 0.5, value: 12, unit: 'V' });
    const mS = st.slider({ label: { de: 'Lastmoment $M_L$', en: 'Load torque $M_L$' }, min: 0, max: 60, step: 1, value: 10, unit: 'mNm' });
    const rS = st.slider({ label: { de: 'Widerstand $R$', en: 'Resistance $R$' }, min: 2, max: 10, step: 0.5, value: 5, unit: 'Ω' });
    const m = D.map(PLOT);

    const place = (x, y) => { req = { w: clamp(m.ix(x), 0, W_MAX), M: clamp(m.iy(y), 0, M_MAX) }; };
    st.pointer({
      down(x, y) {
        grabbed = x > m.x - 12 && x < m.x + m.w + 12 && y > m.y - 12 && y < m.y + m.h + 12;
        if (grabbed) place(x, y);
      },
      move(x, y, held) { if (held && grabbed) place(x, y); },
      up() { grabbed = false; },
    });

    st.loop((dt) => {
      const motor = { ...EXAMPLE_MOTOR, R: rS.value };
      const U = uS.value, Ml = mS.value / 1000;
      const op = operatingPoint(motor, U, Ml);
      const ok = isReachable(EXAMPLE_MOTOR, U_REF, req.w, req.M);
      spin += op.w * 0.012 * dt;

      D.clear();
      drawLines(st, m, motor, U);
      drawOperatingPoint(st, m, op, Ml, stallTorque(motor, U));
      drawRequirement(st, m, req, ok);
      drawMotor(st, op, spin);
      drawLegendAndVerdict(st, req, ok);

      const stall = op.stalled ? ` (${t({ de: 'Last zu groß, der Motor bleibt stehen', en: 'load too large, the motor stalls' })})` : '';
      const verdict = ok
        ? t({ de: 'Forderung mit 12 V und 5 Ω möglich', en: 'requirement possible with 12 V and 5 Ω' })
        : t({ de: 'Forderung mit 12 V und 5 Ω nicht möglich', en: 'requirement not possible with 12 V and 5 Ω' });
      st.readout(`<span class="w">$ω_a$ = <b>${st.fix(op.w, 0)} rad/s</b></span> = ${st.fix(toRpm(op.w), 0)} min⁻¹${stall} &nbsp;·&nbsp; <span class="i">$i_a$ = <b>${st.si(op.i, 'A')}</b></span> &nbsp;·&nbsp; ${verdict}`);
    });
  },
};

// ------------------------------------------------------------------ animation 2: power
// Canvas 760 x 460, everything x 66..738.
// y  26 axis title (left) + legend (from x 250) · plot 1 y 34..194 · ticks 209
// y 232 axis title · plot 2 y 240..340 · ticks 355 · axis title 371
// y 396 bar title · bar 404..424 · three value slots at y 444 (x 66 / 290 / 514)
// Both axes scale with U, so the curves keep their place and the fixed labels stay free:
// P_el above its line at 27 % · losses in the gap at 6 % · P_mech under its hump at 42 %
// P_max note right of the 50 % line (row 1) · eta_max note left of the 86 % line (row 2)
const PX = 66, PW = 672;
const SLOTS = [PX, PX + 224, PX + 448];

function drawPowerPlots(st, U, w) {
  const { D, C, t } = st;
  const P = EXAMPLE_MOTOR;
  const w0 = noLoadSpeed(P, U), wP = speedOfMaxPower(P, U), wE = speedOfMaxEfficiency(P, U);
  const top = (1.05 * U * U) / P.R;
  const at = (v) => powerAt(P, U, v);
  const m1 = D.map({ x: PX, y: 34, w: PW, h: 160, x0: 0, x1: w0, y0: 0, y1: top });
  const m2 = D.map({ x: PX, y: 240, w: PW, h: 100, x0: 0, x1: w0, y0: 0, y1: 100 });
  const xt = niceTicks(0, w0, 5), xf = (v) => st.num(v, 3);
  D.axes(m1, { xt, xf, yt: niceTicks(0, top, 4), yf: (v) => st.num(v, 3), yl: t({ de: 'Leistung P in W', en: 'power P in W' }) });
  D.axes(m2, { xt, xf, yt: [0, 25, 50, 75, 100], yl: t({ de: 'Wirkungsgrad η in %', en: 'efficiency η in %' }), xl: t({ de: 'Drehzahl ω in rad/s', en: 'speed ω in rad/s' }) });
  D.legend([
    [t({ de: 'P_{el} aufgenommen', en: 'P_{el} taken in' }), C.U],
    [t({ de: 'P_{mech} nützlich', en: 'P_{mech} useful' }), C.w],
    [t({ de: 'Verluste (Wärme)', en: 'losses (heat)' }), C.bad],
  ], 250, 26);

  for (const m of [m1, m2]) { D.vline(m, wP, C.dim); D.vline(m, wE, C.dim); D.vline(m, w, C.ink, null, []); }
  D.curve(m1, (v) => at(v).pel, 0, w0, C.U, 2.5);
  D.curve(m1, (v) => at(v).pheat + at(v).pfric, 0, w0, C.bad, 2.5);
  D.curve(m1, (v) => at(v).pmech, 0, w0, C.w, 2.5);
  D.curve(m2, (v) => at(v).eta * 100, 0, w0, C.ink, 2.5);

  const tag = (text, x, y, o = {}) => D.text(text, x, y, { size: 12, bg: C.panel, ...o });
  tag('P_{el}', m1.X(0.27 * w0), m1.y + 32, { bold: true });
  tag(t({ de: 'Verluste', en: 'losses' }), m1.X(0.06 * w0), m1.Y(0.38 * top), { bold: true });
  tag('P_{mech}', m1.X(0.42 * w0), m1.Y(0) - 8, { bold: true, align: 'center' });
  tag(t({ de: `P_{max} bei ${st.fix(wP, 0)} rad/s`, en: `P_{max} at ${st.fix(wP, 0)} rad/s` }), m1.X(wP) + 10, m1.y + 17);
  tag(t({ de: `η_{max} bei ${st.fix(wE, 0)} rad/s`, en: `η_{max} at ${st.fix(wE, 0)} rad/s` }), m1.X(wE) - 10, m1.y + 40, { align: 'right' });

  const q = at(w);
  D.dot(m1, w, q.pel, C.U, 4.5);
  D.dot(m1, w, q.pheat + q.pfric, C.bad, 4.5);
  D.dot(m1, w, Math.max(0, q.pmech), C.w, 4.5);
  D.dot(m2, w, Math.max(0, q.eta * 100), C.ink, 4.5);
}

function drawPowerBar(st, q) {
  const { D, C, t } = st;
  const parts = [
    { v: Math.max(0, q.pmech), col: C.w, name: { de: 'Nutzen', en: 'useful' } },
    { v: q.pheat, col: C.cu, name: { de: 'Kupfer R·i²', en: 'copper R·i²' } },
    { v: q.pfric, col: C.dim, name: { de: 'Reibung C_r·ω²', en: 'friction C_r·ω²' } },
  ];
  const sum = parts.reduce((s, a) => s + a.v, 0);
  D.text(t({ de: `Wohin gehen die ${st.fix(q.pel, 2)} W aus der Quelle?`, en: `Where do the ${st.fix(q.pel, 2)} W from the supply go?` }), PX, 396, { size: 12.5, bold: true });
  let x = PX;
  parts.forEach((a, k) => {
    const width = (a.v / sum) * PW;
    if (width > 2.5) D.rect(x, 404, width - 2, 20, { fill: a.col }); // 2 px gap to the next part
    x += width;
    D.rect(SLOTS[k], 434, 11, 11, { fill: a.col });
    D.text(`${t(a.name)}: ${st.fix(a.v, 2)} W (${st.fix((a.v / sum) * 100, 0)} %)`, SLOTS[k] + 17, 444, { size: 12 });
  });
}

const powerAnim = {
  id: 'a05-power',
  title: { de: 'Leistung und Wirkungsgrad über der Drehzahl', en: 'Power and efficiency over speed' },
  hint: {
    de: 'Die Achsen passen sich der Spannung an. Achte darum auf die Zahlen an den Achsen.',
    en: 'The axes adapt to the voltage. So watch the numbers on the axes.',
  },
  height: 460,
  build(st) {
    const { D } = st;
    const uS = st.slider({ label: { de: 'Spannung $U$', en: 'Voltage $U$' }, min: 3, max: 12, step: 0.5, value: 12, unit: 'V' });
    const wS = st.slider({ label: { de: 'Drehzahl, in % von $ω_0$', en: 'Speed, in % of $ω_0$' }, min: 0, max: 100, step: 1, value: 65, unit: '%' });
    st.button({ de: 'Größte Leistung', en: 'Most power' }, () => wS.set(50));
    st.button({ de: 'Bester Wirkungsgrad', en: 'Best efficiency' }, () => wS.set(86));

    st.loop(() => {
      const U = uS.value;
      const w = noLoadSpeed(EXAMPLE_MOTOR, U) * (wS.value / 100);
      const q = powerAt(EXAMPLE_MOTOR, U, w);
      D.clear();
      drawPowerPlots(st, U, w);
      drawPowerBar(st, q);
      st.readout(`<span class="w">ω = <b>${st.fix(w, 0)} rad/s</b></span> &nbsp;·&nbsp; <span class="i">i = <b>${st.si(q.i, 'A')}</b></span> &nbsp;·&nbsp; $P_{el}$ = <b>${st.fix(q.pel, 2)} W</b> &nbsp;·&nbsp; $P_{mech}$ = <b>${st.fix(q.pmech, 2)} W</b> &nbsp;·&nbsp; η = <b>${st.fix(q.eta * 100, 1)} %</b>`);
    });
  },
};

// ------------------------------------------------------------------ the sheet
export default {
  id: 'a05',
  blocks: [
    h({ de: 'Drehzahl gegen Drehmoment', en: 'Speed against torque' }),
    p({
      de: 'Ein Motor kann schnell drehen oder kräftig ziehen. Beides zugleich geht nur begrenzt. Eine einzige Gerade zeigt alle möglichen Paare: die <b>Kennlinie</b>.',
      en: 'A motor can turn fast or pull hard. Both at once is only possible within limits. One straight line shows all possible pairs: the <b>characteristic line</b> (Kennlinie).',
    }),
    p({
      de: 'Nach rechts steht die Drehzahl $ω$ in rad/s. Nach oben steht das Drehmoment $M$. 1 mNm ist ein Tausendstel N·m.',
      en: 'The speed $ω$ in rad/s points to the right. The torque $M$ points upwards. 1 mNm is one thousandth of a N·m.',
    }),
    anim(lineAnim),
    tryIt({
      de: [
        'Stell das Lastmoment $M_L$ auf 20 mNm. Der Motor wird langsamer: 318 rad/s. Der Strom steigt auf 0,873 A.',
        'Senk die Spannung $U$ auf 9 V. Die Linie rutscht parallel nach unten.',
        'Zurück auf 12 V. Stell den Widerstand $R$ auf 10 Ω. Links halbiert sich die Höhe, rechts bleibt das Ende fast stehen.',
        'Zurück auf 5 Ω. Stell $M_L$ auf 60 mNm. Das ist zu viel, der Motor bleibt stehen.',
        'Zieh die Raute über die graue Linie. Dort reichen 12 V nicht mehr.',
      ],
      en: [
        'Set the load torque $M_L$ to 20 mNm. The motor slows down: 318 rad/s. The current rises to 0.873 A.',
        'Lower the voltage $U$ to 9 V. The line slides down in parallel.',
        'Back to 12 V. Set the resistance $R$ to 10 Ω. On the left the height halves, on the right the end hardly moves.',
        'Back to 5 Ω. Set $M_L$ to 60 mNm. That is too much, the motor stalls.',
        'Drag the diamond above the grey line. There 12 V is no longer enough.',
      ],
    }),

    h({ de: 'Der Arbeitspunkt: nichts ändert sich mehr', en: 'The operating point: nothing changes any more' }),
    p({
      de: 'Nach dem Hochlauf sind Strom und Drehzahl konstant. Dieser Zustand heißt <b>Arbeitspunkt</b>. Wir schreiben dafür $i_a$ und $ω_a$, das kleine a steht für Arbeitspunkt.',
      en: 'After the run-up, current and speed are constant. This state is the <b>operating point</b> (Arbeitspunkt). We write $i_a$ and $ω_a$ for it, the small a marks the operating point.',
    }),
    p({
      de: '$[[di|dt]]$ sagt, wie schnell sich der Strom ändert. Er ändert sich nicht, also ist $[[di|dt]] = 0$. Genauso ist $[[dω|dt]] = 0$. Damit fallen die Induktivität $L$ und die Trägheit $J$ weg.',
      en: '$[[di|dt]]$ says how fast the current changes. It does not change, so $[[di|dt]] = 0$. In the same way $[[dω|dt]] = 0$. So the inductance $L$ and the inertia $J$ drop out.',
    }),
    formula('$U = R·i_a + k_e·ω_a$', {
      de: [['U', 'Spannung am Motor in V.'], ['R', 'Widerstand der Wicklung in Ω.'], ['i_a', 'Strom im Arbeitspunkt in A.'], ['k_e', 'Generatorkonstante in V·s: Gegenspannung je rad/s.'], ['ω_a', 'Drehzahl im Arbeitspunkt in rad/s.']],
      en: [['U', 'voltage at the motor in V.'], ['R', 'resistance of the winding in Ω.'], ['i_a', 'current at the operating point in A.'], ['k_e', 'generator constant in V·s: back-EMF per rad/s.'], ['ω_a', 'speed at the operating point in rad/s.']],
    }),
    p({
      de: 'In Worten: Ein Teil der Spannung treibt den Strom durch $R$. Der Rest hält der Gegenspannung stand.',
      en: 'In words: one part of the voltage drives the current through $R$. The rest balances the back-EMF.',
    }),
    formula('$k_m·i_a = C_r·ω_a + M_L$', {
      de: [['k_m', 'Drehmomentkonstante in N·m/A: Moment je Ampere.'], ['C_r', 'Reibkonstante in N·m·s: Reibmoment je rad/s.'], ['M_L', 'Lastmoment in N·m: so stark bremst die Last.']],
      en: [['k_m', 'torque constant in N·m/A: torque per ampere.'], ['C_r', 'friction constant in N·m·s: friction torque per rad/s.'], ['M_L', 'load torque in N·m: how hard the load brakes.']],
    }),
    p({
      de: 'In Worten: Das Motormoment deckt genau Reibung und Last. Nichts bleibt zum Beschleunigen übrig.',
      en: 'In words: the motor torque covers exactly friction and load. Nothing is left for accelerating.',
    }),

    h({ de: 'Herleitung: die Drehzahl', en: 'Derivation: the speed' }),
    p({
      de: 'Zwei Gleichungen, zwei Unbekannte: $i_a$ und $ω_a$. Wir werfen zuerst den Strom hinaus. Pro Zeile ändert sich nur eine Sache.',
      en: 'Two equations, two unknowns: $i_a$ and $ω_a$. First we get rid of the current. Only one thing changes per line.',
    }),
    steps({
      de: [
        'Momentengleichung durch $k_m$ teilen: $i_a = [[C_r·ω_a + M_L|k_m]]$.',
        'In die Spannungsgleichung einsetzen: $U = R·[[C_r·ω_a + M_L|k_m]] + k_e·ω_a$.',
        'Alles mal $k_m$, der Bruch verschwindet: $k_m·U = R·(C_r·ω_a + M_L) + k_e·k_m·ω_a$.',
        'Klammer ausmultiplizieren: $k_m·U = C_r·R·ω_a + R·M_L + k_e·k_m·ω_a$.',
        '$R·M_L$ auf beiden Seiten abziehen: $k_m·U − R·M_L = C_r·R·ω_a + k_e·k_m·ω_a$.',
        '$ω_a$ ausklammern: $k_m·U − R·M_L = (k_e·k_m + C_r·R)·ω_a$.',
        'Durch die Klammer teilen. Fertig.',
      ],
      en: [
        'Divide the torque equation by $k_m$: $i_a = [[C_r·ω_a + M_L|k_m]]$.',
        'Insert it into the voltage equation: $U = R·[[C_r·ω_a + M_L|k_m]] + k_e·ω_a$.',
        'Multiply everything by $k_m$, the fraction disappears: $k_m·U = R·(C_r·ω_a + M_L) + k_e·k_m·ω_a$.',
        'Expand the bracket: $k_m·U = C_r·R·ω_a + R·M_L + k_e·k_m·ω_a$.',
        'Subtract $R·M_L$ on both sides: $k_m·U − R·M_L = C_r·R·ω_a + k_e·k_m·ω_a$.',
        'Factor out $ω_a$: $k_m·U − R·M_L = (k_e·k_m + C_r·R)·ω_a$.',
        'Divide by the bracket. Done.',
      ],
    }),
    formula('$ω_a = [[k_m·U − R·M_L|k_e·k_m + C_r·R]]$', {
      de: [['k_m·U', 'treibt an: mehr Spannung, mehr Drehzahl.'], ['R·M_L', 'bremst: mehr Last, weniger Drehzahl.'], ['k_e·k_m + C_r·R', 'feste Zahl des Motors. Sie kommt in vielen Formeln hier wieder vor.']],
      en: [['k_m·U', 'drives: more voltage, more speed.'], ['R·M_L', 'brakes: more load, less speed.'], ['k_e·k_m + C_r·R', 'fixed number of the motor. It returns in many formulas on this sheet.']],
    }),
    p({
      de: 'Die feste Zahl für unseren Motor: $0,024·0,024 + 3·10^{-6}·5 = 0,000591$. Mit 12 V und 10 mNm: $ω_a = [[0,024·12 − 5·0,01|0,000591]] = [[0,238|0,000591]] ≈ 403$ rad/s.',
      en: 'The fixed number for our motor: $0.024·0.024 + 3·10^{-6}·5 = 0.000591$. With 12 V and 10 mNm: $ω_a = [[0.024·12 − 5·0.01|0.000591]] = [[0.238|0.000591]] ≈ 403$ rad/s.',
    }),

    h({ de: 'Herleitung: der Strom', en: 'Derivation: the current' }),
    p({
      de: 'Jetzt umgekehrt: Wir werfen die Drehzahl hinaus. Der Weg ist derselbe.',
      en: 'Now the other way round: we get rid of the speed. The path is the same.',
    }),
    steps({
      de: [
        'In der Spannungsgleichung $R·i_a$ abziehen: $U − R·i_a = k_e·ω_a$.',
        'Durch $k_e$ teilen: $ω_a = [[U − R·i_a|k_e]]$.',
        'In die Momentengleichung einsetzen: $k_m·i_a = C_r·[[U − R·i_a|k_e]] + M_L$.',
        'Alles mal $k_e$: $k_e·k_m·i_a = C_r·(U − R·i_a) + k_e·M_L$.',
        'Klammer ausmultiplizieren: $k_e·k_m·i_a = C_r·U − C_r·R·i_a + k_e·M_L$.',
        '$C_r·R·i_a$ auf beiden Seiten addieren: $k_e·k_m·i_a + C_r·R·i_a = C_r·U + k_e·M_L$.',
        '$i_a$ ausklammern: $(k_e·k_m + C_r·R)·i_a = C_r·U + k_e·M_L$.',
        'Durch die Klammer teilen. Fertig.',
      ],
      en: [
        'Subtract $R·i_a$ in the voltage equation: $U − R·i_a = k_e·ω_a$.',
        'Divide by $k_e$: $ω_a = [[U − R·i_a|k_e]]$.',
        'Insert it into the torque equation: $k_m·i_a = C_r·[[U − R·i_a|k_e]] + M_L$.',
        'Multiply everything by $k_e$: $k_e·k_m·i_a = C_r·(U − R·i_a) + k_e·M_L$.',
        'Expand the bracket: $k_e·k_m·i_a = C_r·U − C_r·R·i_a + k_e·M_L$.',
        'Add $C_r·R·i_a$ on both sides: $k_e·k_m·i_a + C_r·R·i_a = C_r·U + k_e·M_L$.',
        'Factor out $i_a$: $(k_e·k_m + C_r·R)·i_a = C_r·U + k_e·M_L$.',
        'Divide by the bracket. Done.',
      ],
    }),
    formula('$i_a = [[C_r·U + k_e·M_L|k_e·k_m + C_r·R]]$', {
      de: [['C_r·U', 'kleiner Anteil: Strom gegen die Reibung.'], ['k_e·M_L', 'großer Anteil: Strom für die Last.']],
      en: [['C_r·U', 'small part: current against friction.'], ['k_e·M_L', 'large part: current for the load.']],
    }),
    p({
      de: 'Mit 12 V und 10 mNm: $i_a = [[3·10^{-6}·12 + 0,024·0,01|0,000591]] = [[0,000276|0,000591]] ≈ 0,467$ A. Probe: $5·0,467 + 0,024·403 ≈ 12$ V. Passt.',
      en: 'With 12 V and 10 mNm: $i_a = [[3·10^{-6}·12 + 0.024·0.01|0.000591]] = [[0.000276|0.000591]] ≈ 0.467$ A. Check: $5·0.467 + 0.024·403 ≈ 12$ V. It fits.',
    }),

    h({ de: 'Die Enden der Linie', en: 'The ends of the line' }),
    p({
      de: 'Rechtes Ende: Es hängt keine Last am Motor, also $M_L = 0$. Dann dreht er am schnellsten. Das ist die <b>Leerlaufdrehzahl</b> $ω_0$.',
      en: 'Right end: there is no load on the motor, so $M_L = 0$. Then it turns fastest. This is the <b>no-load speed</b> (Leerlaufdrehzahl) $ω_0$.',
    }),
    formula('$ω_0 = [[k_m·U|k_e·k_m + C_r·R]]$', {
      de: [['ω_0', 'Leerlaufdrehzahl in rad/s, die kleine 0 heißt: null Last.']],
      en: [['ω_0', 'no-load speed in rad/s, the small 0 means: zero load.']],
    }),
    p({
      de: 'Bei 12 V: $ω_0 = [[0,024·12|0,000591]] = [[0,288|0,000591]] ≈ 487$ rad/s.',
      en: 'At 12 V: $ω_0 = [[0.024·12|0.000591]] = [[0.288|0.000591]] ≈ 487$ rad/s.',
    }),
    p({
      de: 'Linkes Ende: Der Motor steht gerade noch, also $ω_a = 0$. Dann muss oben im Bruch null stehen: $k_m·U − R·M_L = 0$. Nach $M_L$ umgestellt ergibt das das <b>Anhaltemoment</b>.',
      en: 'Left end: the motor just stands still, so $ω_a = 0$. Then the top of the fraction must be zero: $k_m·U − R·M_L = 0$. Solved for $M_L$ this gives the <b>stall torque</b> (Anhaltemoment).',
    }),
    formula('$M_{max} = [[k_m·U|R]]$', {
      de: [['M_{max}', 'Anhaltemoment in N·m: die größte Last, die der Motor halten kann.']],
      en: [['M_{max}', 'stall torque in N·m: the largest load the motor can hold.']],
    }),
    p({
      de: 'Bei 12 V: $M_{max} = [[0,288|5]] = 0,0576$ N·m, also 57,6 mNm. Hängt mehr daran, läuft er nicht an.',
      en: 'At 12 V: $M_{max} = [[0.288|5]] = 0.0576$ N·m, that is 57.6 mNm. With more load it does not start.',
    }),
    formula('$i_{max} = [[U|R]]$', {
      de: [['i_{max}', 'Anlaufstrom in A: im Stillstand bremst nur $R$ den Strom.']],
      en: [['i_{max}', 'start-up current (Anlaufstrom) in A: at standstill only $R$ limits the current.']],
    }),
    p({
      de: 'Bei 12 V: $i_{max} = [[12|5]] = 2,4$ A. Das ist fast 40-mal so viel wie im Leerlauf mit 0,061 A.',
      en: 'At 12 V: $i_{max} = [[12|5]] = 2.4$ A. That is almost 40 times the no-load current of 0.061 A.',
    }),

    h({ de: 'Die Gleichung der Kennlinie', en: 'The equation of the line' }),
    p({
      de: 'Wir fragen jetzt: Welches Lastmoment schafft der Motor bei einer Drehzahl $ω$? Dazu stellen wir nach $M_L$ um.',
      en: 'Now we ask: which load torque can the motor handle at a speed $ω$? For that we solve for $M_L$.',
    }),
    steps({
      de: [
        'Start, von oben: $k_m·U − R·M_L = (k_e·k_m + C_r·R)·ω$.',
        '$R·M_L$ auf beiden Seiten addieren: $k_m·U = (k_e·k_m + C_r·R)·ω + R·M_L$.',
        'Den Teil mit $ω$ abziehen: $R·M_L = k_m·U − (k_e·k_m + C_r·R)·ω$.',
        'Durch $R$ teilen. Fertig.',
      ],
      en: [
        'Start, from above: $k_m·U − R·M_L = (k_e·k_m + C_r·R)·ω$.',
        'Add $R·M_L$ on both sides: $k_m·U = (k_e·k_m + C_r·R)·ω + R·M_L$.',
        'Subtract the part with $ω$: $R·M_L = k_m·U − (k_e·k_m + C_r·R)·ω$.',
        'Divide by $R$. Done.',
      ],
    }),
    formula('$M_L(ω) = [[k_m|R]]·U − [[k_e·k_m + C_r·R|R]]·ω$', {
      de: [['M_L(ω)', 'Lastmoment, das bei der Drehzahl $ω$ möglich ist, in N·m.'], ['(k_m/R)·U', 'Starthöhe links, das ist $M_{max}$.'], ['(k_e·k_m + C_r·R)/R', 'Gefälle in N·m·s: so viel Moment geht je rad/s verloren.']],
      en: [['M_L(ω)', 'load torque that is possible at the speed $ω$, in N·m.'], ['(k_m/R)·U', 'starting height on the left, this is $M_{max}$.'], ['(k_e·k_m + C_r·R)/R', 'slope in N·m·s: how much torque is lost per rad/s.']],
    }),
    p({
      de: 'Das Gefälle bei uns: $[[0,000591|5]] = 0,0001182$ N·m·s. Je 100 rad/s mehr gehen also rund 11,8 mNm verloren.',
      en: 'The slope for our motor: $[[0.000591|5]] = 0.0001182$ N·m·s. So every extra 100 rad/s costs about 11.8 mNm.',
    }),
    table({
      head: {
        de: ['Motor', 'Anhaltemoment', 'Leerlauf', 'Verlust je 100 rad/s'],
        en: ['Motor', 'Stall torque', 'No load', 'Loss per 100 rad/s'],
      },
      rows: [
        ['12 V, 5 Ω', { de: '57,6 mNm', en: '57.6 mNm' }, '487 rad/s', { de: '11,8 mNm', en: '11.8 mNm' }],
        ['9 V, 5 Ω', { de: '43,2 mNm', en: '43.2 mNm' }, '365 rad/s', { de: '11,8 mNm', en: '11.8 mNm' }],
        ['12 V, 10 Ω', { de: '28,8 mNm', en: '28.8 mNm' }, '475 rad/s', { de: '6,1 mNm', en: '6.1 mNm' }],
      ],
    }),
    p({
      de: 'Weniger $U$: Das Gefälle bleibt, die Linie verschiebt sich <b>parallel</b>. Mehr $R$: Das Anhaltemoment sinkt, die Leerlaufdrehzahl bleibt fast gleich. Die Linie liegt dann flacher.',
      en: 'Less $U$: the slope stays, the line shifts <b>in parallel</b>. More $R$: the stall torque drops, the no-load speed stays almost the same. The line is then flatter.',
    }),
    p({
      de: 'Flacher klingt gut, ist aber schlecht. Schon wenig zusätzliche Last kostet dann viel Drehzahl.',
      en: 'Flatter sounds good but is bad. Then even a little extra load costs a lot of speed.',
    }),

    h({ de: 'Passt der Motor zur Aufgabe?', en: 'Does the motor suit the job?' }),
    p({
      de: 'Deine Maschine verlangt eine Drehzahl $ω_1$ und ein Moment $M_1$. Liegt dieser Punkt unter der Linie, geht es. Liegt er darüber, geht es nicht.',
      en: 'Your machine demands a speed $ω_1$ and a torque $M_1$. If this point lies below the line, it works. If it lies above, it does not.',
    }),
    steps({
      de: [
        'Einheiten prüfen: $ω_1$ in rad/s, $M_1$ in N·m.',
        'Größte erlaubte Spannung und $ω_1$ in die Kennlinie einsetzen. Das ergibt $M_L(ω_1)$.',
        'Vergleichen: Ist $M_1$ höchstens so groß wie $M_L(ω_1)$? Dann passt der Motor.',
        'Passende Spannung berechnen: $U = [[(k_e·k_m + C_r·R)·ω_1 + R·M_1|k_m]]$. Sie schiebt die Linie genau durch den Punkt.',
      ],
      en: [
        'Check the units: $ω_1$ in rad/s, $M_1$ in N·m.',
        'Insert the highest allowed voltage and $ω_1$ into the line. This gives $M_L(ω_1)$.',
        'Compare: is $M_1$ at most as large as $M_L(ω_1)$? Then the motor is suitable.',
        'Compute the right voltage: $U = [[(k_e·k_m + C_r·R)·ω_1 + R·M_1|k_m]]$. It moves the line exactly through the point.',
      ],
    }),
    example({
      title: { de: 'Schafft der Motor 300 rad/s bei 15 mNm?', en: 'Can the motor do 300 rad/s at 15 mNm?' },
      given: {
        de: ['höchstens $U = 12$ V', '$ω_1 = 300$ rad/s', '$M_1 = 0,015$ N·m', 'Motor wie bisher'],
        en: ['at most $U = 12$ V', '$ω_1 = 300$ rad/s', '$M_1 = 0.015$ N·m', 'same motor as before'],
      },
      steps: {
        de: [
          'Starthöhe der Linie: $[[0,024|5]]·12 = 0,0576$ N·m.',
          'Verlust bei 300 rad/s: $0,0001182·300 = 0,03546$ N·m.',
          'Möglich sind also $0,0576 − 0,03546 = 0,02214$ N·m, das sind 22,1 mNm.',
          'Vergleich: 15 mNm ist weniger als 22,1 mNm. Der Motor passt.',
          'Nötige Spannung: $U = [[0,000591·300 + 5·0,015|0,024]] = [[0,2523|0,024]] ≈ 10,5$ V.',
        ],
        en: [
          'Starting height of the line: $[[0.024|5]]·12 = 0.0576$ N·m.',
          'Loss at 300 rad/s: $0.0001182·300 = 0.03546$ N·m.',
          'So $0.0576 − 0.03546 = 0.02214$ N·m is possible, that is 22.1 mNm.',
          'Compare: 15 mNm is less than 22.1 mNm. The motor is suitable.',
          'Voltage needed: $U = [[0.000591·300 + 5·0.015|0.024]] = [[0.2523|0.024]] ≈ 10.5$ V.',
        ],
      },
      result: { de: 'Ja. Mit etwa 10,5 V trifft der Motor den Punkt genau.', en: 'Yes. With about 10.5 V the motor hits the point exactly.' },
    }),

    h({ de: 'Leistung: was reingeht und was rauskommt', en: 'Power: what goes in and what comes out' }),
    p({
      de: 'Leistung $P$ ist Energie pro Sekunde, gemessen in Watt (W). Aus der Quelle kommt elektrische Leistung. An der Welle kommt mechanische Leistung heraus. Der Rest wird Wärme.',
      en: 'Power $P$ is energy per second, measured in watts (W). Electrical power comes from the supply. Mechanical power comes out at the shaft. The rest turns into heat.',
    }),
    anim(powerAnim),
    tryIt({
      de: [
        'Drück <b>Größte Leistung</b>. Der Motor gibt 7,0 W ab. Mehr als die Hälfte der Energie geht trotzdem verloren.',
        'Drück <b>Bester Wirkungsgrad</b>. Jetzt kommen 72,5 % an, aber nur noch 3,4 W.',
        'Stell die Drehzahl auf 0 %. Der Motor zieht 28,8 W und macht daraus nur Wärme.',
        'Halbiere $U$ auf 6 V. Jede Leistung sinkt auf ein Viertel. Der Wirkungsgrad bleibt gleich.',
      ],
      en: [
        'Press <b>Most power</b>. The motor delivers 7.0 W. Still, more than half of the energy is lost.',
        'Press <b>Best efficiency</b>. Now 72.5 % arrives, but only 3.4 W.',
        'Set the speed to 0 %. The motor draws 28.8 W and turns it all into heat.',
        'Halve $U$ to 6 V. Every power drops to a quarter. The efficiency stays the same.',
      ],
    }),
    formula('$P_{el} = U·i$', {
      de: [['P_{el}', 'elektrische Leistung in W, die der Motor aufnimmt.'], ['U·i', 'Spannung in V mal Strom in A.']],
      en: [['P_{el}', 'electrical power in W that the motor takes in.'], ['U·i', 'voltage in V times current in A.']],
    }),
    formula('$P_{mech} = M_L·ω$', {
      de: [['P_{mech}', 'mechanische Leistung in W, die an der Last ankommt.'], ['M_L·ω', 'Lastmoment in N·m mal Drehzahl in rad/s.']],
      en: [['P_{mech}', 'mechanical power in W that arrives at the load.'], ['M_L·ω', 'load torque in N·m times speed in rad/s.']],
    }),
    p({
      de: 'Mit 12 V und 10 mNm: $P_{el} = 12·0,467 ≈ 5,6$ W und $P_{mech} = 0,01·403 ≈ 4,0$ W. Rund 1,6 W fehlen. Wo sind sie?',
      en: 'With 12 V and 10 mNm: $P_{el} = 12·0.467 ≈ 5.6$ W and $P_{mech} = 0.01·403 ≈ 4.0$ W. About 1.6 W is missing. Where is it?',
    }),
    steps({
      de: [
        'Spannungsgleichung mal $i$: $U·i = R·i^2 + k_e·ω·i$.',
        'Momentengleichung mal $ω$: $k_m·i·ω = C_r·ω^2 + M_L·ω$.',
        'Die Zahlen $k_e$ und $k_m$ sind gleich. Also ist $k_e·ω·i$ dasselbe wie $k_m·i·ω$.',
        'Zweite Zeile in die erste einsetzen: $U·i = R·i^2 + C_r·ω^2 + M_L·ω$.',
      ],
      en: [
        'Voltage equation times $i$: $U·i = R·i^2 + k_e·ω·i$.',
        'Torque equation times $ω$: $k_m·i·ω = C_r·ω^2 + M_L·ω$.',
        'The numbers $k_e$ and $k_m$ are equal. So $k_e·ω·i$ is the same as $k_m·i·ω$.',
        'Insert the second line into the first: $U·i = R·i^2 + C_r·ω^2 + M_L·ω$.',
      ],
    }),
    formula('$P_{el} = P_{mech} + R·i^2 + C_r·ω^2$', {
      de: [['R·i^2', 'Kupferverlust in W: Der Strom heizt die Wicklung.'], ['C_r·ω^2', 'Reibverlust in W: Lager und Bürsten werden warm.']],
      en: [['R·i^2', 'copper loss in W: the current heats the winding.'], ['C_r·ω^2', 'friction loss in W: bearings and brushes get warm.']],
    }),
    p({
      de: 'Probe: Kupfer $5·0,467^2 ≈ 1,1$ W, Reibung $3·10^{-6}·403^2 ≈ 0,5$ W. Zusammen $4,0 + 1,1 + 0,5 = 5,6$ W. Nichts ist verschwunden.',
      en: 'Check: copper $5·0.467^2 ≈ 1.1$ W, friction $3·10^{-6}·403^2 ≈ 0.5$ W. Together $4.0 + 1.1 + 0.5 = 5.6$ W. Nothing has disappeared.',
    }),

    h({ de: 'Wo gibt der Motor am meisten ab?', en: 'Where does the motor deliver most?' }),
    p({
      de: 'Im Stillstand ist $ω = 0$, also $P_{mech} = 0$. Im Leerlauf ist $M_L = 0$, also wieder $P_{mech} = 0$. Dazwischen liegt ein Bogen, eine Parabel. Ihr höchster Punkt liegt genau in der Mitte.',
      en: 'At standstill $ω = 0$, so $P_{mech} = 0$. At no load $M_L = 0$, so again $P_{mech} = 0$. In between there is an arch, a parabola. Its highest point is exactly in the middle.',
    }),
    steps({
      de: [
        'In der Mitte ist die Drehzahl $[[ω_0|2]]$. Auf der Geraden ist dort auch das Moment halb: $[[M_{max}|2]]$.',
        'Malnehmen: $P_{max} = [[M_{max}|2]]·[[ω_0|2]] = [[M_{max}·ω_0|4]]$.',
        '$M_{max} = [[k_m·U|R]]$ und $ω_0 = [[k_m·U|k_e·k_m + C_r·R]]$ einsetzen. Fertig.',
      ],
      en: [
        'In the middle the speed is $[[ω_0|2]]$. On the straight line the torque is also half there: $[[M_{max}|2]]$.',
        'Multiply: $P_{max} = [[M_{max}|2]]·[[ω_0|2]] = [[M_{max}·ω_0|4]]$.',
        'Insert $M_{max} = [[k_m·U|R]]$ and $ω_0 = [[k_m·U|k_e·k_m + C_r·R]]$. Done.',
      ],
    }),
    formula('$P_{max} = [[k_m^2·U^2|4·R·(k_e·k_m + C_r·R)]]$', {
      de: [['P_{max}', 'größte mechanische Leistung in W, bei $ω = ω_0/2$.'], ['U^2', 'doppelte Spannung bringt vierfache Leistung.']],
      en: [['P_{max}', 'largest mechanical power in W, at $ω = ω_0/2$.'], ['U^2', 'twice the voltage gives four times the power.']],
    }),
    p({
      de: 'Bei 12 V: $P_{max} = [[0,024^2·12^2|4·5·0,000591]] = [[0,0829|0,01182]] ≈ 7,0$ W, und zwar bei 244 rad/s.',
      en: 'At 12 V: $P_{max} = [[0.024^2·12^2|4·5·0.000591]] = [[0.0829|0.01182]] ≈ 7.0$ W, namely at 244 rad/s.',
    }),

    h({ de: 'Der Wirkungsgrad', en: 'The efficiency' }),
    formula('$η = [[P_{mech}|P_{el}]]$', {
      de: [['η', 'Wirkungsgrad (gesprochen: eta), ohne Einheit. 1 wäre perfekt, 0 heißt: alles wird Wärme.']],
      en: [['η', 'efficiency (Wirkungsgrad, say: eta), without unit. 1 would be perfect, 0 means: all becomes heat.']],
    }),
    p({
      de: 'Mit 12 V und 10 mNm: $η = [[4,03|5,60]] ≈ 0,72$. Von 100 J aus der Quelle kommen also 72 J an der Last an.',
      en: 'With 12 V and 10 mNm: $η = [[4.03|5.60]] ≈ 0.72$. So out of 100 J from the supply, 72 J arrive at the load.',
    }),
    p({
      de: 'Der beste Wert liegt bei 12 V bei 72,5 %, und zwar bei 420 rad/s. Das sind 86 % der Leerlaufdrehzahl. Bei der größten Leistung, also 244 rad/s, sind es nur 47,5 %.',
      en: 'The best value at 12 V is 72.5 %, at 420 rad/s. That is 86 % of the no-load speed. At the largest power, at 244 rad/s, it is only 47.5 %.',
    }),
    p({
      de: 'Der Grund ist der Strom. Bei hoher Drehzahl ist er klein, und $R·i^2$ wird sehr klein. Darum lässt man Motoren lieber schnell mit wenig Last laufen.',
      en: 'The reason is the current. At high speed it is small, and $R·i^2$ becomes very small. That is why motors should rather run fast with little load.',
    }),

    h({ de: 'Zahlen aus dem Datenblatt', en: 'Numbers from the data sheet' }),
    p({
      de: 'Datenblätter nennen die Drehzahl $n$ in Umdrehungen pro Minute (min⁻¹). Eine Umdrehung sind $2π$ rad, eine Minute sind 60 s.',
      en: 'Data sheets give the speed $n$ in revolutions per minute (min⁻¹, rpm). One revolution is $2π$ rad, one minute is 60 s.',
    }),
    formula('$ω = [[2π·n|60]]$', {
      de: [['ω', 'Drehzahl in rad/s.'], ['n', 'Drehzahl in min⁻¹.']],
      en: [['ω', 'speed in rad/s.'], ['n', 'speed in min⁻¹.']],
    }),
    p({
      de: 'Beispiel: $n = 3000$ min⁻¹ ergibt $ω = [[2π·3000|60]] ≈ 314$ rad/s.',
      en: 'Example: $n = 3000$ min⁻¹ gives $ω = [[2π·3000|60]] ≈ 314$ rad/s.',
    }),
    p({
      de: 'Oft steht dort auch die <b>Drehzahlkonstante</b> $k_n$. Sie sagt, wie viele min⁻¹ ein Volt Gegenspannung bringt. Daraus bekommst du $k_e$.',
      en: 'Often you also find the <b>speed constant</b> (Drehzahlkonstante) $k_n$. It says how many min⁻¹ one volt of back-EMF gives. From it you get $k_e$.',
    }),
    steps({
      de: [
        'Bei 1 V Gegenspannung ist $n = k_n·1$ V.',
        'Umrechnen in rad/s: $ω = [[2π·k_n|60]]$ bei 1 V.',
        '$k_e$ ist Volt je rad/s. Also 1 V durch dieses $ω$ teilen, der Bruch dreht sich um.',
      ],
      en: [
        'At 1 V of back-EMF, $n = k_n·1$ V.',
        'Convert to rad/s: $ω = [[2π·k_n|60]]$ at 1 V.',
        '$k_e$ is volts per rad/s. So divide 1 V by this $ω$, the fraction flips.',
      ],
    }),
    formula('$k_e = [[60|2π·k_n]]$', {
      de: [['k_n', 'Drehzahlkonstante in min⁻¹/V.'], ['k_e', 'Generatorkonstante in V·s, als Zahl gleich $k_m$ in N·m/A.']],
      en: [['k_n', 'speed constant in min⁻¹/V.'], ['k_e', 'generator constant in V·s, the same number as $k_m$ in N·m/A.']],
    }),
    p({
      de: 'Für $k_n = 398$ min⁻¹/V: $k_e = [[60|2π·398]] ≈ 0,024$ V·s. Das ist unser Beispielmotor.',
      en: 'For $k_n = 398$ min⁻¹/V: $k_e = [[60|2π·398]] ≈ 0.024$ V·s. That is our example motor.',
    }),

    example({
      title: { de: 'Alles zusammen: 12 V und 20 mNm', en: 'All together: 12 V and 20 mNm' },
      given: {
        de: ['$U = 12$ V', '$M_L = 0,02$ N·m', '$R = 5 Ω$', '$k_e = k_m = 0,024$', '$C_r = 3·10^{-6}$ N·m·s'],
        en: ['$U = 12$ V', '$M_L = 0.02$ N·m', '$R = 5 Ω$', '$k_e = k_m = 0.024$', '$C_r = 3·10^{-6}$ N·m·s'],
      },
      steps: {
        de: [
          'Unterer Teil der Brüche: $0,024^2 + 3·10^{-6}·5 = 0,000591$.',
          'Strom: $i_a = [[3·10^{-6}·12 + 0,024·0,02|0,000591]] = [[0,000516|0,000591]] ≈ 0,873$ A.',
          'Drehzahl: $ω_a = [[0,024·12 − 5·0,02|0,000591]] = [[0,188|0,000591]] ≈ 318$ rad/s.',
          'Aufgenommen: $P_{el} = 12·0,873 ≈ 10,5$ W.',
          'Abgegeben: $P_{mech} = 0,02·318 ≈ 6,36$ W.',
          'Wirkungsgrad: $η = [[6,36|10,48]] ≈ 0,61$.',
          'Probe: Kupfer $5·0,873^2 ≈ 3,81$ W, Reibung $3·10^{-6}·318^2 ≈ 0,30$ W. Die Summe mit 6,36 W ist wieder etwa 10,5 W.',
        ],
        en: [
          'Lower part of the fractions: $0.024^2 + 3·10^{-6}·5 = 0.000591$.',
          'Current: $i_a = [[3·10^{-6}·12 + 0.024·0.02|0.000591]] = [[0.000516|0.000591]] ≈ 0.873$ A.',
          'Speed: $ω_a = [[0.024·12 − 5·0.02|0.000591]] = [[0.188|0.000591]] ≈ 318$ rad/s.',
          'Taken in: $P_{el} = 12·0.873 ≈ 10.5$ W.',
          'Delivered: $P_{mech} = 0.02·318 ≈ 6.36$ W.',
          'Efficiency: $η = [[6.36|10.48]] ≈ 0.61$.',
          'Check: copper $5·0.873^2 ≈ 3.81$ W, friction $3·10^{-6}·318^2 ≈ 0.30$ W. The sum with 6.36 W is again about 10.5 W.',
        ],
      },
      result: {
        de: '$i_a ≈ 0,873$ A, $ω_a ≈ 318$ rad/s (3038 min⁻¹), $P_{el} ≈ 10,5$ W, $P_{mech} ≈ 6,4$ W, $η ≈ 61$ %',
        en: '$i_a ≈ 0.873$ A, $ω_a ≈ 318$ rad/s (3038 min⁻¹), $P_{el} ≈ 10.5$ W, $P_{mech} ≈ 6.4$ W, $η ≈ 61$ %',
      },
    }),
    note({
      de: [
        'Arbeitspunkt: Alle Ableitungen sind null, $L$ und $J$ fallen weg.',
        'Die Kennlinie läuft von $M_{max} = k_m·U/R$ links zu $ω_0$ rechts. Punkte darunter sind möglich.',
        'Größte Leistung bei halber Leerlaufdrehzahl. Bester Wirkungsgrad weit darüber.',
      ],
      en: [
        'Operating point: all derivatives are zero, $L$ and $J$ drop out.',
        'The line runs from $M_{max} = k_m·U/R$ on the left to $ω_0$ on the right. Points below it are possible.',
        'Largest power at half the no-load speed. Best efficiency far above that.',
      ],
    }),

    quiz([
      {
        q: { de: 'Wie groß ist das Anhaltemoment bei $U = 9$ V? ($k_m = 0,024$ N·m/A, $R = 5 Ω$)', en: 'How large is the stall torque at $U = 9$ V? ($k_m = 0.024$ N·m/A, $R = 5 Ω$)' },
        answer: 43.2, unit: 'mNm', decimals: 1,
        why: { de: '$M_{max} = [[k_m·U|R]] = [[0,024·9|5]] = 0,0432$ N·m. Mal 1000 sind das 43,2 mNm.', en: '$M_{max} = [[k_m·U|R]] = [[0.024·9|5]] = 0.0432$ N·m. Times 1000 this is 43.2 mNm.' },
      },
      {
        q: { de: 'Ein Datenblatt nennt $k_n = 250$ min⁻¹/V. Wie groß ist $k_e$?', en: 'A data sheet gives $k_n = 250$ min⁻¹/V. How large is $k_e$?' },
        answer: 0.0382, unit: 'V·s', decimals: 4,
        why: { de: '$k_e = [[60|2π·250]] ≈ 0,0382$ V·s.', en: '$k_e = [[60|2π·250]] ≈ 0.0382$ V·s.' },
      },
      {
        q: { de: 'Unser Motor hat höchstens 12 V. Verlangt sind 250 rad/s bei 30 mNm. Geht das?', en: 'Our motor has at most 12 V. Required are 250 rad/s at 30 mNm. Is that possible?' },
        options: {
          de: ['Nein, der Punkt liegt knapp über der Linie', 'Ja, denn 30 mNm ist kleiner als $M_{max}$', 'Ja, denn 250 rad/s ist kleiner als $ω_0$'],
          en: ['No, the point lies just above the line', 'Yes, because 30 mNm is less than $M_{max}$', 'Yes, because 250 rad/s is less than $ω_0$'],
        },
        correct: 0,
        why: { de: 'Bei 250 rad/s schafft er $57,6 − 0,1182·250 ≈ 28,1$ mNm. Das reicht nicht für 30 mNm. Einzeln prüfen genügt nicht, beide Werte gelten zugleich.', en: 'At 250 rad/s it manages $57.6 − 0.1182·250 ≈ 28.1$ mNm. That is not enough for 30 mNm. Checking each value alone is not enough, both apply at once.' },
      },
      {
        q: { de: 'Bei welcher Drehzahl gibt der Motor bei $U = 9$ V die größte Leistung ab? ($ω_0 = 365$ rad/s)', en: 'At which speed does the motor deliver the most power at $U = 9$ V? ($ω_0 = 365$ rad/s)' },
        answer: 182.7, unit: 'rad/s', decimals: 0,
        why: { de: 'Die Parabel hat ihren höchsten Punkt in der Mitte: $[[ω_0|2]] = [[365|2]] ≈ 183$ rad/s.', en: 'The parabola has its highest point in the middle: $[[ω_0|2]] = [[365|2]] ≈ 183$ rad/s.' },
      },
    ]),
  ],
};
