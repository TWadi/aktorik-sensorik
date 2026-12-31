// A10 — Position control: position plant, P controller, why it rings, cascade with inner speed loop.

import { h, p, anim, formula, tryIt, note, steps, example, quiz, table } from '../core/dsl.js';
import { Trace } from '../core/draw.js';
import { EXAMPLE_MOTOR } from '../physics/dcmotor.js';
import { pPositionLoop, cascadeLoop } from '../physics/design.js';
import { overshootOf } from '../physics/lti.js';
import {
  toDeg, toRad, runPosition, motionPhase, cascadeSignals, dialAngle, shortestTurn, angleRange, pickScale,
} from '../physics/poscontrol.js';

const P = EXAMPLE_MOTOR;
const I_MAX = 1; // A, limit of the drive
const REST = { i: 0, w: 0, phi: 0 };
const clampTo = (v, a, b) => Math.min(b, Math.max(a, v));

/** Slider that walks through a list of round values (used as a logarithmic slider). */
function listSlider(st, { label, list, value, unit }) {
  const s = st.slider({
    label, min: 0, max: list.length - 1, step: 1, value: list.indexOf(value),
    fmt: (k) => `${st.num(list[k])} ${unit}`,
  });
  return { get value() { return list[s.value]; } };
}

// ------------------------------------------------------------------ animation 1: position the pointer
const SPAN = 8; // seconds shown in the plots
const TARGET_MAX = 350; // degrees
const FIRST_MOVE = 90; // degrees, starts by itself after one second
const KICK = { Ml: -0.3e-3, time: 0.05 }; // N·m (negative load = push forward), s
const KP_LIST = [1e-4, 1.25e-4, 1.5e-4, 2e-4, 2.5e-4, 3e-4, 4e-4, 5e-4, 6e-4, 8e-4, 1e-3, 1.25e-3, 1.5e-3, 2e-3, 2.5e-3, 3e-3, 4e-3, 5e-3, 6e-3, 8e-3, 0.01, 0.0125, 0.015, 0.02];
const KW_LIST = [5e-4, 6e-4, 8e-4, 1e-3, 1.25e-3, 1.5e-3, 2e-3, 2.5e-3, 3e-3, 4e-3, 5e-3, 6e-3, 8e-3, 0.01, 0.0125, 0.015, 0.02, 0.025, 0.03, 0.04, 0.05];
const MA_SCALES = [0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000]; // full scale of the current plot in mA

// left   16..330: header y 28 · dial centre (173, 205), r 112, target marker r 114..125, labels r 142
//                 (so y 57..353) · current bar x 40..306, y 392..404, scale text y 421
// right 400..740: angle plot y 44..236 (title and legend y 36) · current plot y 306..382
//                 (title y 298, tick labels y 397, time title y 413)
const DIAL = { x: 173, y: 205, r: 112 };

function drawDial(st, targetDeg, actualDeg, kicked) {
  const { D, C, t } = st;
  const { x, y, r } = DIAL;
  const at = (deg, rad) => [x + rad * Math.sin(toRad(deg)), y - rad * Math.cos(toRad(deg))];
  D.text(t({ de: `Ziel φ_{soll} = ${st.fix(targetDeg, 0)}°`, en: `target φ_{soll} = ${st.fix(targetDeg, 0)}°` }), 24, 28, { size: 14, bold: true });
  D.text(t({ de: `Ist φ = ${st.fix(actualDeg, 1)}°`, en: `actual φ = ${st.fix(actualDeg, 1)}°` }), 330, 28, { size: 14, bold: true, align: 'right', col: C.w });
  D.circle(x, y, r, { fill: C.panel, stroke: C.ink, lw: 2 });
  for (let deg = 0; deg < 360; deg += 10) {
    const big = deg % 30 === 0;
    D.line(...at(deg, r - (big ? 12 : 6)), ...at(deg, r - 1), C.dim, big ? 2 : 1);
    if (big) D.text(`${deg}°`, ...at(deg, 142), { size: 12, col: C.dim, align: 'center', base: 'middle' });
  }
  D.poly([at(targetDeg, r + 2), at(targetDeg - 4, r + 13), at(targetDeg + 4, r + 13)], C.ink, 1, { close: true, fill: C.ink });
  D.line(x, y, ...at(targetDeg, r - 16), C.faint, 2, [5, 5]);
  if (kicked) D.arcArrow(x, y, 46, -Math.PI * 0.85, -Math.PI * 0.15, C.M, 4);
  D.line(x, y, ...at(actualDeg, r - 16), C.w, 6);
  D.circle(x, y, 9, { fill: C.ink });
}

function drawCurrentBar(st, i) {
  const { D, C, t } = st;
  D.bar(40, 392, 266, 12, i / I_MAX, C.i, { signed: true, label: t({ de: 'Strom i', en: 'current i' }), value: `${st.fix(i * 1000, 1)} mA` });
  D.text('−1 A', 40, 421, { size: 12, col: C.dim });
  D.text('0', 173, 421, { size: 12, col: C.dim, align: 'center' });
  D.text('+1 A', 306, 421, { size: 12, col: C.dim, align: 'right' });
}

function drawPositionPlots(st, time, traces, kickAt) {
  const { D, C, t } = st;
  const x0 = time - SPAN;
  const seen = (tr) => tr.pts.filter(([tx]) => tx >= x0);
  const xt = [0, 2, 4, 6, 8].map((k) => x0 + k);

  const phi = seen(traces.phi), current = seen(traces.i);
  const range = angleRange(phi.map(([, v]) => v));
  const mA = D.map({ x: 400, y: 44, w: 340, h: 192, x0, x1: time, y0: range.lo, y1: range.hi });
  D.axes(mA, { xt, yt: range.ticks, xf: () => '', yf: (v) => `${st.fix(v, 0)}°`, yl: t({ de: 'Winkel in Grad', en: 'angle in degrees' }) });
  D.legend([['φ_{soll}', C.ink], ['φ', C.w]], 640, 36);
  D.series(mA, seen(traces.set), C.ink, 1.8, [6, 4]);
  D.series(mA, phi, C.w, 2.6);
  const kx = kickAt === null ? 0 : mA.X(kickAt);
  if (kx > mA.x + 52) {
    D.line(kx, mA.y, kx, mA.y + mA.h, C.M, 1.5, [3, 4]);
    D.text(t({ de: 'Stoß', en: 'push' }), kx - 8, mA.y + mA.h - 9, { size: 12, align: 'right', bold: true, col: C.M, bg: C.panel });
  }

  const full = pickScale(current.reduce((m, [, v]) => Math.max(m, Math.abs(v)), 0), MA_SCALES);
  const mI = D.map({ x: 400, y: 306, w: 340, h: 76, x0, x1: time, y0: -1.2 * full, y1: 1.2 * full });
  D.axes(mI, { xt, yt: [-full, 0, full], xf: (v) => st.fix(v - time, 0), yf: (v) => st.num(v), yl: t({ de: 'Strom i in mA', en: 'current i in mA' }), xl: t({ de: 'Zeit in s (0 = jetzt)', en: 'time in s (0 = now)' }) });
  if (full === I_MAX * 1000) {
    D.hline(mI, full, C.bad); D.hline(mI, -full, C.bad);
    D.text(t({ de: 'gestrichelt: Grenze ±1 A', en: 'dashed: limit ±1 A' }), 740, 298, { size: 12, align: 'right', col: C.dim });
  }
  D.series(mI, current, C.i, 2.2);
}

const positionAnim = {
  id: 'a10-position',
  title: { de: 'Stell den Zeiger auf den richtigen Winkel', en: 'Move the pointer to the right angle' },
  hint: {
    de: 'Echtzeit. Das Ziel stellst du mit dem Regler oder ziehst es auf der Scheibe. Es läuft von 0° bis 350° und nie über die 0° hinweg. $K_P$ wirkt nur beim P-Regler. $K_φ$ und $K_ω$ wirken nur bei der Kaskade. Der Stoß: 0,3 mNm für 50 ms.',
    en: 'Real time. Set the target with the slider or drag it on the dial. It runs from 0° to 350° and never across 0°. $K_P$ only acts with the P controller. $K_φ$ and $K_ω$ only act with the cascade. The push: 0.3 mNm for 50 ms.',
  },
  height: 440,
  build(st) {
    const { D, t } = st;
    let state = REST, time = 0, touched = false, kickLeft = 0, kickAt = null, peak = 0;
    let grab = null; // { last, raw } in degrees while the target is dragged
    const traces = { phi: new Trace(1400), set: new Trace(1400), i: new Trace(1400) };
    const newMove = () => { touched = true; peak = 0; };

    const modeS = st.select({
      label: { de: 'Regler', en: 'Controller' }, value: 'p', on: newMove,
      options: [{ v: 'p', label: { de: 'P-Regler', en: 'P controller' } }, { v: 'cascade', label: { de: 'Kaskade', en: 'Cascade' } }],
    });
    const targetS = st.slider({ label: { de: 'Ziel $φ_{soll}$', en: 'Target $φ_{soll}$' }, min: 0, max: TARGET_MAX, step: 5, value: 0, unit: '°', on: newMove });
    const setTarget = (deg) => {
      const next = Math.round(clampTo(deg, 0, TARGET_MAX) / 5) * 5;
      if (next === targetS.value) return;
      targetS.set(next);
      newMove();
    };
    st.button({ de: 'Sprung 0° ↔ 90°', en: 'Step 0° ↔ 90°' }, () => { setTarget(targetS.value === FIRST_MOVE ? 0 : FIRST_MOVE); st.play(); }, 'primary');
    st.button({ de: 'Stoß', en: 'Push' }, () => { kickLeft = KICK.time; kickAt = time; st.play(); });
    const kpS = listSlider(st, { label: { de: 'P-Regler: $K_P$', en: 'P controller: $K_P$' }, list: KP_LIST, value: 0.0125, unit: 'A/rad' });
    const kphiS = st.slider({ label: { de: 'Kaskade: $K_φ$', en: 'Cascade: $K_φ$' }, min: 1, max: 40, step: 0.25, value: 10, fmt: (v) => `${st.num(v, 4)} 1/s` });
    const kwS = listSlider(st, { label: { de: 'Kaskade: $K_ω$', en: 'Cascade: $K_ω$' }, list: KW_LIST, value: 0.002, unit: 'A·s/rad' });

    st.pointer({
      down(px, py) {
        const dist = Math.hypot(px - DIAL.x, py - DIAL.y);
        if (dist > DIAL.r + 16 || dist < 10) return;
        const deg = dialAngle(px, py, DIAL.x, DIAL.y);
        grab = { last: deg, raw: deg > 355 ? deg - 360 : deg }; // just left of 0° counts as 0°
        setTarget(grab.raw);
      },
      move(px, py, held) {
        if (!held || !grab || Math.hypot(px - DIAL.x, py - DIAL.y) < 10) return;
        const deg = dialAngle(px, py, DIAL.x, DIAL.y);
        grab = { last: deg, raw: grab.raw + shortestTurn(grab.last, deg) }; // unwrapped: no jump at 0°
        setTarget(grab.raw);
      },
      up() { grab = null; },
    });

    const advance = (dt, ctrl) => {
      const run = (span, Ml) => {
        const r = runPosition(state, ctrl, toRad(targetS.value), P, span, { iMax: I_MAX, Ml });
        state = r.state;
        return r.iPeak;
      };
      const kick = Math.min(dt, kickLeft);
      kickLeft -= kick;
      const a = run(kick, KICK.Ml), b = run(dt - kick, 0);
      const iPeak = Math.abs(a) > Math.abs(b) && kick > 0 ? a : b;
      peak = Math.max(peak, Math.abs(iPeak));
      time += dt;
      traces.phi.push(time, toDeg(state.phi));
      traces.set.push(time, targetS.value);
      traces.i.push(time, iPeak * 1000);
    };

    st.loop((dt) => {
      const isP = modeS.value === 'p';
      const ctrl = isP ? { kind: 'p', KP: kpS.value } : { kind: 'cascade', Kw: kwS.value, Kphi: kphiS.value };
      if (!touched && time >= 1) setTarget(FIRST_MOVE);
      if (dt > 0) advance(dt, ctrl);

      D.clear();
      drawDial(st, targetS.value, toDeg(state.phi), kickAt !== null && time - kickAt < 0.6);
      drawCurrentBar(st, state.i);
      drawPositionPlots(st, time, traces, kickAt);

      const { w0, D: damping } = isP ? pPositionLoop(P, ctrl.KP) : cascadeLoop(P, ctrl.Kw, ctrl.Kphi);
      const atLimit = peak >= I_MAX * 0.999;
      st.readout(`<b>${isP ? t({ de: 'P-Regler', en: 'P controller' }) : t({ de: 'Kaskade', en: 'cascade' })}</b>: $ω_0$ = <b>${st.fix(w0, 1)} rad/s</b> &nbsp;·&nbsp; $D$ = <b>${st.fix(damping, 2)}</b> &nbsp;·&nbsp; ${t({ de: 'Überschwingen laut $D$', en: 'overshoot from $D$' })}: <b>${st.fix(100 * overshootOf(damping), 0)} %</b> &nbsp;·&nbsp; <span class="i">$i$ = <b>${st.fix(state.i * 1000, 1)} mA</b></span> &nbsp;·&nbsp; ${t({ de: 'größter Strom dieser Fahrt', en: 'largest current of this move' })}: ${st.fix(peak * 1000, 1)} mA, ${atLimit
        ? t({ de: '<b>Grenze 1 A erreicht</b>', en: '<b>1 A limit reached</b>' })
        : t({ de: 'Grenze 1 A nicht erreicht', en: '1 A limit not reached' })}`);
    });
  },
};

// ------------------------------------------------------------------ animation 2: the cascade diagram
const SLOW = 1 / 5; // simulated seconds per real second
const HALF = 6; // real seconds between two target changes
const WINDOW = 12; // real seconds shown in the plots
const KPHI = 10; // 1/s, fixed here
const KW_SHORT = [5e-4, 1e-3, 1.5e-3, 2e-3, 3e-3, 5e-3, 0.01];

// Coordinate grid (760 × 460), nothing else may enter these lanes:
//   y  36, 60  caption (x 24..640) · dial centre (700, 60), radius 32, target marker up to radius 42
//   y 128      symbol of each signal, y 144 its value, both centred over the wire
//   y 170      main row: φ_soll 16 → sum 94 → K_φ 172..216 → sum 294 → K_ω 372..416
//              → motor 482..566 (y 148..192) → 1/s 632..676 → Φ 742; taps at x = 599 and x = 709
//   y 190, 202 signs below the summing points · y 208 captions below the blocks
//   y 236      inner feedback, right to left: tap 599 → up at x = 294 (label y 228)
//   y 286      outer feedback, right to left: tap 709 → up at x = 94  (label y 278)
//   y 342..412 plots: angle x 62..360, speed x 444..740 (titles y 334, time title y 443)
const ROW = 170;
const CAS_WIRES = [
  { kind: 'w', sig: 'phiSet', pts: [[16, ROW], [82, ROW]], label: 'φ_{soll}', lx: 49 },
  { kind: 'w', sig: 'e', pts: [[106, ROW], [172, ROW]], label: 'Δφ', lx: 139 },
  { kind: 'w', sig: 'wSet', pts: [[216, ROW], [282, ROW]], label: 'ω_{soll}', lx: 249 },
  { kind: 'w', sig: 'ew', pts: [[306, ROW], [372, ROW]], label: 'Δω', lx: 339 },
  { kind: 'i', sig: 'i', pts: [[416, ROW], [482, ROW]], label: 'i', lx: 449 },
  { kind: 'w', sig: 'w', pts: [[566, ROW], [632, ROW]], label: 'ω', lx: 599 },
  { kind: 'w', sig: 'phi', pts: [[676, ROW], [742, ROW]], label: 'φ', lx: 709 },
  { kind: 'w', sig: 'w', pts: [[599, ROW], [599, 236], [294, 236], [294, ROW + 12]] },
  { kind: 'w', sig: 'phi', pts: [[709, ROW], [709, 286], [94, 286], [94, ROW + 12]] },
];
const CAS_FULL = { phiSet: Math.PI / 2, e: Math.PI / 2, wSet: 16, ew: 16, i: 0.03, w: 10, phi: Math.PI / 2 };

function drawCascadeParts(st, Kw) {
  const { D, C, t } = st;
  const box = (x, w, half, caption) => {
    D.rect(x, ROW - half, w, 2 * half, { fill: C.panel, stroke: C.ink, lw: 2, r: 3 });
    D.text(caption, x + w / 2, 208, { size: 12, align: 'center', col: C.dim });
  };
  const inside = (text, x, y, size) => D.text(text, x, y, { size, bold: true, align: 'center', base: 'middle' });
  box(172, 44, 17, `${st.num(KPHI)} 1/s`);
  inside('K_φ', 194, ROW, 15);
  box(372, 44, 17, `${st.num(Kw)} A·s/rad`);
  inside('K_ω', 394, ROW, 15);
  box(482, 84, 22, 'Motor');
  inside('k_m', 524, ROW - 11, 14);
  D.line(494, ROW, 554, ROW, C.ink, 1.5);
  inside('J·s + C_r', 524, ROW + 10, 14);
  box(632, 44, 17, 'Integrator');
  inside('1/s', 654, ROW, 15);
  [94, 294].forEach((x) => {
    D.circle(x, ROW, 12, { fill: C.panel, stroke: C.ink, lw: 2 });
    D.text('+', x - 22, 190, { size: 15, bold: true, align: 'center' });
    D.text('−', x + 14, 202, { size: 15, bold: true, align: 'center' });
  });
  D.node(599, ROW, C.w);
  D.node(709, ROW, C.w);
  D.text(t({ de: 'innere Schleife: Drehzahl', en: 'inner loop: speed' }), 446, 228, { size: 13, align: 'center', bold: true });
  D.text(t({ de: 'äußere Schleife: Winkel', en: 'outer loop: angle' }), 400, 278, { size: 13, align: 'center', bold: true });
}

const PHASE_TEXT = {
  drive: [
    { de: 'Antreiben: ω ist noch kleiner als ω_{soll}', en: 'Driving: ω is still smaller than ω_{soll}' },
    { de: 'Der Strom wirkt in Drehrichtung.', en: 'The current acts in the direction of rotation.' },
  ],
  brake: [
    { de: 'Bremsen: ω ist größer als ω_{soll}', en: 'Braking: ω is larger than ω_{soll}' },
    { de: 'Der Strom wirkt gegen die Drehung. Das beruhigt die Fahrt.', en: 'The current acts against the rotation. That calms the move.' },
  ],
  rest: [
    { de: 'Angekommen: Alle Fehler sind null', en: 'Arrived: all errors are zero' },
    { de: 'Kein Fehler, kein Strom, keine Drehung.', en: 'No error, no current, no rotation.' },
  ],
};

const cascadeAnim = {
  id: 'a10-cascade',
  title: { de: 'Die Kaskade: eine Schleife in der anderen', en: 'The cascade: one loop inside the other' },
  hint: {
    de: 'Zeitlupe, 5-mal langsamer. Das Ziel wechselt immer zwischen 0° und 90°. Schnelle Punkte bedeuten einen großen Betrag. „Größer“ meint hier den Betrag, auch auf dem Rückweg.',
    en: 'Slow motion, 5 times slower. The target keeps changing between 0° and 90°. Fast dots mean a large size. “Larger” refers to the size here, also on the way back.',
  },
  height: 460,
  build(st) {
    const { D, C, t } = st;
    let state = REST, time = 0;
    let flow = CAS_WIRES.map(() => 0);
    const traces = { phi: new Trace(2000), set: new Trace(2000), w: new Trace(2000), wSet: new Trace(2000) };
    const kwS = listSlider(st, { label: { de: 'Innere Schleife: $K_ω$', en: 'Inner loop: $K_ω$' }, list: KW_SHORT, value: 0.002, unit: 'A·s/rad' });

    const deg = (v) => `${st.fix(toDeg(v), 0)}°`;
    const speed = (v) => `${st.fix(v, 1)} rad/s`;
    const FORMAT = { phiSet: deg, e: deg, wSet: speed, ew: speed, w: speed, phi: deg, i: (v) => `${st.fix(v * 1000, 1)} mA` };

    const drawWire = (wire, k, sig) => {
      const n = wire.pts.length;
      const col = C[wire.kind];
      if (n > 2) D.wire(wire.pts.slice(0, n - 1), col, 2.2);
      D.arrow(...wire.pts[n - 2], ...wire.pts[n - 1], col, 2.2);
      D.flow(wire.pts, flow[k], { col, r: 3.2, gap: 25 });
      if (!wire.label) return;
      D.text(wire.label, wire.lx, 128, { size: 15, bold: true, align: 'center', col });
      D.text(FORMAT[wire.sig](sig[wire.sig]), wire.lx, 144, { size: 12, align: 'center' });
    };

    const drawMiniDial = (sig) => {
      const x = 700, y = 60, r = 32;
      const at = (a, rad) => [x + rad * Math.sin(a), y - rad * Math.cos(a)];
      D.circle(x, y, r, { fill: C.panel, stroke: C.ink, lw: 2 });
      D.poly([at(sig.phiSet, r + 2), at(sig.phiSet - 0.14, r + 10), at(sig.phiSet + 0.14, r + 10)], C.ink, 1, { close: true, fill: C.ink });
      D.line(x, y, ...at(sig.phi, r - 5), C.w, 4);
      D.circle(x, y, 4, { fill: C.ink });
    };

    const drawPlots = () => {
      const x0 = time - WINDOW, x1 = time;
      const xl = t({ de: 'Zeit → (Zeitlupe)', en: 'time → (slow motion)' });
      const mA = D.map({ x: 62, y: 342, w: 298, h: 70, x0, x1, y0: -45, y1: 135 });
      D.axes(mA, { xt: [], yt: [0, 90], yf: (v) => `${v}°`, yl: t({ de: 'Winkel in Grad', en: 'angle in degrees' }), xl });
      D.legend([['φ_{soll}', C.ink], ['φ', C.w]], 262, 334);
      D.series(mA, traces.set.pts, C.ink, 1.8, [6, 4]);
      D.series(mA, traces.phi.pts, C.w, 2.6);
      const mW = D.map({ x: 444, y: 342, w: 296, h: 70, x0, x1, y0: -20, y1: 20 });
      D.axes(mW, { xt: [], yt: [-10, 0, 10], yf: (v) => st.fix(v, 0), yl: t({ de: 'Drehzahl in rad/s', en: 'speed in rad/s' }), xl });
      D.legend([['ω_{soll}', C.ink], ['ω', C.w]], 638, 334);
      D.series(mW, traces.wSet.pts, C.ink, 1.8, [6, 4]);
      D.series(mW, traces.w.pts, C.w, 2.6);
    };

    st.loop((dt) => {
      const ctrl = { kind: 'cascade', Kw: kwS.value, Kphi: KPHI };
      if (dt > 0) time += dt;
      const phiSet = Math.floor((time + HALF - 1) / HALF) % 2 === 1 ? Math.PI / 2 : 0; // first move after 1 s
      if (dt > 0) state = runPosition(state, ctrl, phiSet, P, dt * SLOW, { iMax: I_MAX }).state;
      const sig = cascadeSignals(state, ctrl, phiSet, I_MAX);
      if (dt > 0) {
        traces.phi.push(time, toDeg(sig.phi)); traces.set.push(time, toDeg(phiSet));
        traces.w.push(time, sig.w); traces.wSet.push(time, sig.wSet);
      }
      flow = flow.map((v, k) => v + Math.min(1, Math.abs(sig[CAS_WIRES[k].sig]) / CAS_FULL[CAS_WIRES[k].sig]) * 60 * dt);

      D.clear();
      const [head, detail] = PHASE_TEXT[motionPhase({ i: sig.i, w: sig.w }, sig.e)];
      D.text(t(head), 24, 36, { size: 17, bold: true });
      D.text(t(detail), 24, 60, { size: 13, col: C.dim });
      drawMiniDial(sig);
      CAS_WIRES.forEach((wire, k) => drawWire(wire, k, sig));
      drawCascadeParts(st, ctrl.Kw);
      drawPlots();

      const loop = cascadeLoop(P, ctrl.Kw, KPHI);
      const sub = (v) => (v < 0 ? `(${st.fix(v, 1)})` : st.fix(v, 1));
      st.readout(`$i = K_ω·(ω_{soll} − ω)$ = ${st.num(ctrl.Kw)} · (${st.fix(sig.wSet, 1)} − ${sub(sig.w)}) = <span class="i"><b>${st.fix(sig.i * 1000, 1)} mA</b></span> &nbsp;·&nbsp; $ω_0$ = <b>${st.fix(loop.w0, 1)} rad/s</b> &nbsp;·&nbsp; $D$ = <b>${st.fix(loop.D, 2)}</b>`);
    });
  },
};

// ------------------------------------------------------------------ the sheet
export default {
  id: 'a10',
  blocks: [
    h({ de: 'Der Motor soll an einen Ort', en: 'The motor has to reach a place' }),
    p({
      de: 'Bisher haben wir die Drehzahl geregelt. Jetzt zählt der <b>Winkel</b> $φ$, gemessen in rad oder Grad. Ein Greifer oder eine Klappe soll genau an einer Stelle stehen bleiben.',
      en: 'So far we have controlled the speed. Now the <b>angle</b> $φ$ counts, measured in rad or degrees. A gripper or a flap should stop at exactly one place.',
    }),
    p({
      de: 'Der einfachste Regler ist ein <b>P-Regler</b>. Er schaut nur auf den Fehler: Wie weit ist es noch bis zum Ziel? Ein großer Fehler gibt viel Strom.',
      en: 'The simplest controller is a <b>P controller</b> (P-Regler). It only looks at the error: how far is it to the target? A large error gives a large current.',
    }),
    formula('$i = K_P·(φ_{soll} − φ)$', {
      de: [['i', 'Strom, den der Regler dem Motor vorgibt, in A.'], ['K_P', 'Reglerverstärkung in A/rad: So viel Strom gibt es pro rad Fehler.'], ['φ_{soll}', 'Zielwinkel (Sollwert) in rad.'], ['φ', 'Winkel, den der Motor gerade hat (Istwert), in rad.'], ['φ_{soll} − φ', 'der Fehler, in rad. Wir nennen ihn auch $Δφ$ („Delta phi“).']],
      en: [['i', 'current that the controller demands from the motor drive, in A.'], ['K_P', 'controller gain in A/rad: this much current per rad of error.'], ['φ_{soll}', 'target angle (setpoint, Sollwert) in rad.'], ['φ', 'angle that the motor has right now (actual value, Istwert), in rad.'], ['φ_{soll} − φ', 'the error, in rad. We also call it $Δφ$ (“delta phi”).']],
    }),
    p({
      de: 'Zahlen: 90° sind 1,571 rad. Mit $K_P = 0,0125$ A/rad fließen $0,0125·1,571 = 0,0196$ A, also 19,6 mA. Der zweite Regler in der Animation heißt <b>Kaskade</b>. Er kommt weiter unten.',
      en: 'Numbers: 90° is 1.571 rad. With $K_P = 0.0125$ A/rad the current is $0.0125·1.571 = 0.0196$ A, so 19.6 mA. The second controller in the animation is called <b>cascade</b> (Kaskade). It follows further down.',
    }),
    anim(positionAnim),
    tryIt({
      de: [
        'Schau die erste Fahrt an. Der Zeiger schießt bis etwa 167° und pendelt rund sechs Sekunden lang.',
        'Stell $K_P$ auf $1,25·10^{-4}$ A/rad und drück <b>Sprung</b>. Jetzt schwingt es wenig. Aber der Zeiger kriecht.',
        'Stell $K_P$ zurück auf 0,0125 und drück <b>Sprung</b>. Schalte mitten im Pendeln auf <b>Kaskade</b>. Sofort ist Ruhe.',
        'Drück bei beiden Reglern den <b>Stoß</b>. Vergleiche, wie weit der Zeiger ausweicht und wie lange er pendelt.',
      ],
      en: [
        'Watch the first move. The pointer shoots to about 167° and swings for around six seconds.',
        'Set $K_P$ to $1.25·10^{-4}$ A/rad and press <b>Step</b>. Now it swings little. But the pointer crawls.',
        'Set $K_P$ back to 0.0125 and press <b>Step</b>. Switch to <b>Cascade</b> in the middle of the swinging. It calms down at once.',
        'Press <b>Push</b> with both controllers. Compare how far the pointer moves away and how long it swings.',
      ],
    }),

    h({ de: 'Winkel ist gesammelte Drehzahl', en: 'Angle is collected speed' }),
    p({
      de: 'Der Winkel sammelt die Drehzahl $ω$ (in rad/s) über die Zeit auf. Das macht ein Integrator $1/s$, wie auf Blatt A07. $s$ ist wieder das Rechenzeichen für „ableiten“.',
      en: 'The angle collects the speed $ω$ (in rad/s) over time. An integrator $1/s$ does this, as on sheet A07. $s$ is again the symbol for “take the derivative”.',
    }),
    formula('$Φ = [[Ω|s]]$', {
      de: [['Φ', 'der Winkel $φ$ nach der Laplace-Transformation, darum groß geschrieben.'], ['Ω', 'die Drehzahl $ω$ nach der Transformation.'], ['1/s', 'aufsammeln über die Zeit; $s$ hat die Einheit 1/s (eins pro Sekunde).']],
      en: [['Φ', 'the angle $φ$ after the Laplace transform, therefore a capital letter.'], ['Ω', 'the speed $ω$ after the transform.'], ['1/s', 'collecting over time; $s$ has the unit 1/s (one per second).']],
    }),
    p({
      de: 'Zahlen: 2 Sekunden lang 10 rad/s ergeben 20 rad. Das sind gut drei Umdrehungen.',
      en: 'Numbers: 10 rad/s for 2 seconds gives 20 rad. That is a little more than three turns.',
    }),
    p({
      de: 'Mit einer <b>Spannung</b> als Eingang hätte die Strecke drei Speicher: Strom, Drehzahl und Winkel. Eine solche Strecke dritter Ordnung ist direkt nur mühsam zu regeln. Darum geben wir wie auf Blatt A06 den <b>Strom</b> vor.',
      en: 'With a <b>voltage</b> as input the plant would have three storages: current, speed and angle. Such a third-order plant is awkward to control directly. So we force the <b>current</b>, as on sheet A06.',
    }),

    h({ de: 'Weg 1: Erst die Strecke berechnen', en: 'Way 1: first calculate the plant' }),
    p({
      de: 'Die <b>Strecke</b> ist das, was geregelt wird: vom Strom zum Winkel. Wir starten beim Drehmoment. Eine Last gibt es noch nicht.',
      en: 'The <b>plant</b> (Strecke) is what we control: from current to angle. We start with the torque. There is no load yet.',
    }),
    formula('$J·[[dω|dt]] = k_m·i − C_r·ω$', {
      de: [['J', 'Trägheitsmoment des Rotors in kg·m²: So schwer lässt er sich beschleunigen.'], ['dω/dt', 'Änderung der Drehzahl pro Sekunde, in rad/s².'], ['k_m', 'Drehmomentkonstante in N·m/A: Moment pro Ampere.'], ['C_r', 'Reibkonstante in N·m·s: Reibmoment pro rad/s.']],
      en: [['J', 'moment of inertia of the rotor in kg·m²: how hard it is to accelerate.'], ['dω/dt', 'change of the speed per second, in rad/s².'], ['k_m', 'torque constant in N·m/A: torque per ampere.'], ['C_r', 'friction constant in N·m·s: friction torque per rad/s.']],
    }),
    steps({
      de: [
        'Laplace, aus $[[d|dt]]$ wird „mal $s$“: $J·s·Ω = k_m·I − C_r·Ω$.',
        'Beide Seiten durch $J$ teilen: $s·Ω = [[k_m|J]]·I − [[C_r|J]]·Ω$.',
        'Auf beiden Seiten $[[C_r|J]]·Ω$ addieren: $s·Ω + [[C_r|J]]·Ω = [[k_m|J]]·I$.',
        'Links $Ω$ ausklammern: $Ω·(s + [[C_r|J]]) = [[k_m|J]]·I$.',
        'Durch $I$ und durch die Klammer teilen: $[[Ω|I]] = [[k_m/J|s + C_r/J]]$.',
        'Der Winkel braucht noch einen Integrator. Also kommt unten ein „mal $s$“ dazu.',
      ],
      en: [
        'Laplace, $[[d|dt]]$ becomes “times $s$”: $J·s·Ω = k_m·I − C_r·Ω$.',
        'Divide both sides by $J$: $s·Ω = [[k_m|J]]·I − [[C_r|J]]·Ω$.',
        'Add $[[C_r|J]]·Ω$ on both sides: $s·Ω + [[C_r|J]]·Ω = [[k_m|J]]·I$.',
        'Factor out $Ω$ on the left: $Ω·(s + [[C_r|J]]) = [[k_m|J]]·I$.',
        'Divide by $I$ and by the bracket: $[[Ω|I]] = [[k_m/J|s + C_r/J]]$.',
        'The angle needs one more integrator. So a “times $s$” joins the bottom.',
      ],
    }),
    formula('$[[Φ|I]] = [[k_m/J|s·(s + C_r/J)]]$', {
      de: [['Φ/I', 'die Strecke: Winkel pro Strom.'], ['k_m/J', 'Beschleunigung pro Ampere, in rad/(s²·A).'], ['C_r/J', 'So stark bremst die Reibung, in 1/s.'], ['s·( … )', 'das einzelne $s$ ist der Integrator von der Drehzahl zum Winkel.']],
      en: [['Φ/I', 'the plant: angle per current.'], ['k_m/J', 'acceleration per ampere, in rad/(s²·A).'], ['C_r/J', 'how strongly the friction brakes, in 1/s.'], ['s·( … )', 'the single $s$ is the integrator from speed to angle.']],
    }),
    p({
      de: 'Zahlen unseres Motors: $k_m/J = 0,024/(3·10^{-6}) = 8000$ rad/(s²·A). Und $C_r/J = (3·10^{-6})/(3·10^{-6}) = 1$ 1/s.',
      en: 'Numbers of our motor: $k_m/J = 0.024/(3·10^{-6}) = 8000$ rad/(s²·A). And $C_r/J = (3·10^{-6})/(3·10^{-6}) = 1$ 1/s.',
    }),
    p({
      de: 'In Worten: Der Strom beschleunigt sehr kräftig. Die Reibung bremst nur ganz schwach. Das wird gleich zum Problem.',
      en: 'In words: the current accelerates very strongly. The friction brakes only very weakly. That will soon become a problem.',
    }),

    h({ de: 'Die Schleife schließen', en: 'Closing the loop' }),
    p({
      de: 'Wir nehmen die Regel von Blatt A07: $[[G|1 + G·H]]$. $G$ ist der Vorwärtsweg, $H$ der Rückweg. Der Winkel geht unverändert zurück, also ist $H = 1$.',
      en: 'We use the rule from sheet A07: $[[G|1 + G·H]]$. $G$ is the forward path, $H$ the feedback path. The angle goes back unchanged, so $H = 1$.',
    }),
    steps({
      de: [
        'Vorwärts liegen Regler und Strecke in Reihe: $G = K_P·[[k_m/J|s·(s + C_r/J)]]$.',
        'Zähler von $G$ kurz $Z$ nennen: $Z = K_P·k_m/J$.',
        'Nenner von $G$ kurz $N$ nennen: $N = s·(s + C_r/J)$. Dann ist $G = [[Z|N]]$.',
        'Zähler der Regel: $[[Z|N]]$. Nenner der Regel: $1 + [[Z|N]]$.',
        'Beide mal $N$: Oben steht $Z$. Unten steht $N + Z$.',
        'Klammer in $N$ auflösen: $N = s^2 + [[C_r|J]]·s$.',
        '$Z$ und $N$ wieder einsetzen. Fertig.',
      ],
      en: [
        'Forward, controller and plant are in series: $G = K_P·[[k_m/J|s·(s + C_r/J)]]$.',
        'Call the numerator of $G$ simply $Z$: $Z = K_P·k_m/J$.',
        'Call the denominator of $G$ simply $N$: $N = s·(s + C_r/J)$. Then $G = [[Z|N]]$.',
        'Numerator of the rule: $[[Z|N]]$. Denominator of the rule: $1 + [[Z|N]]$.',
        'Multiply both by $N$: the top is $Z$. The bottom is $N + Z$.',
        'Multiply out the bracket in $N$: $N = s^2 + [[C_r|J]]·s$.',
        'Put $Z$ and $N$ back in. Done.',
      ],
    }),
    formula('$[[Φ|Φ_{soll}]] = [[K_P·k_m/J|s^2 + (C_r/J)·s + K_P·k_m/J]]$', {
      de: [['Φ/Φ_{soll}', 'Istwinkel pro Zielwinkel, ohne Einheit.'], ['K_P·k_m/J', 'So stark zieht der Regler zum Ziel, in 1/s².'], ['(C_r/J)·s', 'der Teil mit $s$: Er bremst. Hier steht nur die Reibung.']],
      en: [['Φ/Φ_{soll}', 'actual angle per target angle, no unit.'], ['K_P·k_m/J', 'how strongly the controller pulls towards the target, in 1/s².'], ['(C_r/J)·s', 'the part with $s$: it brakes. Only friction appears here.']],
    }),
    p({
      de: 'Zahlen für $K_P = 0,0125$: $K_P·k_m/J = 0,0125·8000 = 100$. Der Nenner lautet dann $s^2 + 1·s + 100$.',
      en: 'Numbers for $K_P = 0.0125$: $K_P·k_m/J = 0.0125·8000 = 100$. The denominator is then $s^2 + 1·s + 100$.',
    }),

    h({ de: 'Tempo und Dämpfung ablesen', en: 'Reading off pace and damping' }),
    p({
      de: 'Wie auf Blatt A09 vergleichen wir den Nenner mit einer Standardform. Gleiche Plätze müssen gleich groß sein.',
      en: 'As on sheet A09, we compare the denominator with a standard form. Equal places must have equal size.',
    }),
    formula('$s^2 + 2·D·ω_0·s + ω_0^2$', {
      de: [['ω_0', 'Kennkreisfrequenz in rad/s: das Tempo des Kreises.'], ['D', 'Dämpfung, ohne Einheit: Unter 1 schwingt der Kreis über. Je kleiner, desto länger pendelt er.']],
      en: [['ω_0', 'natural frequency (Kennkreisfrequenz) in rad/s: the pace of the loop.'], ['D', 'damping (Dämpfung), no unit: below 1 the loop overshoots. The smaller, the longer it swings.']],
    }),
    steps({
      de: [
        'Teil ohne $s$: $ω_0^2 = K_P·k_m/J$.',
        'Wurzel ziehen: $ω_0 = √(K_P·k_m/J)$.',
        'Teil mit $s$: $2·D·ω_0 = C_r/J$.',
        'Durch $2·ω_0$ teilen: $D = [[C_r/J|2·ω_0]]$.',
      ],
      en: [
        'Part without $s$: $ω_0^2 = K_P·k_m/J$.',
        'Take the square root: $ω_0 = √(K_P·k_m/J)$.',
        'Part with $s$: $2·D·ω_0 = C_r/J$.',
        'Divide by $2·ω_0$: $D = [[C_r/J|2·ω_0]]$.',
      ],
    }),
    formula('$ω_0 = √(K_P·k_m/J)$ &emsp;&emsp; $D = [[C_r/J|2·ω_0]]$', {
      de: [['ω_0', 'wächst mit $K_P$: Der Kreis wird schneller.'], ['D', 'sinkt, wenn $ω_0$ wächst: Der Kreis pendelt mehr.']],
      en: [['ω_0', 'grows with $K_P$: the loop becomes faster.'], ['D', 'falls when $ω_0$ grows: the loop swings more.']],
    }),
    example({
      title: { de: 'P-Regler für die Dämpfung 0,5 auslegen', en: 'Designing the P controller for a damping of 0.5' },
      given: {
        de: ['$k_m/J = 8000$ rad/(s²·A)', '$C_r/J = 1$ 1/s', 'gewünscht: $D = 0,5$'],
        en: ['$k_m/J = 8000$ rad/(s²·A)', '$C_r/J = 1$ 1/s', 'wanted: $D = 0.5$'],
      },
      steps: {
        de: [
          'Aus $2·D·ω_0 = C_r/J$ folgt $ω_0 = [[C_r/J|2·D]]$.',
          'Einsetzen: $ω_0 = 1/(2·0,5) = 1$ rad/s.',
          'Aus $ω_0^2 = K_P·8000$ folgt $K_P = ω_0^2/8000$.',
          'Einsetzen: $K_P = 1/8000 = 1,25·10^{-4}$ A/rad.',
        ],
        en: [
          'From $2·D·ω_0 = C_r/J$ follows $ω_0 = [[C_r/J|2·D]]$.',
          'Insert: $ω_0 = 1/(2·0.5) = 1$ rad/s.',
          'From $ω_0^2 = K_P·8000$ follows $K_P = ω_0^2/8000$.',
          'Insert: $K_P = 1/8000 = 1.25·10^{-4}$ A/rad.',
        ],
      },
      result: { de: 'Der Kreis schwingt nur 16 % über. Aber mit 1 rad/s ist er sehr langsam: Das Ziel erreicht er erst nach 2,4 s.', en: 'The loop overshoots by only 16 %. But at 1 rad/s it is very slow: it first reaches the target after 2.4 s.' },
    }),

    h({ de: 'Warum kein Fehler übrig bleibt', en: 'Why no error remains' }),
    p({
      de: 'Bei der Drehzahl ließ der P-Regler einen Fehler übrig. Hier nicht, denn der Integrator steckt schon <b>in der Strecke</b>.',
      en: 'For the speed, the P controller left an error. Not here, because the integrator is already <b>inside the plant</b>.',
    }),
    steps({
      de: [
        'Der Motor ruht ohne Last nur, wenn kein Moment wirkt. Der Strom muss also null sein.',
        'Der Strom ist $K_P$ mal Fehler. Null Strom gibt es nur bei null Fehler.',
        'Also bleibt der Motor nur genau am Ziel stehen.',
        'Probe mit $s = 0$ (Endzustand): $[[K_P·k_m/J|K_P·k_m/J]] = 1$. Ist gleich Soll.',
      ],
      en: [
        'Without load the motor only rests when no torque acts. So the current must be zero.',
        'The current is $K_P$ times the error. Zero current is only possible with zero error.',
        'So the motor only stays at rest exactly at the target.',
        'Check with $s = 0$ (final state): $[[K_P·k_m/J|K_P·k_m/J]] = 1$. Actual equals target.',
      ],
    }),
    p({
      de: 'Zieht dauernd eine <b>Last</b> am Motor, braucht er im Stand Strom. Strom gibt es nur mit Fehler. Darum bleibt dann ein kleiner Fehler übrig.',
      en: 'If a <b>load</b> pulls on the motor all the time, it needs current at standstill. Current requires an error. So a small error then remains.',
    }),
    formula('$Δφ = [[M_L|k_m·K_P]]$', {
      de: [['Δφ', 'bleibender Fehler $φ_{soll} − φ$ in rad.'], ['M_L', 'Lastmoment in N·m.'], ['M_L/k_m', 'der Strom, der die Last hält, in A.'], ['K_P', 'Ein großes $K_P$ macht den Fehler klein.']],
      en: [['Δφ', 'remaining error $φ_{soll} − φ$ in rad.'], ['M_L', 'load torque in N·m.'], ['M_L/k_m', 'the current that holds the load, in A.'], ['K_P', 'a large $K_P$ makes the error small.']],
    }),
    p({
      de: 'Zahlen: $M_L = 0,02$ mNm braucht $0,02/0,024 = 0,833$ mA. Mit $K_P = 0,0125$ A/rad = 12,5 mA/rad folgt $0,833/12,5 = 0,067$ rad, also 3,8°.',
      en: 'Numbers: $M_L = 0.02$ mNm needs $0.02/0.024 = 0.833$ mA. With $K_P = 0.0125$ A/rad = 12.5 mA/rad we get $0.833/12.5 = 0.067$ rad, so 3.8°.',
    }),

    h({ de: 'Das Problem: Nur die Reibung bremst', en: 'The problem: only friction brakes' }),
    p({
      de: 'Der P-Regler hat nur einen Knopf. Drehst du ihn auf, wird der Kreis schnell und unruhig. Drehst du ihn zu, wird er ruhig und langsam.',
      en: 'The P controller has only one knob. Turn it up and the loop becomes fast and restless. Turn it down and it becomes calm and slow.',
    }),
    table({
      head: { de: ['$K_P$ in A/rad', '$ω_0$ in rad/s', '$D$', 'Überschwingen', 'Ziel zum ersten Mal erreicht'], en: ['$K_P$ in A/rad', '$ω_0$ in rad/s', '$D$', 'Overshoot', 'Target reached for the first time'] },
      rows: [
        [{ de: '$1,25·10^{-4}$', en: '$1.25·10^{-4}$' }, '1', { de: '0,5', en: '0.5' }, '16 %', { de: 'nach 2,4 s', en: 'after 2.4 s' }],
        [{ de: '0,002', en: '0.002' }, '4', { de: '0,125', en: '0.125' }, '67 %', { de: 'nach 0,43 s', en: 'after 0.43 s' }],
        [{ de: '0,0125', en: '0.0125' }, '10', { de: '0,05', en: '0.05' }, '85 %', { de: 'nach 0,16 s', en: 'after 0.16 s' }],
      ],
    }),
    p({
      de: 'Von oben nach unten wird $K_P$ 100-mal größer. $ω_0$ wächst nur mit der Wurzel, also 10-mal. Und $D$ wird 10-mal kleiner.',
      en: 'From top to bottom $K_P$ becomes 100 times larger. $ω_0$ only grows with the square root, so 10 times. And $D$ becomes 10 times smaller.',
    }),
    p({
      de: 'Wie lange pendelt es? Als Faustregel ist nach $3/(D·ω_0)$ nur noch 5 % der Schwingung übrig. Rechnen wir $D·ω_0$ aus.',
      en: 'How long does it swing? As a rule of thumb, only 5 % of the swing is left after $3/(D·ω_0)$. Let us work out $D·ω_0$.',
    }),
    steps({
      de: [
        'Vom Vergleich oben: $2·D·ω_0 = C_r/J$.',
        'Durch 2 teilen: $D·ω_0 = [[C_r|2·J]] = 0,5$ 1/s. Hier kommt $K_P$ gar nicht vor!',
        'Beruhigungszeit: $3/0,5 = 6$ s. Das gilt für kleines <b>und</b> großes $K_P$.',
      ],
      en: [
        'From the comparison above: $2·D·ω_0 = C_r/J$.',
        'Divide by 2: $D·ω_0 = [[C_r|2·J]] = 0.5$ 1/s. $K_P$ does not appear here at all!',
        'Time to calm down: $3/0.5 = 6$ s. This holds for a small <b>and</b> a large $K_P$.',
      ],
    }),
    p({
      de: 'In Worten: Der P-Regler zieht nur zum Ziel. Bremsen kann er vor dem Ziel nicht. Wir brauchen einen Regler, der auch die Drehzahl kennt.',
      en: 'In words: the P controller only pulls towards the target. It cannot brake before the target. We need a controller that also knows the speed.',
    }),

    h({ de: 'Weg 2: die Kaskade', en: 'Way 2: the cascade' }),
    p({
      de: 'Eine <b>Kaskade</b> sind zwei Schleifen ineinander. Die äußere sagt, wie schnell der Motor fahren <b>soll</b>. Die innere sorgt dafür, dass er genau so schnell fährt.',
      en: 'A <b>cascade</b> (Kaskade) is two loops, one inside the other. The outer one says how fast the motor <b>should</b> run. The inner one makes sure that it runs exactly that fast.',
    }),
    formula('$ω_{soll} = K_φ·(φ_{soll} − φ)$ &emsp;&emsp; $i = K_ω·(ω_{soll} − ω)$', {
      de: [['ω_{soll}', 'gewünschte Drehzahl in rad/s. Nah am Ziel wird sie klein.'], ['K_φ', 'Verstärkung der äußeren Schleife in 1/s: Drehzahl pro rad Fehler.'], ['ω', 'gemessene Drehzahl in rad/s.'], ['K_ω', 'Verstärkung der inneren Schleife in A·s/rad: Strom pro rad/s Drehzahlfehler.'], ['ω_{soll} − ω', 'Drehzahlfehler $Δω$ in rad/s. Ist er negativ, bremst der Strom.']],
      en: [['ω_{soll}', 'wanted speed in rad/s. Close to the target it becomes small.'], ['K_φ', 'gain of the outer loop in 1/s: speed per rad of error.'], ['ω', 'measured speed in rad/s.'], ['K_ω', 'gain of the inner loop in A·s/rad: current per rad/s of speed error.'], ['ω_{soll} − ω', 'speed error $Δω$ in rad/s. If it is negative, the current brakes.']],
    }),
    p({
      de: 'Zahlen: Es fehlen 0,5 rad, und $K_φ = 10$ 1/s. Dann ist $ω_{soll} = 5$ rad/s. Der Motor dreht aber schon mit 8 rad/s. Mit $K_ω = 0,002$ folgt $i = 0,002·(5 − 8) = −0,006$ A.',
      en: 'Numbers: 0.5 rad are missing, and $K_φ = 10$ 1/s. Then $ω_{soll} = 5$ rad/s. But the motor already turns at 8 rad/s. With $K_ω = 0.002$ we get $i = 0.002·(5 − 8) = −0.006$ A.',
    }),
    p({
      de: 'Das Minus ist der Trick: Der Motor ist noch <b>vor</b> dem Ziel und bremst schon. Ein P-Regler würde hier weiter Gas geben.',
      en: 'The minus is the trick: the motor is still <b>before</b> the target and already brakes. A P controller would keep accelerating here.',
    }),
    anim(cascadeAnim),
    tryIt({
      de: [
        'Verfolge eine Fahrt. Zuerst springt $ω_{soll}$ hoch und der Strom treibt an.',
        'Achte auf den Moment, in dem $ω$ größer wird als $ω_{soll}$. Der Strom wechselt das Vorzeichen, obwohl das Ziel noch nicht erreicht ist.',
        'Stell $K_ω$ auf $5·10^{-4}$. Die innere Schleife bremst schwächer. Der Winkel schwingt über.',
        'Stell $K_ω$ auf 0,01. Jetzt folgt $ω$ der Vorgabe fast genau. Nichts schwingt mehr über.',
      ],
      en: [
        'Follow one move. First $ω_{soll}$ jumps up and the current drives.',
        'Watch the moment when $ω$ becomes larger than $ω_{soll}$. The current changes its sign although the target has not been reached yet.',
        'Set $K_ω$ to $5·10^{-4}$. The inner loop brakes less. The angle overshoots.',
        'Set $K_ω$ to 0.01. Now $ω$ follows its setpoint almost exactly. Nothing overshoots any more.',
      ],
    }),

    h({ de: 'Die Kaskade berechnen', en: 'Calculating the cascade' }),
    p({
      de: '<b>Teil 1: die innere Schleife.</b> Wir starten mit der Zeile für $s·Ω$ von oben. Für den Strom setzen wir den inneren Regler ein.',
      en: '<b>Part 1: the inner loop.</b> We start with the line for $s·Ω$ from above. For the current we insert the inner controller.',
    }),
    steps({
      de: [
        'Start: $s·Ω = [[k_m|J]]·I − [[C_r|J]]·Ω$.',
        '$I$ einsetzen: $s·Ω = [[k_m|J]]·K_ω·(Ω_{soll} − Ω) − [[C_r|J]]·Ω$.',
        'Kurz schreiben: $A = [[k_m·K_ω|J]]$. Dann ist $s·Ω = A·(Ω_{soll} − Ω) − [[C_r|J]]·Ω$.',
        'Klammer auflösen: $s·Ω = A·Ω_{soll} − A·Ω − [[C_r|J]]·Ω$.',
        'Alles mit $Ω$ nach links: $s·Ω + A·Ω + [[C_r|J]]·Ω = A·Ω_{soll}$.',
        '$Ω$ ausklammern: $Ω·(s + A + [[C_r|J]]) = A·Ω_{soll}$.',
        'Kurz schreiben: $B = A + [[C_r|J]] = [[C_r + k_m·K_ω|J]]$. Dann ist $Ω·(s + B) = A·Ω_{soll}$.',
      ],
      en: [
        'Start: $s·Ω = [[k_m|J]]·I − [[C_r|J]]·Ω$.',
        'Insert $I$: $s·Ω = [[k_m|J]]·K_ω·(Ω_{soll} − Ω) − [[C_r|J]]·Ω$.',
        'Write it shorter: $A = [[k_m·K_ω|J]]$. Then $s·Ω = A·(Ω_{soll} − Ω) − [[C_r|J]]·Ω$.',
        'Multiply out the bracket: $s·Ω = A·Ω_{soll} − A·Ω − [[C_r|J]]·Ω$.',
        'Move everything with $Ω$ to the left: $s·Ω + A·Ω + [[C_r|J]]·Ω = A·Ω_{soll}$.',
        'Factor out $Ω$: $Ω·(s + A + [[C_r|J]]) = A·Ω_{soll}$.',
        'Write it shorter: $B = A + [[C_r|J]] = [[C_r + k_m·K_ω|J]]$. Then $Ω·(s + B) = A·Ω_{soll}$.',
      ],
    }),
    p({
      de: 'In Worten: $K_ω$ steht jetzt direkt neben der Reibung $C_r$. Die innere Schleife wirkt wie eine starke Reibung, die du selbst einstellst.',
      en: 'In words: $K_ω$ now stands right next to the friction $C_r$. The inner loop acts like strong friction that you can set yourself.',
    }),
    p({
      de: '<b>Teil 2: die äußere Schleife.</b> Jetzt kommen der äußere Regler und der letzte Integrator dazu.',
      en: '<b>Part 2: the outer loop.</b> Now the outer controller and the last integrator join in.',
    }),
    steps({
      de: [
        '$Ω_{soll} = K_φ·(Φ_{soll} − Φ)$ einsetzen: $Ω·(s + B) = A·K_φ·(Φ_{soll} − Φ)$.',
        'Der Winkel ist gesammelte Drehzahl, also $Ω = s·Φ$. Einsetzen: $s·Φ·(s + B) = A·K_φ·(Φ_{soll} − Φ)$.',
        'Beide Klammern auflösen: $s^2·Φ + B·s·Φ = A·K_φ·Φ_{soll} − A·K_φ·Φ$.',
        'Alles mit $Φ$ nach links: $s^2·Φ + B·s·Φ + A·K_φ·Φ = A·K_φ·Φ_{soll}$.',
        '$Φ$ ausklammern: $Φ·(s^2 + B·s + A·K_φ) = A·K_φ·Φ_{soll}$.',
        'Durch $Φ_{soll}$ und durch die Klammer teilen: $[[Φ|Φ_{soll}]] = [[A·K_φ|s^2 + B·s + A·K_φ]]$.',
        'Im Nenner $A$ und $B$ wieder einsetzen. Fertig.',
      ],
      en: [
        'Insert $Ω_{soll} = K_φ·(Φ_{soll} − Φ)$: $Ω·(s + B) = A·K_φ·(Φ_{soll} − Φ)$.',
        'The angle is collected speed, so $Ω = s·Φ$. Insert: $s·Φ·(s + B) = A·K_φ·(Φ_{soll} − Φ)$.',
        'Multiply out both brackets: $s^2·Φ + B·s·Φ = A·K_φ·Φ_{soll} − A·K_φ·Φ$.',
        'Move everything with $Φ$ to the left: $s^2·Φ + B·s·Φ + A·K_φ·Φ = A·K_φ·Φ_{soll}$.',
        'Factor out $Φ$: $Φ·(s^2 + B·s + A·K_φ) = A·K_φ·Φ_{soll}$.',
        'Divide by $Φ_{soll}$ and by the bracket: $[[Φ|Φ_{soll}]] = [[A·K_φ|s^2 + B·s + A·K_φ]]$.',
        'Put $A$ and $B$ back into the denominator. Done.',
      ],
    }),
    formula('$s^2 + [[C_r + k_m·K_ω|J]]·s + [[k_m·K_ω·K_φ|J]]$', {
      de: [['s² + …', 'der Nenner des ganzen Kreises. Er bestimmt Tempo und Dämpfung.'], ['C_r + k_m·K_ω', 'die Bremse: Reibung plus innere Schleife, in N·m·s.'], ['k_m·K_ω·K_φ', 'der Zug zum Ziel, in N·m/rad.']],
      en: [['s² + …', 'the denominator of the whole loop. It sets pace and damping.'], ['C_r + k_m·K_ω', 'the brake: friction plus inner loop, in N·m·s.'], ['k_m·K_ω·K_φ', 'the pull towards the target, in N·m/rad.']],
    }),
    example({
      title: { de: 'Wie gut ist die Kaskade aus der Animation?', en: 'How good is the cascade of the animation?' },
      given: {
        de: ['$K_ω = 0,002$ A·s/rad', '$K_φ = 10$ 1/s', '$k_m/J = 8000$ rad/(s²·A)', '$C_r/J = 1$ 1/s'],
        en: ['$K_ω = 0.002$ A·s/rad', '$K_φ = 10$ 1/s', '$k_m/J = 8000$ rad/(s²·A)', '$C_r/J = 1$ 1/s'],
      },
      steps: {
        de: [
          'Innere Schleife: $A = 8000·0,002 = 16$ 1/s.',
          'Teil mit $s$: $B = 1 + 16 = 17$ 1/s. Die Bremse ist 17-mal so stark wie die Reibung allein.',
          'Teil ohne $s$: $A·K_φ = 16·10 = 160$ 1/s².',
          'Tempo: $ω_0 = √160 = 12,6$ rad/s.',
          'Dämpfung: $D = B/(2·ω_0) = 17/(2·12,65) = 0,67$.',
          'Beruhigungszeit: $D·ω_0 = 17/2 = 8,5$ 1/s, also $3/8,5 = 0,35$ s.',
        ],
        en: [
          'Inner loop: $A = 8000·0.002 = 16$ 1/s.',
          'Part with $s$: $B = 1 + 16 = 17$ 1/s. The brake is 17 times as strong as friction alone.',
          'Part without $s$: $A·K_φ = 16·10 = 160$ 1/s².',
          'Pace: $ω_0 = √160 = 12.6$ rad/s.',
          'Damping: $D = B/(2·ω_0) = 17/(2·12.65) = 0.67$.',
          'Time to calm down: $D·ω_0 = 17/2 = 8.5$ 1/s, so $3/8.5 = 0.35$ s.',
        ],
      },
      result: { de: 'Schnell und ruhig zugleich. Der Zeiger schwingt nur etwa 6 % über, bei 90° also bis 95°.', en: 'Fast and calm at the same time. The pointer overshoots by only about 6 %, so up to 95° for a 90° move.' },
    }),

    h({ de: 'Rückwärts: $K_ω$ und $K_φ$ auslegen', en: 'Backwards: designing $K_ω$ and $K_φ$' }),
    p({
      de: 'Meist ist es umgekehrt: Du wählst $D$ und $ω_0$ und suchst die Reglerwerte. Zwei Wünsche, zwei Knöpfe: Das geht auf.',
      en: 'Usually it is the other way round: you choose $D$ and $ω_0$ and look for the controller values. Two wishes, two knobs: that works out.',
    }),
    steps({
      de: [
        'Teil mit $s$ vergleichen: $2·D·ω_0 = [[C_r + k_m·K_ω|J]]$.',
        'Mal $J$: $2·D·ω_0·J = C_r + k_m·K_ω$.',
        '$C_r$ abziehen: $2·D·ω_0·J − C_r = k_m·K_ω$.',
        'Durch $k_m$ teilen: $K_ω = [[2·D·ω_0·J − C_r|k_m]]$.',
        'Teil ohne $s$ vergleichen: $ω_0^2 = [[k_m·K_ω·K_φ|J]]$.',
        'Mal $J$: $ω_0^2·J = k_m·K_ω·K_φ$.',
        'Durch $k_m·K_ω$ teilen: $K_φ = [[ω_0^2·J|k_m·K_ω]]$.',
      ],
      en: [
        'Compare the part with $s$: $2·D·ω_0 = [[C_r + k_m·K_ω|J]]$.',
        'Times $J$: $2·D·ω_0·J = C_r + k_m·K_ω$.',
        'Subtract $C_r$: $2·D·ω_0·J − C_r = k_m·K_ω$.',
        'Divide by $k_m$: $K_ω = [[2·D·ω_0·J − C_r|k_m]]$.',
        'Compare the part without $s$: $ω_0^2 = [[k_m·K_ω·K_φ|J]]$.',
        'Times $J$: $ω_0^2·J = k_m·K_ω·K_φ$.',
        'Divide by $k_m·K_ω$: $K_φ = [[ω_0^2·J|k_m·K_ω]]$.',
      ],
    }),
    formula('$K_ω = [[2·D·ω_0·J − C_r|k_m]]$ &emsp;&emsp; $K_φ = [[ω_0^2·J|k_m·K_ω]]$', {
      de: [['K_ω', 'zuerst ausrechnen, in A·s/rad. Es liefert die Dämpfung.'], ['K_φ', 'danach ausrechnen, in 1/s. Es braucht das fertige $K_ω$.']],
      en: [['K_ω', 'calculate this first, in A·s/rad. It provides the damping.'], ['K_φ', 'calculate this second, in 1/s. It needs the finished $K_ω$.']],
    }),
    example({
      title: { de: 'Eine Kaskade für D = 0,7 und 15 rad/s', en: 'A cascade for D = 0.7 and 15 rad/s' },
      given: {
        de: ['$D = 0,7$', '$ω_0 = 15$ rad/s', '$J = 3·10^{-6}$ kg·m²', '$C_r = 3·10^{-6}$ N·m·s', '$k_m = 0,024$ N·m/A'],
        en: ['$D = 0.7$', '$ω_0 = 15$ rad/s', '$J = 3·10^{-6}$ kg·m²', '$C_r = 3·10^{-6}$ N·m·s', '$k_m = 0.024$ N·m/A'],
      },
      steps: {
        de: [
          '$2·D·ω_0 = 2·0,7·15 = 21$ 1/s.',
          'Mal $J$: $21·3·10^{-6} = 63·10^{-6}$ N·m·s.',
          'Minus $C_r$: $63·10^{-6} − 3·10^{-6} = 60·10^{-6}$ N·m·s.',
          'Durch $k_m$: $K_ω = 60·10^{-6}/0,024 = 0,0025$ A·s/rad.',
          'Oben für $K_φ$: $ω_0^2·J = 225·3·10^{-6} = 675·10^{-6}$ N·m.',
          'Unten für $K_φ$: $k_m·K_ω = 0,024·0,0025 = 60·10^{-6}$ N·m·s.',
          'Teilen: $K_φ = 675/60 = 11,25$ 1/s.',
        ],
        en: [
          '$2·D·ω_0 = 2·0.7·15 = 21$ 1/s.',
          'Times $J$: $21·3·10^{-6} = 63·10^{-6}$ N·m·s.',
          'Minus $C_r$: $63·10^{-6} − 3·10^{-6} = 60·10^{-6}$ N·m·s.',
          'Divide by $k_m$: $K_ω = 60·10^{-6}/0.024 = 0.0025$ A·s/rad.',
          'Top for $K_φ$: $ω_0^2·J = 225·3·10^{-6} = 675·10^{-6}$ N·m.',
          'Bottom for $K_φ$: $k_m·K_ω = 0.024·0.0025 = 60·10^{-6}$ N·m·s.',
          'Divide: $K_φ = 675/60 = 11.25$ 1/s.',
        ],
      },
      result: { de: 'Stell beide Werte oben in der ersten Animation ein. Die Anzeige meldet 15,0 rad/s und 0,70.', en: 'Set both values in the first animation above. The display shows 15.0 rad/s and 0.70.' },
    }),

    h({ de: 'Die Grenze: der Strom', en: 'The limit: the current' }),
    p({
      de: 'Auf dem Papier darf $ω_0$ beliebig groß sein. Ein echter Antrieb begrenzt aber den Strom. In der ersten Animation sind es ±1 A.',
      en: 'On paper $ω_0$ may be as large as you like. But a real drive limits the current. In the first animation the limit is ±1 A.',
    }),
    p({
      de: 'Zahlen: Beim Start steht der Motor, also ist $i = K_ω·K_φ·Δφ$. Mit 0,002 und 10 sind das bei 90° nur $0,02·1,571 = 0,031$ A. Mit $K_ω = 0,05$ und $K_φ = 20$ wären es 1,57 A.',
      en: 'Numbers: at the start the motor stands still, so $i = K_ω·K_φ·Δφ$. With 0.002 and 10 that is only $0.02·1.571 = 0.031$ A for 90°. With $K_ω = 0.05$ and $K_φ = 20$ it would be 1.57 A.',
    }),
    p({
      de: 'So viel gibt der Antrieb nicht her. Er bleibt bei 1 A stehen. Solange die Grenze wirkt, gelten $ω_0$ und $D$ nicht.',
      en: 'The drive cannot deliver that much. It stays at 1 A. As long as the limit acts, $ω_0$ and $D$ do not apply.',
    }),

    h({ de: 'Beide Wege im Vergleich', en: 'Comparing the two ways' }),
    table({
      head: { de: ['', 'P-Regler', 'Kaskade'], en: ['', 'P controller', 'Cascade'] },
      rows: [
        [{ de: 'Gemessen wird', en: 'Measured' }, { de: 'nur der Winkel', en: 'only the angle' }, { de: 'Winkel und Drehzahl', en: 'angle and speed' }],
        [{ de: 'Reglerwerte', en: 'Controller values' }, '$K_P$', { de: '$K_ω$ und $K_φ$', en: '$K_ω$ and $K_φ$' }],
        [{ de: 'Gebremst wird durch', en: 'Braking comes from' }, { de: 'nur die Reibung', en: 'friction only' }, { de: 'Reibung und innere Schleife', en: 'friction and inner loop' }],
        [{ de: '$D$ und $ω_0$ frei wählbar?', en: 'Can you choose $D$ and $ω_0$ freely?' }, { de: 'nein, nur eins von beiden', en: 'no, only one of the two' }, { de: 'ja, bis zur Stromgrenze', en: 'yes, up to the current limit' }],
        [{ de: 'Beispiel', en: 'Example' }, { de: '10 rad/s, $D = 0,05$', en: '10 rad/s, $D = 0.05$' }, { de: '12,6 rad/s, $D = 0,67$', en: '12.6 rad/s, $D = 0.67$' }],
        [{ de: 'Ruhig nach etwa', en: 'Calm after about' }, '6 s', { de: '0,4 s', en: '0.4 s' }],
        [{ de: 'Fehler ohne Last', en: 'Error without load' }, { de: 'null', en: 'zero' }, { de: 'null', en: 'zero' }],
        [{ de: 'Fehler mit 0,02 mNm Last', en: 'Error with 0.02 mNm load' }, { de: '3,8°', en: '3.8°' }, { de: '2,4°', en: '2.4°' }],
      ],
    }),
    note({
      de: [
        'Winkel = Drehzahl mal $1/s$. Der Integrator in der Strecke sorgt dafür: Ohne Last bleibt kein Fehler.',
        'P-Regler: $ω_0 = √(K_P·k_m/J)$. Mehr $K_P$ macht schneller, aber die Dämpfung sinkt.',
        'Kaskade: Die innere Schleife bremst rechtzeitig. Erst $K_ω$ aus $D$ und $ω_0$ rechnen, dann $K_φ$.',
      ],
      en: [
        'Angle = speed times $1/s$. The integrator in the plant makes sure: without load no error remains.',
        'P controller: $ω_0 = √(K_P·k_m/J)$. More $K_P$ is faster, but the damping falls.',
        'Cascade: the inner loop brakes in time. First calculate $K_ω$ from $D$ and $ω_0$, then $K_φ$.',
      ],
    }),

    quiz([
      {
        q: { de: 'P-Regler mit $K_P = 0,002$ A/rad, dazu $k_m/J = 8000$ rad/(s²·A). Wie groß ist $ω_0$?', en: 'P controller with $K_P = 0.002$ A/rad, and $k_m/J = 8000$ rad/(s²·A). How large is $ω_0$?' },
        answer: 4, unit: 'rad/s', decimals: 1,
        why: { de: '$ω_0^2 = 0,002·8000 = 16$. Die Wurzel daraus ist 4.', en: '$ω_0^2 = 0.002·8000 = 16$. The square root is 4.' },
      },
      {
        q: { de: 'Du machst $K_P$ beim P-Regler 4-mal so groß. Was passiert mit der Dämpfung $D$?', en: 'You make $K_P$ of the P controller 4 times as large. What happens to the damping $D$?' },
        options: {
          de: ['Sie bleibt gleich.', 'Sie wird halb so groß.', 'Sie wird 4-mal so groß.'],
          en: ['It stays the same.', 'It becomes half as large.', 'It becomes 4 times as large.'],
        },
        correct: 1,
        why: { de: '$ω_0$ wächst mit der Wurzel, also 2-mal. $D$ hat $ω_0$ unten im Bruch und halbiert sich.', en: '$ω_0$ grows with the square root, so 2 times. $D$ has $ω_0$ at the bottom of the fraction and is halved.' },
      },
      {
        q: { de: 'Kaskade für $D = 0,5$ und $ω_0 = 25$ rad/s. Es gilt $C_r/J = 1$ 1/s und $k_m/J = 8000$ rad/(s²·A). Wie groß ist $K_ω$?', en: 'Cascade for $D = 0.5$ and $ω_0 = 25$ rad/s. We have $C_r/J = 1$ 1/s and $k_m/J = 8000$ rad/(s²·A). How large is $K_ω$?' },
        answer: 0.003, unit: 'A·s/rad', decimals: 3,
        why: { de: '$2·D·ω_0 = 25$. Davon macht die Reibung 1. Es bleiben 24, und $24/8000 = 0,003$.', en: '$2·D·ω_0 = 25$. Friction provides 1 of that. 24 remain, and $24/8000 = 0.003$.' },
      },
      {
        q: { de: 'Warum schwingt die Kaskade weniger als der P-Regler?', en: 'Why does the cascade swing less than the P controller?' },
        options: {
          de: ['Sie verwendet immer weniger Strom.', 'Sie bremst schon vor dem Ziel, wenn der Motor zu schnell ist.', 'Sie macht das Trägheitsmoment kleiner.'],
          en: ['It always uses less current.', 'It already brakes before the target when the motor is too fast.', 'It makes the moment of inertia smaller.'],
        },
        correct: 1,
        why: { de: 'Ist $ω$ größer als $ω_{soll}$, wird der Strom negativ. Das wirkt wie zusätzliche Reibung.', en: 'If $ω$ is larger than $ω_{soll}$, the current becomes negative. That acts like additional friction.' },
      },
    ]),
  ],
};
