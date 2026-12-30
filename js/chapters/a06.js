// A06 — H-bridge: four switches, freewheeling diodes, mesh equations, two-point current control.

import { h, p, anim, formula, tryIt, note, steps, example, quiz, table } from '../core/dsl.js';
import { Trace, clamp } from '../core/draw.js';
import { EXAMPLE_MOTOR } from '../physics/dcmotor.js';
import {
  EXAMPLE_BRIDGE, PRESETS, bridgeState, conduction, motorVoltage, currentSlope, torqueFromCurrent,
  holdSpeedLimit, stepBridge, stepHysteresis, hysteresisMeter,
} from '../physics/hbridge.js';

const P = EXAMPLE_MOTOR;
const B = EXAMPLE_BRIDGE;

// Axis ticks of a scrolling time plot: multiples of span/n inside the visible window.
const timeTicks = (x0, span, n) => {
  const step = span / n;
  const first = Math.ceil(x0 / step - 1e-9);
  return Array.from({ length: n + 1 }, (_, k) => (first + k) * step).filter((v) => v <= x0 + span * (1 + 1e-9));
};

// ------------------------------------------------------------------ animation 1: the bridge
const BRIDGE_WIN = {
  motor: { span: 0.2, rate: 0.04, k: 1e3, xl: 't in ms' },
  current: { span: 200e-6, rate: 40e-6, k: 1e6, xl: 't in µs' },
};

// Geometry of the bridge drawing (canvas pixels)
const G = {
  src: { x: 64, y: 215, r: 16 },
  top: 70, bottom: 368, ground: 424, mid: 215,
  hi: [96, 184], lo: [246, 334],
  L: { x: 190, xd: 150 }, R: { x: 390, xd: 430 },
  motor: { x: 290, r: 22 },
};

const SWITCHES = [
  { key: 'LH', name: 'T_{LH}', diode: 'D_{LH}', leg: 'L', ys: G.hi },
  { key: 'RH', name: 'T_{RH}', diode: 'D_{RH}', leg: 'R', ys: G.hi },
  { key: 'LL', name: 'T_{LL}', diode: 'D_{LL}', leg: 'L', ys: G.lo },
  { key: 'RL', name: 'T_{RL}', diode: 'D_{RL}', leg: 'R', ys: G.lo },
];

/** Click area (and dashed frame) of a switch: the switch and its label, not the diode. */
const hitBox = (s) => ({ x: s.leg === 'L' ? 172 : 334, y: s.ys[0] + 6, w: 74, h: s.ys[1] - s.ys[0] - 12 });

// Points of one half-bridge column from its rail to the motor node.
function column(leg, { level, via }) {
  const { x, xd } = G[leg];
  const [a, b] = level === 'H' ? G.hi : [G.lo[1], G.lo[0]];
  const rail = level === 'H' ? G.top : G.bottom;
  const detour = via === 'diode' ? [[xd, a], [xd, b]] : [];
  return [[x, rail], [x, a], ...detour, [x, b], [x, G.mid]];
}

/** Polyline of the closed current path, in the true direction of the current. */
function currentPath(dir, path) {
  const [from, to] = dir > 0 ? ['L', 'R'] : ['R', 'L'];
  const src = path[dir > 0 ? 'left' : 'right'], snk = path[dir > 0 ? 'right' : 'left'];
  const inner = [...column(from, src), ...column(to, snk).reverse()];
  if (src.level === snk.level) return [...inner, inner[0]];
  const { x, y, r } = G.src;
  const plus = [[x, y - r], [x, G.top]];
  const minus = [[x, y + r], [x, G.ground], [G.motor.x, G.ground], [G.motor.x, G.bottom]];
  return src.level === 'H'
    ? [...plus, ...inner, ...minus.reverse()]
    : [...minus, ...inner, ...plus.reverse()];
}

const STATE_NAMES = {
  forward: { de: 'vorwärts', en: 'forward' },
  reverse: { de: 'rückwärts', en: 'reverse' },
  off: { de: 'alle aus', en: 'all off' },
  brake: { de: 'bremsen', en: 'brake' },
  single: { de: 'nur ein Schalter zu', en: 'only one switch closed' },
  shoot: { de: 'Brückenkurzschluss', en: 'shoot-through' },
};

const shootText = (left, right) => {
  if (left && right) return { de: 'Kurzschluss auf beiden Seiten! Verboten.', en: 'Short circuit on both sides! Forbidden.' };
  return left
    ? { de: 'Kurzschluss! Nie T_{LH} und T_{LL} zusammen einschalten.', en: 'Short circuit! Never close T_{LH} and T_{LL} together.' }
    : { de: 'Kurzschluss! Nie T_{RH} und T_{RL} zusammen einschalten.', en: 'Short circuit! Never close T_{RH} and T_{RL} together.' };
};

// One line that says where the current goes right now. dir: +1, −1 or 0 (no current).
function pathText(mode, dir) {
  if (mode === 'shoot') return { de: 'Hier gesperrt. In echt würden die Schalter durchbrennen.', en: 'Blocked here. In reality the switches would burn out.' };
  if (mode === 'forward' && dir > 0) return { de: '+U_H → T_{LH} → Motor → T_{RL} → Shunt → Masse', en: '+U_H → T_{LH} → motor → T_{RL} → shunt → ground' };
  if (mode === 'reverse' && dir < 0) return { de: '+U_H → T_{RH} → Motor → T_{LL} → Shunt → Masse', en: '+U_H → T_{RH} → motor → T_{LL} → shunt → ground' };
  if (mode === 'brake') {
    return dir === 0
      ? { de: 'Der Motor ist kurzgeschlossen und steht.', en: 'The motor is short-circuited and stands still.' }
      : { de: 'Der Motor ist kurzgeschlossen. Seine Gegenspannung bremst ihn.', en: 'The motor is short-circuited. Its own back-EMF brakes it.' };
  }
  if (mode === 'off' && dir !== 0) {
    return dir > 0
      ? { de: 'Der Strom fließt über D_{LL} und D_{RH} zurück zur Versorgung.', en: 'The current flows through D_{LL} and D_{RH} back into the supply.' }
      : { de: 'Der Strom fließt über D_{RL} und D_{LH} zurück zur Versorgung.', en: 'The current flows through D_{RL} and D_{LH} back into the supply.' };
  }
  if (mode === 'single' && dir !== 0) return { de: 'Der Strom läuft über eine Diode weiter.', en: 'The current keeps flowing through a diode.' };
  if (dir === 0) return { de: 'Kein Strom. Der Motor läuft ohne Antrieb.', en: 'No current. The motor is not driven.' };
  return { de: 'Noch fließt der alte Strom gegen die Versorgung.', en: 'The old current still flows against the supply.' };
}

// Region plan (760 × 460):
//   x 17..480, y 16..52    state line and path line (text)
//   x 17..110              supply source with label U_H, wires at x = 64
//   x 110..475, y 70..368  bridge: legs at x = 190 / 390, diodes outside at 150 / 430 with labels
//                          further outside, switch labels inside; motor at (290, 215), ω arrow above it,
//                          U_M arrow below it
//   y 368..440             shunt at x = 290 (label right of it), ground rail y = 424
//   x 544..734             plots: i at y 40..170, ω at y 246..376 (tick labels from x = 508)
const bridgeAnim = {
  id: 'a06-bridge',
  title: { de: 'Vier Schalter steuern den Motor', en: 'Four switches control the motor' },
  hint: {
    de: 'Zeitlupe: 200 ms oder 200 µs dauern hier 5 Sekunden. Klick auf einen Schalter im Bild öffnet oder schließt ihn. Das Tempo der Punkte ist begrenzt.',
    en: 'Slow motion: 200 ms or 200 µs take 5 seconds here. Click a switch in the picture to open or close it. The speed of the dots is limited.',
  },
  height: 460,
  build(st) {
    const { D, C, t } = st;
    let sw = PRESETS.forward;
    let state = { i: 0, w: 0, phi: 0 };
    let tSim = 0, flow = 0, spin = 0;
    const trI = new Trace(2400), trW = new Trace(2400);
    const clearTraces = () => { tSim = 0; trI.clear(); trW.clear(); };

    const preset = st.select({
      label: { de: 'Zustand', en: 'State' }, value: 'forward',
      options: [
        { v: 'forward', label: { de: 'Vorwärts', en: 'Forward' } },
        { v: 'reverse', label: { de: 'Rückwärts', en: 'Reverse' } },
        { v: 'off', label: { de: 'Alle aus', en: 'All off' } },
        { v: 'brake', label: { de: 'Bremsen', en: 'Brake' } },
      ],
      on: (v) => { sw = PRESETS[v] || sw; st.play(); },
    });
    const win = st.select({
      label: { de: 'Zeitfenster', en: 'Time window' }, value: 'motor', on: clearTraces,
      options: [{ v: 'motor', label: '200 ms' }, { v: 'current', label: '200 µs' }],
    });
    st.button({ de: 'Neu starten ▶', en: 'Start again ▶' }, () => { state = { i: 0, w: 0, phi: 0 }; clearTraces(); st.play(); }, 'primary');

    st.pointer({
      down(x, y) {
        const hit = SWITCHES.find((s) => {
          const b = hitBox(s);
          return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
        });
        if (!hit) return;
        sw = { ...sw, [hit.key]: !sw[hit.key] };
        const { mode } = bridgeState(sw);
        const isPreset = PRESETS[mode] && SWITCHES.every((s) => PRESETS[mode][s.key] === sw[s.key]);
        preset.set(isPreset ? mode : 'none');
      },
    });

    const drawBridge = (bs, dir, path) => {
      const { src, L, R, motor } = G;
      if (dir !== 0) D.poly(currentPath(dir, path), C.hi, 11);
      // supply, rails, legs
      D.wire([[src.x, src.y], [src.x, G.top], [R.x, G.top]]);
      D.wire([[src.x, src.y], [src.x, G.ground], [motor.x, G.ground]]);
      D.wire([[L.x, G.bottom], [R.x, G.bottom]]);
      D.wire([[L.x, G.mid], [R.x, G.mid]]);
      [L, R].forEach(({ x }) => {
        D.wire([[x, G.top], [x, G.hi[0]]]);
        D.wire([[x, G.hi[1]], [x, G.lo[0]]]);
        D.wire([[x, G.lo[1]], [x, G.bottom]]);
        D.node(x, G.mid);
      });
      D.node(L.x, G.top); D.node(motor.x, G.bottom);
      D.source(src.x, src.y, src.r, { label: 'U_H', labelCol: C.U });
      D.text('+', src.x + 10, src.y - 24, { size: 14, bold: true });
      D.text(`+${st.fix(B.UH, 0)} V`, R.x + 10, G.top + 4, { size: 12.5, col: C.U, bold: true });
      D.resistor(motor.x, G.bottom, motor.x, G.ground);
      D.text('R_{Shunt}', motor.x + 18, 400, { size: 13, bold: true });
      D.gnd(motor.x, G.ground);
      // switches and diodes
      SWITCHES.forEach((s) => {
        const { x, xd } = G[s.leg];
        const [y0, y1] = s.ys, on = sw[s.key], inward = s.leg === 'L' ? 1 : -1;
        const bad = bs[s.leg === 'L' ? 'left' : 'right'] === 'X';
        const col = bad ? C.bad : C.ink;
        const b = hitBox(s);
        D.wire([[x, y0], [xd, y0]]); D.wire([[x, y1], [xd, y1]]);
        D.diode(xd, y1, xd, y0);
        D.node(x, y0); D.node(x, y1);
        D.rect(b.x, b.y, b.w, b.h, { stroke: bad ? C.bad : C.faint, lw: 1.2, r: 6, dash: [4, 4] });
        D.sw(x, y0, x, y1, on, { col, onCol: bad ? C.bad : C.ok });
        const mid = (y0 + y1) / 2;
        D.text(s.name, x + inward * 20, mid, { size: 14, bold: on, col: bad ? C.bad : on ? C.ink : C.dim, align: inward > 0 ? 'left' : 'right', base: 'middle' });
        D.text(s.diode, xd - inward * 14, mid, { size: 12, col: C.dim, align: inward > 0 ? 'right' : 'left', base: 'middle' });
      });
    };

    const drawMotor = (mode, w) => {
      const { x, r } = G.motor;
      D.motorSym(x, G.mid, r, spin);
      D.arrow(208, 202, 248, 202, C.i, 2); // counting direction of i, always left to right
      D.text('i', 226, 194, { size: 14, bold: true, col: C.i });
      if (Math.abs(w) > 2) {
        if (w > 0) D.arcArrow(x, G.mid, r + 9, -2.4, -0.75, C.w, 2);
        else D.arcArrow(x, G.mid, r + 9, -0.75, -2.4, C.w, 2);
      }
      D.text('ω', x, 174, { size: 14, bold: true, col: C.w, align: 'center' });
      D.uArrow(256, 252, 324, 252, '', C.U);
      D.text('U_M', x, 271, { size: 13, bold: true, col: C.U, align: 'center' });
    };

    st.loop((dt) => {
      const W = BRIDGE_WIN[win.value];
      const bs = bridgeState(sw);
      const sub = 6, hStep = (dt * W.rate) / sub;
      for (let k = 0; k < sub && dt > 0; k++) {
        state = stepBridge(state, { legs: bs.legs }, P, B, hStep);
        tSim += hStep;
        trI.push(tSim, state.i); trW.push(tSim, state.w);
      }
      const flowing = Math.abs(state.i) > 1e-3;
      const c = conduction(bs.legs, state.i, P.ke * state.w, B);
      const dir = flowing && c.path ? Math.sign(state.i) : 0;
      if (flowing) flow += (12 + 58 * Math.min(1, Math.abs(state.i) / 1.5)) * dt;
      spin += state.w * 0.012 * dt;
      const um = motorVoltage(bs.legs, state.i, B, P.ke * state.w);

      D.clear();
      drawBridge(bs, dir, c.path);
      if (dir !== 0) D.flow(currentPath(dir, c.path), flow);
      drawMotor(bs.mode, state.w);

      const shoot = bs.mode === 'shoot';
      D.text(shoot ? t(shootText(bs.left === 'X', bs.right === 'X')) : `${t({ de: 'Zustand', en: 'State' })}: ${t(STATE_NAMES[bs.mode])}`,
        24, 28, { size: 14.5, bold: true, col: shoot ? C.bad : C.ink });
      D.text(t(pathText(bs.mode, dir)), 24, 49, { size: 12.5, col: C.dim });

      const x0 = Math.max(0, tSim - W.span);
      const xt = timeTicks(x0, W.span, 4), xf = (v) => st.fix(v * W.k, 0), yf = (v) => st.fix(v, 0);
      const mi = D.map({ x: 544, y: 40, w: 190, h: 130, x0, x1: x0 + W.span, y0: -5, y1: 5 });
      const mw = D.map({ x: 544, y: 246, w: 190, h: 130, x0, x1: x0 + W.span, y0: -550, y1: 550 });
      D.axes(mi, { xt, xf, yf, yt: [-4, -2, 0, 2, 4], yl: t({ de: 'Strom i in A', en: 'current i in A' }), xl: W.xl });
      D.axes(mw, { xt, xf, yf, yt: [-400, -200, 0, 200, 400], yl: t({ de: 'Drehzahl ω in rad/s', en: 'speed ω in rad/s' }), xl: W.xl });
      D.series(mi, trI.pts, C.i, 2.5); D.dot(mi, tSim, state.i, C.i, 4);
      D.series(mw, trW.pts, C.w, 2.5); D.dot(mw, tSim, state.w, C.w, 4);

      st.readout(`${t({ de: 'Zustand', en: 'State' })}: <b>${t(STATE_NAMES[bs.mode])}</b> &nbsp;·&nbsp; <span class="U">$U_M$ = <b>${st.fix(um, 1)} V</b></span> &nbsp;·&nbsp; <span class="i">i = <b>${st.fix(state.i, 2)} A</b></span> &nbsp;·&nbsp; <span class="w">ω = <b>${st.fix(state.w, 0)} rad/s</b></span>`);
    });
  },
};

// ------------------------------------------------------------------ animation 2: two-point control
const HYST_WIN = {
  short: { span: 40e-6, rate: 3.5e-6, k: 1e6, xl: 't in µs', n: 4 },
  long: { span: 0.25, rate: 0.04, k: 1e3, xl: 't in ms', n: 5 },
};

// Region plan (760 × 440):
//   x 62..482, y 40..250    current over time (tick labels from x = 20), xl at y = 281
//   x 488..532              names of the three horizontal lines, at least 15 px apart
//   x 62..482, y 328..388   short window: switch state · long window: share of on-time, xl at y = 419
//   x 540..744, y 40..300   short window: the two slopes as bars · long window: ω plot (x 572..732)
//   x 540..744, y 318..400  torque bars M_M, M_L and "motor stands still"
const hystAnim = {
  id: 'a06-hysteresis',
  title: { de: 'Zweipunktregelung: der Strom pendelt um $i_{soll}$', en: 'Two-point control: the current swings around $i_{soll}$' },
  hint: {
    de: 'Starke Zeitlupe: 40 µs dauern hier etwa 11 Sekunden, 250 ms etwa 6 Sekunden. Beim Wechsel des Zeitfensters läuft der Motor weiter.',
    en: 'Strong slow motion: 40 µs take about 11 seconds here, 250 ms about 6 seconds. The motor keeps running when you change the window.',
  },
  height: 440,
  build(st) {
    const { D, C, t } = st;
    const START = Object.freeze({ i: 0, w: 0, phi: 0, on: false });
    let state = START, tSim = 0;
    const trLo = new Trace(2400), trHi = new Trace(2400), trOn = new Trace(2400), trW = new Trace(2400);
    const clearTraces = () => { tSim = 0; [trLo, trHi, trOn, trW].forEach((tr) => tr.clear()); };

    const iS = st.slider({ label: { de: 'Sollwert $i_{soll}$', en: 'Setpoint $i_{soll}$' }, min: 0.1, max: 1, step: 0.05, value: 0.4, unit: 'A' });
    const bS = st.slider({ label: { de: 'Band', en: 'Band' }, min: 10, max: 100, step: 10, value: 50, fmt: (v) => `±${st.fix(v, 0)} mA` });
    const mS = st.slider({ label: { de: 'Lastmoment $M_L$', en: 'Load torque $M_L$' }, min: 0, max: 20, step: 1, value: 0, unit: 'mNm' });
    const win = st.select({
      label: { de: 'Zeitfenster', en: 'Time window' }, value: 'short', on: clearTraces,
      options: [{ v: 'short', label: '40 µs' }, { v: 'long', label: '250 ms' }],
    });
    const zoom = st.toggle({ label: { de: 'Lupe auf das Band', en: 'Zoom in on the band' }, value: false });
    st.button({ de: 'Neu starten ▶', en: 'Start again ▶' }, () => { state = START; clearTraces(); st.play(); }, 'primary');

    // short window: every switching instant becomes a corner of the zig-zag
    const advanceShort = (input, step) => {
      const wasOn = state.on;
      const next = stepHysteresis(state, input, P, B, step, { corners: true });
      let on = wasOn;
      next.corners.forEach(([tc, i, nowOn]) => {
        trLo.push(tSim + tc, i);
        trOn.push(tSim + tc, on ? 1 : 0); trOn.push(tSim + tc, nowOn ? 1 : 0);
        on = nowOn;
      });
      state = next;
      tSim += step;
      trLo.push(tSim, state.i); trOn.push(tSim, state.on ? 1 : 0);
    };
    // long window: hundreds of zig-zags per frame, so only the envelope and the on-share are kept
    const advanceLong = (input, step) => {
      const parts = 2;
      for (let k = 0; k < parts; k++) {
        state = stepHysteresis(state, input, P, B, step / parts);
        tSim += step / parts;
        trLo.push(tSim, state.iMin); trHi.push(tSim, state.iMax);
        trOn.push(tSim, state.duty * 100); trW.push(tSim, state.w);
      }
    };

    const drawCurrent = (time, iSet, band, long) => {
      const range = zoom.value
        ? { y0: Math.max(0, iSet - 3 * band), y1: iSet + 3 * band }
        : { y0: 0, y1: Math.max(0.25, 1.35 * (iSet + band)) };
      const m = D.map({ x: 62, y: 40, w: 420, h: 210, ...time.range, ...range });
      const lower = Math.max(0, iSet - band), upper = iSet + band;
      D.axes(m, { xt: time.xt, xf: time.xf, yf: (v) => st.num(v, 3), yl: t({ de: 'Strom i in A', en: 'current i in A' }), xl: time.xl });
      D.rect(m.x, m.Y(upper), m.w, m.Y(lower) - m.Y(upper), { fill: C.shade });
      D.hline(m, upper, C.dim); D.hline(m, lower, C.dim); D.hline(m, iSet, C.ink);
      if (long) {
        const edge = (tr) => tr.pts.filter(([x]) => x >= m.x0).map(([x, y]) => [m.X(x), clamp(m.Y(y), m.y, m.y + m.h)]);
        D.poly([...edge(trHi), ...edge(trLo).reverse()], null, 0, { close: true, fill: C.i });
        D.series(m, trHi.pts, C.i, 1.5);
        D.series(m, trLo.pts, C.i, 1.5);
      } else {
        D.series(m, trLo.pts, C.i, 2.5);
        D.dot(m, tSim, state.i, C.i, 4);
      }
      const ySet = m.Y(iSet);
      const name = (text, y, bold) => D.text(text, 488, y, { size: 12, base: 'middle', bold, col: bold ? C.ink : C.dim });
      name('i_{soll}', ySet, true);
      name(t({ de: 'oben', en: 'upper' }), Math.min(m.Y(upper), ySet - 15));
      name(t({ de: 'unten', en: 'lower' }), Math.max(m.Y(lower), ySet + 15));
    };

    const drawSwitch = (time, long) => {
      const m = D.map({ x: 62, y: 328, w: 420, h: 60, ...time.range, ...(long ? { y0: 0, y1: 110 } : { y0: -0.2, y1: 1.2 }) });
      const onOff = [t({ de: 'aus', en: 'off' }), t({ de: 'ein', en: 'on' })];
      D.axes(m, {
        xt: time.xt, xf: time.xf, xl: time.xl, zero: false,
        yt: long ? [0, 50, 100] : [0, 1],
        yf: long ? (v) => st.fix(v, 0) : (v) => onOff[v],
        yl: long ? t({ de: 'Anteil der Einschaltzeit in %', en: 'share of on-time in %' }) : t({ de: 'Schalter T_{LH} und T_{RL}', en: 'switches T_{LH} and T_{RL}' }),
      });
      D.series(m, trOn.pts, C.U, 2.2);
    };

    const drawSpeed = (time, limit) => {
      const m = D.map({ x: 572, y: 40, w: 160, h: 210, ...time.range, y0: 0, y1: 550 });
      D.axes(m, { xt: time.xt.filter((_, k) => k % 2 === 0), xf: time.xf, yf: (v) => st.fix(v, 0), yt: [0, 100, 200, 300, 400, 500], yl: t({ de: 'Drehzahl ω in rad/s', en: 'speed ω in rad/s' }), xl: time.xl });
      D.hline(m, limit, C.U);
      D.series(m, trW.pts, C.w, 2.5);
      D.dot(m, tSim, state.w, C.w, 4);
      D.line(572, 298, 592, 298, C.U, 1.5, [5, 4]);
      D.text(`${t({ de: 'Grenze', en: 'limit' })} ${st.fix(limit, 0)} rad/s`, 598, 302, { size: 12 });
    };

    const slopeRow = (y, label, v) => {
      D.text(label, 540, y, { size: 12.5 });
      D.text(`${v > 0 ? '+' : ''}${st.fix(v / 1000, 1)} A/ms`, 744, y, { size: 12.5, bold: true, align: 'right' });
      D.bar(540, y + 9, 204, 12, Math.abs(v) / 75000, C.i);
    };
    const drawSlopes = (iSet) => {
      D.text(t({ de: 'Steigung di/dt bei i_{soll}', en: 'Slope di/dt at i_{soll}' }), 540, 56, { size: 13, bold: true });
      slopeRow(92, t({ de: 'ein', en: 'on' }), currentSlope('forward', iSet, state.w, P, B));
      slopeRow(142, t({ de: 'aus', en: 'off' }), currentSlope('off', iSet, state.w, P, B));
      D.text(t({ de: 'Der längere Balken gehört', en: 'The longer bar belongs' }), 540, 196, { size: 12.5, col: C.dim });
      D.text(t({ de: 'zur steileren Flanke.', en: 'to the steeper edge.' }), 540, 214, { size: 12.5, col: C.dim });
    };

    const torqueRow = (y, label, M) => {
      D.text(label, 540, y + 10, { size: 13, bold: true, col: C.M });
      D.bar(576, y, 94, 12, M / 0.03, C.M);
      D.text(`${st.fix(M * 1000, 1)} mNm`, 744, y + 10, { size: 12, align: 'right' });
    };

    st.loop((dt) => {
      const W = HYST_WIN[win.value], long = win.value === 'long';
      const iSet = iS.value, band = bS.value / 1000, Ml = mS.value / 1000;
      if (dt > 0) (long ? advanceLong : advanceShort)({ iSet, band, Ml, passiveLoad: true }, dt * W.rate);

      const x0 = Math.max(0, tSim - W.span);
      const time = { range: { x0, x1: x0 + W.span }, xt: timeTicks(x0, W.span, W.n), xf: (v) => st.fix(v * W.k, 0), xl: W.xl };
      const limit = holdSpeedLimit(P, iSet, B);
      const meter = hysteresisMeter(state);
      const M = torqueFromCurrent(P, meter.iMean);

      D.clear();
      drawCurrent(time, iSet, band, long);
      drawSwitch(time, long);
      if (long) drawSpeed(time, limit); else drawSlopes(iSet);
      torqueRow(330, 'M_M', M);
      torqueRow(354, 'M_L', Ml);
      if (state.w === 0 && Ml >= torqueFromCurrent(P, iSet) && Ml > 0) D.text(t({ de: 'M_M reicht nicht: Der Motor steht.', en: 'M_M is too small: no rotation.' }), 540, 392, { size: 12, col: C.warn });

      const idle = state.period > 0 ? { de: 'kein Schalten', en: 'no switching' } : { de: 'noch kein voller Takt', en: 'no full cycle yet' };
      const freq = meter.f > 0 ? st.si(meter.f, 'Hz') : t(idle);
      st.readout(`<span class="i">${t({ de: 'mittlerer Strom', en: 'mean current' })} <b>${st.fix(meter.iMean, 2)} A</b></span> &nbsp;·&nbsp; <span class="M">$M_M$ = <b>${st.fix(M * 1000, 1)} mNm</b></span> &nbsp;·&nbsp; ${t({ de: 'Schaltfrequenz', en: 'switching frequency' })} <b>${freq}</b> &nbsp;·&nbsp; <span class="w">ω = <b>${st.fix(state.w, state.w < 10 ? 2 : 0)} rad/s</b></span>`);
    });
  },
};

// ------------------------------------------------------------------ the sheet
export default {
  id: 'a06',
  blocks: [
    h({ de: 'Eine Versorgung, zwei Drehrichtungen', en: 'One supply, two directions of rotation' }),
    p({
      de: 'Dreht man den Strom um, dreht auch der Motor andersherum. Umstecken geht im Gerät aber nicht. Also übernehmen vier Schalter diese Arbeit. Sie sitzen wie ein H um den Motor.',
      en: 'Reverse the current and the motor turns the other way. But nobody can swap the wires inside a device. So four switches do this job. They sit around the motor like the letter H.',
    }),
    p({
      de: 'Die Schalter sind Transistoren. $T_{LH}$ heißt: links, oben (high). $T_{RL}$ heißt: rechts, unten (low). Neben jedem Schalter liegt eine Freilaufdiode $D$. Sie lässt Strom nur in Pfeilrichtung durch.',
      en: 'The switches are transistors. $T_{LH}$ means: left, high side. $T_{RL}$ means: right, low side. Beside each switch sits a freewheeling diode $D$ (Freilaufdiode). It lets current pass only in the direction of its arrow.',
    }),
    anim(bridgeAnim),
    tryIt({
      de: [
        'Wähle <b>Vorwärts</b>, dann <b>Rückwärts</b>. Folge den Punkten: Im Motor kehrt der Strom um, im Shunt fließt er am Ende wieder nach unten.',
        'Lass den Motor hochlaufen und drück <b>Bremsen</b>. Der Strom dreht sich um, und $ω$ fällt schnell.',
        'Vergleiche mit <b>Alle aus</b>: Der Strom verschwindet, und der Motor läuft nur langsam aus.',
        'Wähle <b>200 µs</b>, starte neu mit <b>Vorwärts</b> und schalte dann <b>Alle aus</b>. Der Strom sucht sich den Weg durch zwei Dioden.',
        'Klick im Bild $T_{LH}$ und $T_{LL}$ zusammen ein. Die Warnung zeigt den verbotenen Fall.',
      ],
      en: [
        'Choose <b>Forward</b>, then <b>Reverse</b>. Follow the dots: the current in the motor reverses, in the shunt it ends up flowing downwards again.',
        'Let the motor run up and press <b>Brake</b>. The current reverses, and $ω$ drops quickly.',
        'Compare with <b>All off</b>: the current disappears, and the motor only coasts down slowly.',
        'Choose <b>200 µs</b>, start again with <b>Forward</b> and then switch <b>All off</b>. The current finds its way through two diodes.',
        'Close $T_{LH}$ and $T_{LL}$ together by clicking in the picture. The warning shows the forbidden case.',
      ],
    }),

    h({ de: 'Die Zustände der Brücke', en: 'The states of the bridge' }),
    table({
      head: { de: ['Zustand', 'Geschlossen', 'Was passiert'], en: ['State', 'Closed', 'What happens'] },
      rows: [
        [{ de: 'vorwärts', en: 'forward' }, '$T_{LH}$, $T_{RL}$', { de: 'Strom von links nach rechts durch den Motor', en: 'current from left to right through the motor' }],
        [{ de: 'rückwärts', en: 'reverse' }, '$T_{RH}$, $T_{LL}$', { de: 'Strom von rechts nach links', en: 'current from right to left' }],
        [{ de: 'alle aus', en: 'all off' }, '–', { de: 'Strom fließt über zwei Dioden zurück, fällt schnell auf null', en: 'current flows back through two diodes, falls quickly to zero' }],
        [{ de: 'bremsen', en: 'brake' }, '$T_{LL}$, $T_{RL}$', { de: 'Motor kurzgeschlossen, seine Gegenspannung bremst ihn', en: 'motor short-circuited, its own back-EMF brakes it' }],
        [{ de: 'verboten', en: 'forbidden' }, { de: '$T_{LH}$ und $T_{LL}$ (oder $T_{RH}$ und $T_{RL}$)', en: '$T_{LH}$ and $T_{LL}$ (or $T_{RH}$ and $T_{RL}$)' }, { de: 'Brückenkurzschluss: Versorgung direkt auf Masse', en: 'shoot-through (Brückenkurzschluss): supply straight to ground' }],
      ],
    }),
    p({
      de: 'Warum braucht man die Dioden? Die Induktivität $L$ der Wicklung lässt den Strom nicht springen. Öffnen alle Schalter, muss er irgendwo weiterfließen. Die Dioden geben ihm einen Weg zurück in die Versorgung.',
      en: 'Why do we need the diodes? The inductance $L$ of the winding does not let the current jump. When all switches open, the current must keep flowing somewhere. The diodes give it a path back into the supply.',
    }),
    p({
      de: 'Unten sitzt der Shunt. Das ist ein winziger, genau bekannter Widerstand. An ihm misst man eine kleine Spannung und kennt damit den Strom. Bei $0,4$ A und $0,1 Ω$ sind das $0,04$ V.',
      en: 'At the bottom sits the shunt. It is a tiny resistor with an exactly known value. You measure the small voltage across it and then know the current. At $0.4$ A and $0.1 Ω$ this is $0.04$ V.',
    }),

    h({ de: 'Masche 1: eingeschaltet', en: 'Mesh 1: switched on' }),
    p({
      de: 'Wir gehen den Strompfad vorwärts einmal ab. Die Versorgungsspannung $U_H$ (in V) verteilt sich auf alle Teile. Wir sammeln die Teile einzeln ein.',
      en: 'We walk once along the forward current path. The supply voltage $U_H$ (in V) is shared by all parts. We collect the parts one by one.',
    }),
    steps({
      de: [
        'Zwei Schalter liegen im Weg. Jeder hat eingeschaltet einen kleinen Widerstand $R_{DS,on}$. Spannung: $2·R_{DS,on}·i$.',
        'Dann kommt die Wicklung mit dem Widerstand $R$. Spannung: $R·i$.',
        'Unten liegt der Shunt. Spannung: $R_{Shunt}·i$.',
        'Die Induktivität $L$ meldet sich nur, wenn sich der Strom ändert. Spannung: $L·di/dt$.',
        'Der drehende Motor erzeugt die Gegenspannung. Spannung: $k_e·ω$.',
        'Alle Teile zusammen ergeben $U_H$. Die drei Widerstände klammern wir zusammen.',
      ],
      en: [
        'Two switches are in the path. When on, each has a small resistance $R_{DS,on}$. Voltage: $2·R_{DS,on}·i$.',
        'Next comes the winding with its resistance $R$. Voltage: $R·i$.',
        'At the bottom is the shunt. Voltage: $R_{Shunt}·i$.',
        'The inductance $L$ only acts while the current changes. Voltage: $L·di/dt$.',
        'The turning motor produces the back-EMF (Gegenspannung). Voltage: $k_e·ω$.',
        'All parts together add up to $U_H$. We put the three resistances into one bracket.',
      ],
    }),
    formula('$U_H = (2·R_{DS,on} + R + R_{Shunt})·i + L·[[di|dt]] + k_e·ω$', {
      de: [
        ['U_H', 'Versorgungsspannung der Brücke in V, hier 12 V.'],
        ['R_{DS,on}', 'Widerstand eines eingeschalteten Transistors in Ω, hier 0,05 Ω.'],
        ['R', 'Widerstand der Motorwicklung in Ω, hier 5 Ω.'],
        ['R_{Shunt}', 'Messwiderstand in Ω, hier 0,1 Ω.'],
        ['i', 'Strom durch den Motor in A.'],
        ['L', 'Induktivität der Wicklung in H (Henry), hier 0,4 mH = 0,0004 H.'],
        ['di/dt', 'Steigung des Stroms in A/s: Wie schnell ändert er sich?'],
        ['k_e', 'Generatorkonstante in V·s, hier 0,024 V·s.'],
        ['ω', 'Drehzahl (Winkelgeschwindigkeit) in rad/s.'],
      ],
      en: [
        ['U_H', 'supply voltage of the bridge in V, here 12 V.'],
        ['R_{DS,on}', 'resistance of one switched-on transistor in Ω, here 0.05 Ω.'],
        ['R', 'resistance of the motor winding in Ω, here 5 Ω.'],
        ['R_{Shunt}', 'measuring resistor in Ω, here 0.1 Ω.'],
        ['i', 'current through the motor in A.'],
        ['L', 'inductance of the winding in H (henry), here 0.4 mH = 0.0004 H.'],
        ['di/dt', 'slope of the current in A/s: how fast does it change?'],
        ['k_e', 'generator constant in V·s, here 0.024 V·s.'],
        ['ω', 'speed (angular velocity) in rad/s.'],
      ],
    }),
    p({
      de: 'Die Klammer kürzen wir mit $R_{Σ}$ ab, der Summe der Widerstände in Ω. Mit Zahlen: $R_{Σ} = 2·0,05 + 5 + 0,1 = 5,2 Ω$. Jetzt lösen wir nach $di/dt$ auf.',
      en: 'We write $R_{Σ}$ for the bracket, the sum of the resistances in Ω. With numbers: $R_{Σ} = 2·0.05 + 5 + 0.1 = 5.2 Ω$. Now we solve for $di/dt$.',
    }),
    steps({
      de: [
        'Start: $U_H = R_{Σ}·i + L·di/dt + k_e·ω$.',
        'Auf beiden Seiten $R_{Σ}·i$ abziehen: $U_H − R_{Σ}·i = L·di/dt + k_e·ω$.',
        'Auf beiden Seiten $k_e·ω$ abziehen: $U_H − R_{Σ}·i − k_e·ω = L·di/dt$.',
        'Beide Seiten durch $L$ teilen. Links bleibt der Bruch, rechts steht nur noch $di/dt$.',
      ],
      en: [
        'Start: $U_H = R_{Σ}·i + L·di/dt + k_e·ω$.',
        'Subtract $R_{Σ}·i$ on both sides: $U_H − R_{Σ}·i = L·di/dt + k_e·ω$.',
        'Subtract $k_e·ω$ on both sides: $U_H − R_{Σ}·i − k_e·ω = L·di/dt$.',
        'Divide both sides by $L$. The fraction stays on the left, only $di/dt$ is left on the right.',
      ],
    }),
    formula('$[[di|dt]] = [[U_H − R_{Σ}·i − k_e·ω|L]]$', {
      de: [['R_{Σ}', '$2·R_{DS,on} + R + R_{Shunt}$, hier 5,2 Ω.'], ['oben', 'Spannung, die für die Spule übrig bleibt, in V.'], ['L', 'bremst die Änderung: großes $L$, flache Steigung.']],
      en: [['R_{Σ}', '$2·R_{DS,on} + R + R_{Shunt}$, here 5.2 Ω.'], ['top', 'voltage that is left for the coil, in V.'], ['L', 'slows the change: large $L$, gentle slope.']],
    }),
    p({
      de: 'Zahlenbeispiel mit $i = 0$ und $ω = 0$: $di/dt = 12/0,0004 = 30000$ A/s. Das sind $30$ A pro Millisekunde.',
      en: 'Number example with $i = 0$ and $ω = 0$: $di/dt = 12/0.0004 = 30000$ A/s. That is $30$ A per millisecond.',
    }),

    h({ de: 'Masche 2: alle Schalter aus', en: 'Mesh 2: all switches off' }),
    p({
      de: 'Jetzt fließt der Strom durch zwei Dioden zurück in die Versorgung. $U_H$ treibt ihn nicht mehr an, sondern drückt gegen ihn. Jede leitende Diode kostet dazu die Spannung $U_D$, hier $0,7$ V.',
      en: 'Now the current flows back into the supply through two diodes. $U_H$ no longer drives it but pushes against it. Each conducting diode also costs the voltage $U_D$, here $0.7$ V.',
    }),
    p({
      de: 'Die Transistoren sind aus, also fällt $2·R_{DS,on}$ weg. Keine Quelle treibt den Strom an. Darum steht links eine Null.',
      en: 'The transistors are off, so $2·R_{DS,on}$ disappears. No source drives the current. That is why the left side is zero.',
    }),
    formula('$0 = U_H + 2·U_D + (R + R_{Shunt})·i + L·[[di|dt]] + k_e·ω$', {
      de: [['U_H', 'steht jetzt auf der Gegenseite und bremst den Strom, in V.'], ['U_D', 'Durchlassspannung einer Diode in V, hier 0,7 V.'], ['(R + R_{Shunt})·i', 'Spannung an Wicklung und Shunt in V.'], ['L·di/dt', 'Spannung der Spule in V, sie hält den Strom am Laufen.']],
      en: [['U_H', 'now on the opposing side, slows the current, in V.'], ['U_D', 'forward voltage of one diode in V, here 0.7 V.'], ['(R + R_{Shunt})·i', 'voltage across winding and shunt in V.'], ['L·di/dt', 'voltage of the coil in V, it keeps the current going.']],
    }),
    steps({
      de: [
        'Wir wollen $L·di/dt$ allein haben. Also ziehen wir alle anderen Teile ab.',
        '$U_H$ abziehen: $−U_H = 2·U_D + (R + R_{Shunt})·i + L·di/dt + k_e·ω$.',
        '$2·U_D$ abziehen: $−U_H − 2·U_D = (R + R_{Shunt})·i + L·di/dt + k_e·ω$.',
        '$(R + R_{Shunt})·i$ abziehen: $−U_H − 2·U_D − (R + R_{Shunt})·i = L·di/dt + k_e·ω$.',
        '$k_e·ω$ abziehen: $−U_H − 2·U_D − (R + R_{Shunt})·i − k_e·ω = L·di/dt$.',
        'Durch $L$ teilen und das Minus vor den Bruch ziehen.',
      ],
      en: [
        'We want $L·di/dt$ alone. So we subtract all the other parts.',
        'Subtract $U_H$: $−U_H = 2·U_D + (R + R_{Shunt})·i + L·di/dt + k_e·ω$.',
        'Subtract $2·U_D$: $−U_H − 2·U_D = (R + R_{Shunt})·i + L·di/dt + k_e·ω$.',
        'Subtract $(R + R_{Shunt})·i$: $−U_H − 2·U_D − (R + R_{Shunt})·i = L·di/dt + k_e·ω$.',
        'Subtract $k_e·ω$: $−U_H − 2·U_D − (R + R_{Shunt})·i − k_e·ω = L·di/dt$.',
        'Divide by $L$ and move the minus sign in front of the fraction.',
      ],
    }),
    formula('$[[di|dt]] = −[[U_H + 2·U_D + (R + R_{Shunt})·i + k_e·ω|L]]$', {
      de: [['−', 'der Strom fällt.'], ['oben', 'alle Spannungen in V helfen beim Abbauen, darum fällt er schnell.']],
      en: [['−', 'the current falls.'], ['top', 'all voltages in V help to reduce it, so it falls fast.']],
    }),
    p({
      de: 'Zahlenbeispiel kurz vor null, also $i ≈ 0$ und $ω = 0$: $di/dt = −13,4/0,0004 = −33500$ A/s. Bei $i = 0$ sperren die Dioden. Der Strom bleibt null und wird nicht negativ.',
      en: 'Number example just before zero, so $i ≈ 0$ and $ω = 0$: $di/dt = −13.4/0.0004 = −33500$ A/s. At $i = 0$ the diodes block. The current stays zero and does not become negative.',
    }),

    example({
      title: { de: 'Wie steil steigt und fällt der Strom bei 0,4 A?', en: 'How steeply does the current rise and fall at 0.4 A?' },
      given: {
        de: ['$U_H = 12$ V', '$R_{DS,on} = 0,05 Ω$', '$R = 5 Ω$', '$R_{Shunt} = 0,1 Ω$', '$U_D = 0,7$ V', '$L = 0,0004$ H', '$ω = 0$', '$i = 0,4$ A'],
        en: ['$U_H = 12$ V', '$R_{DS,on} = 0.05 Ω$', '$R = 5 Ω$', '$R_{Shunt} = 0.1 Ω$', '$U_D = 0.7$ V', '$L = 0.0004$ H', '$ω = 0$', '$i = 0.4$ A'],
      },
      steps: {
        de: [
          '<b>Ein.</b> Spannung an den Widerständen: $5,2·0,4 = 2,08$ V.',
          'Für die Spule bleibt: $12 − 2,08 = 9,92$ V.',
          'Durch $L$ teilen: $9,92/0,0004 = 24800$ A/s. Der Strom steigt.',
          '<b>Aus.</b> Versorgung und zwei Dioden: $12 + 2·0,7 = 13,4$ V.',
          'Wicklung und Shunt: $5,1·0,4 = 2,04$ V.',
          'Zusammen: $13,4 + 2,04 = 15,44$ V. Alles drückt gegen den Strom.',
          'Durch $L$ teilen, Minus davor: $−15,44/0,0004 = −38600$ A/s. Der Strom fällt.',
          'Vergleich: $38600/24800 ≈ 1,56$. Er fällt etwa anderthalbmal so schnell, wie er steigt.',
        ],
        en: [
          '<b>On.</b> Voltage across the resistances: $5.2·0.4 = 2.08$ V.',
          'Left for the coil: $12 − 2.08 = 9.92$ V.',
          'Divide by $L$: $9.92/0.0004 = 24800$ A/s. The current rises.',
          '<b>Off.</b> Supply and two diodes: $12 + 2·0.7 = 13.4$ V.',
          'Winding and shunt: $5.1·0.4 = 2.04$ V.',
          'Together: $13.4 + 2.04 = 15.44$ V. All of it pushes against the current.',
          'Divide by $L$, minus sign in front: $−15.44/0.0004 = −38600$ A/s. The current falls.',
          'Compare: $38600/24800 ≈ 1.56$. It falls about one and a half times as fast as it rises.',
        ],
      },
      result: { de: 'ein: $+24800$ A/s, aus: $−38600$ A/s', en: 'on: $+24800$ A/s, off: $−38600$ A/s' },
    }),
    example({
      title: { de: 'Wie lange dauert es von 0 auf 0,4 A?', en: 'How long does it take from 0 to 0.4 A?' },
      given: {
        de: ['Steigung am Anfang: $30000$ A/s', 'Steigung bei $0,4$ A: $24800$ A/s', '$ω = 0$'],
        en: ['slope at the start: $30000$ A/s', 'slope at $0.4$ A: $24800$ A/s', '$ω = 0$'],
      },
      steps: {
        de: [
          'Die Steigung ändert sich nur wenig. Wir nehmen den Mittelwert: $(30000 + 24800)/2 = 27400$ A/s.',
          'Steigung heißt Stromänderung durch Zeit. Also ist Zeit gleich Stromänderung durch Steigung.',
          '$t = 0,4/27400 = 0,0000146$ s.',
        ],
        en: [
          'The slope changes only a little. We take the mean value: $(30000 + 24800)/2 = 27400$ A/s.',
          'Slope means change of current divided by time. So time is change of current divided by slope.',
          '$t = 0.4/27400 = 0.0000146$ s.',
        ],
      },
      result: { de: '$t ≈ 14,6$ µs, also weit unter einer Tausendstelsekunde', en: '$t ≈ 14.6$ µs, far less than a thousandth of a second' },
    }),

    h({ de: 'Den Strom festhalten: Zweipunktregelung', en: 'Holding the current: two-point control' }),
    p({
      de: 'Der Strom ändert sich also sehr schnell. Das nutzt ein einfacher Regler. Du gibst den Sollwert $i_{soll}$ in A vor, dazu ein schmales Band darum herum.',
      en: 'So the current changes very fast. A simple controller uses this. You choose the setpoint $i_{soll}$ in A and a narrow band around it.',
    }),
    p({
      de: 'Die Regel hat zwei Sätze. Ist der Strom an der unteren Grenze, wird eingeschaltet. Ist er an der oberen Grenze, wird ausgeschaltet. Dazwischen bleibt alles, wie es ist (Hysterese).',
      en: 'The rule has two sentences. At the lower limit, switch on. At the upper limit, switch off. In between everything stays as it is (hysteresis).',
    }),
    anim(hystAnim),
    tryIt({
      de: [
        'Schau dir eine Zacke an: Der Strom fällt steiler, als er steigt. Das hast du oben ausgerechnet.',
        'Mach das Band schmal. Der Strom wird ruhiger, aber die Schalter arbeiten viel öfter.',
        'Wähle <b>250 ms</b>. Die Zacken verschmelzen zu einem Band, und $ω$ steigt fast gerade.',
        'Warte bis zur Grenze. Die Schalter bleiben an, und der Strom sinkt trotzdem.',
        'Starte neu und stell $M_L$ auf 10 mNm. Bei 0,4 A schafft der Motor nur 9,6 mNm und bleibt stehen.',
      ],
      en: [
        'Look at one tooth: the current falls more steeply than it rises. You calculated this above.',
        'Make the band narrow. The current gets calmer, but the switches work much more often.',
        'Choose <b>250 ms</b>. The teeth merge into a band, and $ω$ rises almost in a straight line.',
        'Wait until the limit. The switches stay on, and the current drops all the same.',
        'Start again and set $M_L$ to 10 mNm. At 0.4 A the motor only makes 9.6 mNm and stands still.',
      ],
    }),
    p({
      de: 'Bei $±50$ mA schaltet die Brücke im Stillstand etwa $150000$ Mal pro Sekunde. Jedes Schalten macht etwas Wärme. Darum wählt man das Band in echt nicht beliebig schmal.',
      en: 'With $±50$ mA the bridge switches about $150000$ times per second at standstill. Every switching makes a little heat. So in reality the band cannot be as narrow as you like.',
    }),

    h({ de: 'Fester Strom heißt festes Moment', en: 'Fixed current means fixed torque' }),
    p({
      de: 'Das Motormoment $M_M$ (in N·m) hängt nur vom Strom ab. Hält der Regler den Strom fest, ist auch das Moment fest.',
      en: 'The motor torque $M_M$ (in N·m) depends only on the current. When the controller holds the current, the torque is fixed too.',
    }),
    formula('$M_M = k_m·i$', {
      de: [['M_M', 'Motormoment in N·m.'], ['k_m', 'Drehmomentkonstante in N·m/A, hier 0,024.'], ['i', 'Motorstrom in A.']],
      en: [['M_M', 'motor torque in N·m.'], ['k_m', 'torque constant in N·m/A, here 0.024.'], ['i', 'motor current in A.']],
    }),
    p({
      de: 'Zahlenbeispiel: $M_M = 0,024·0,4 = 0,0096$ N·m. Das sind $9,6$ mNm.',
      en: 'Number example: $M_M = 0.024·0.4 = 0.0096$ N·m. That is $9.6$ mNm.',
    }),
    p({
      de: 'Die Maschengleichung brauchst du jetzt nicht mehr. Um sie kümmert sich der Regler. Übrig bleibt nur die Gleichung für die Momente.',
      en: 'You no longer need the mesh equation. The controller takes care of it. Only the equation for the torques is left.',
    }),
    formula('$J·[[dω|dt]] = k_m·i − C_r·ω − M_L$', {
      de: [['J', 'Trägheitsmoment des Rotors in kg·m², hier $3·10^{-6}$.'], ['dω/dt', 'Beschleunigung in rad/s²: Wie schnell wächst die Drehzahl?'], ['C_r·ω', 'Reibmoment in N·m, wächst mit der Drehzahl.'], ['C_r', 'Reibkonstante in N·m·s, hier $3·10^{-6}$.'], ['M_L', 'Lastmoment in N·m.']],
      en: [['J', 'moment of inertia of the rotor in kg·m², here $3·10^{-6}$.'], ['dω/dt', 'acceleration in rad/s²: how fast does the speed grow?'], ['C_r·ω', 'friction torque in N·m, grows with speed.'], ['C_r', 'friction constant in N·m·s, here $3·10^{-6}$.'], ['M_L', 'load torque in N·m.']],
    }),
    p({
      de: 'Zahlenbeispiel beim Start ohne Last: $dω/dt = 0,0096/0,000003 = 3200$ rad/s². Nach einer Zehntelsekunde wären das ohne Reibung $320$ rad/s.',
      en: 'Number example at the start without load: $dω/dt = 0.0096/0.000003 = 3200$ rad/s². After a tenth of a second this would be $320$ rad/s without friction.',
    }),

    h({ de: 'Die Grenze: Wann reicht die Spannung nicht mehr?', en: 'The limit: when is the voltage no longer enough?' }),
    p({
      de: 'Mit der Drehzahl wächst die Gegenspannung $k_e·ω$. Irgendwann bleibt für die Spule nichts mehr übrig. Dann kann der Strom nicht mehr steigen, auch wenn die Schalter an sind.',
      en: 'The back-EMF $k_e·ω$ grows with speed. At some point nothing is left for the coil. Then the current cannot rise any more, even with the switches on.',
    }),
    steps({
      de: [
        'Der Strom soll steigen können. Also muss $di/dt$ größer als null sein.',
        'Dann muss der Zähler größer als null sein: $U_H − R_{Σ}·i − k_e·ω > 0$.',
        'Auf beiden Seiten $k_e·ω$ addieren: $U_H − R_{Σ}·i > k_e·ω$.',
        'Beide Seiten durch $k_e$ teilen. Links steht nun die größte Drehzahl.',
      ],
      en: [
        'The current must be able to rise. So $di/dt$ must be greater than zero.',
        'Then the numerator must be greater than zero: $U_H − R_{Σ}·i − k_e·ω > 0$.',
        'Add $k_e·ω$ on both sides: $U_H − R_{Σ}·i > k_e·ω$.',
        'Divide both sides by $k_e$. The left side is now the highest speed.',
      ],
    }),
    formula('$ω < [[U_H − R_{Σ}·i|k_e]]$', {
      de: [['ω', 'Drehzahl in rad/s, bis zu der der Regler den Strom halten kann.'], ['R_{Σ}·i', 'Spannung an allen Widerständen im Pfad in V.'], ['k_e', 'Generatorkonstante in V·s.']],
      en: [['ω', 'speed in rad/s up to which the controller can hold the current.'], ['R_{Σ}·i', 'voltage across all resistances in the path in V.'], ['k_e', 'generator constant in V·s.']],
    }),
    p({
      de: 'Zahlenbeispiel für $0,4$ A: $(12 − 2,08)/0,024 = 413$ rad/s. Darüber sinkt der Strom, und mit ihm das Moment.',
      en: 'Number example for $0.4$ A: $(12 − 2.08)/0.024 = 413$ rad/s. Above this the current drops, and the torque drops with it.',
    }),
    note({
      de: [
        'Vorwärts: $T_{LH}$ und $T_{RL}$. Rückwärts: $T_{RH}$ und $T_{LL}$. Nie beide Schalter einer Seite.',
        'Alle aus: Der Strom fließt durch zwei Dioden gegen $U_H$ und fällt schneller, als er steigt.',
        'Fester Strom heißt festes Moment $M_M = k_m·i$, solange $k_e·ω < U_H − R_{Σ}·i$ gilt.',
      ],
      en: [
        'Forward: $T_{LH}$ and $T_{RL}$. Reverse: $T_{RH}$ and $T_{LL}$. Never both switches of one side.',
        'All off: the current flows through two diodes against $U_H$ and falls faster than it rises.',
        'Fixed current means fixed torque $M_M = k_m·i$, as long as $k_e·ω < U_H − R_{Σ}·i$ holds.',
      ],
    }),

    quiz([
      {
        q: { de: 'Der Motor soll rückwärts laufen. Welche Schalter schließt du?', en: 'The motor should run in reverse. Which switches do you close?' },
        options: {
          de: ['$T_{LH}$ und $T_{RL}$', '$T_{RH}$ und $T_{LL}$', '$T_{LL}$ und $T_{RL}$'],
          en: ['$T_{LH}$ and $T_{RL}$', '$T_{RH}$ and $T_{LL}$', '$T_{LL}$ and $T_{RL}$'],
        },
        correct: 1,
        why: { de: 'Der Strom kommt rechts oben herein und geht links unten hinaus. Er fließt also von rechts nach links.', en: 'The current enters at the top right and leaves at the bottom left. So it flows from right to left.' },
      },
      {
        q: { de: 'Warum dürfen $T_{LH}$ und $T_{LL}$ nie gleichzeitig geschlossen sein?', en: 'Why must $T_{LH}$ and $T_{LL}$ never be closed at the same time?' },
        options: {
          de: ['Der Motor dreht dann zu schnell.', 'Der Motor bremst dann zu stark.', 'Die Versorgung ist dann direkt mit Masse verbunden.'],
          en: ['The motor then turns too fast.', 'The motor then brakes too hard.', 'The supply is then connected straight to ground.'],
        },
        correct: 2,
        why: { de: 'Im Weg liegen nur noch winzige Widerstände. Der Strom wird riesig und zerstört die Schalter.', en: 'Only tiny resistances are left in the path. The current becomes huge and destroys the switches.' },
      },
      {
        q: { de: 'Der Regler hält $i = 0,25$ A. Wie groß ist das Motormoment bei $k_m = 0,024$ N·m/A?', en: 'The controller holds $i = 0.25$ A. How large is the motor torque with $k_m = 0.024$ N·m/A?' },
        answer: 6, unit: 'mNm', decimals: 1,
        why: { de: '$M_M = 0,024·0,25 = 0,006$ N·m. Das sind $6$ mNm.', en: '$M_M = 0.024·0.25 = 0.006$ N·m. That is $6$ mNm.' },
      },
      {
        q: { de: 'Der Motor dreht mit $ω = 200$ rad/s, der Strom ist gerade null. Du schaltest vorwärts ein. Wie groß ist $di/dt$ in A pro Millisekunde?', en: 'The motor turns at $ω = 200$ rad/s, the current is zero right now. You switch on forward. How large is $di/dt$ in A per millisecond?' },
        answer: 18, unit: 'A/ms', decimals: 0,
        why: { de: 'Gegenspannung: $0,024·200 = 4,8$ V. Es bleiben $12 − 4,8 = 7,2$ V. Dann ist $7,2/0,0004 = 18000$ A/s, also $18$ A/ms.', en: 'Back-EMF: $0.024·200 = 4.8$ V. Left over: $12 − 4.8 = 7.2$ V. Then $7.2/0.0004 = 18000$ A/s, which is $18$ A/ms.' },
      },
    ]),
  ],
};
