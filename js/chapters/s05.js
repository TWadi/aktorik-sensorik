// S05 — Acceleration and angular rate: seismic mass, resonance, differential capacitor, Coriolis force.

import { h, p, anim, formula, tryIt, note, steps, example, quiz, table } from '../core/dsl.js';
import { Trace, clamp } from '../core/draw.js';
import {
  SEISMIC, CAP_SENSOR, GYRO, naturalFrequency, staticDeflection, amplitudeRatio, phaseLag, steadyDeflection,
  stepSeismic, classify, differentialCaps, capBridgeOut, coriolisForce, senseDeflection,
} from '../physics/inertial.js';

const TAU = 2 * Math.PI;
const toDeg = (rad) => (rad * 180) / Math.PI;

// ------------------------------------------------------------------ animation 1: seismic mass
const W0 = naturalFrequency(SEISMIC.m, SEISMIC.k); // rad/s, real sensor
const SLOWDOWN = 200;
const W0_SHOWN = W0 / SLOWDOWN; // rad/s on the screen (5 rad/s, so η = 2.5 gives 2 Hz)
const A0 = 10; // m/s², amplitude of the vibration
const Z0 = staticDeflection(SEISMIC.m, SEISMIC.k, A0) * 1e6; // µm, deflection for constant A0
const PX_PER_UM = 1.8;
const TRACE_SPAN = 8; // s on the screen = 40 ms in the sensor
const TRACE_SCALES = [1.2, 2.4, 6];

// 760 × 456
// left   16..370: verdict y 34, detail y 56 · acceleration label y 84, arrow y 100 (x 110..270)
//                 housing 300 × 142 centred at x 190 ± 12, y 122..264 · mass 40 × 56, y 136..192
//                 scale line y 212, its numbers y 230, its title y 250 · rail y 266, hatch y 268..276
//                 trace plot x 62..350, y 326..404 (title and legend y 318, ticks y 419, x title y 435)
// right 424..736: ratio plot y 44..214 (title and legend y 36, ticks y 229)
//                 phase plot y 284..404 (title y 276, ticks y 419, x title y 435)
const HOUSE = { x: 190, y: 122, w: 300, h: 142, wall: 6 };

const VERDICT = {
  ok: { de: 'Misst richtig (Fehler höchstens 5 %)', en: 'Measures correctly (error at most 5 %)' },
  high: { de: 'Zeigt zu viel: Resonanz', en: 'Shows too much: resonance' },
  low: { de: 'Zeigt zu wenig: Schwingung zu schnell', en: 'Shows too little: vibration too fast' },
};

function drawSeismic(st, shift, a, z) {
  const { D, C, t } = st;
  const cx = HOUSE.x + shift, left = cx - HOUSE.w / 2, right = cx + HOUSE.w / 2;
  D.text(`a = ${st.fix(a, 1)} m/s^2`, HOUSE.x, 84, { size: 14, bold: true, align: 'center', col: C.w });
  D.arrow(HOUSE.x, 100, HOUSE.x + a * 4, 100, C.w, 3.5);
  D.rect(left, HOUSE.y, HOUSE.w, HOUSE.h, { fill: C.panel, stroke: C.ink, lw: HOUSE.wall });
  D.line(24, 267, 356, 267, C.dim, 1.5);
  D.hatch(24, 268, 332, 8);
  // the mass lags behind, so positive z points against a positive acceleration (to the left)
  const mx = cx - clamp(z, -62, 62) * PX_PER_UM; // never through the wall
  D.spring(left + 3, 150, mx - 20, 150, { col: C.ink, amp: 8, coils: 6, lead: 6 });
  D.damper(left + 3, 177, mx - 20, 177, { col: C.dim, w: 9 });
  D.rect(mx - 20, 136, 40, 56, { fill: C.w, stroke: C.ink, r: 3 });
  D.text('m', mx, 164, { size: 16, bold: true, align: 'center', base: 'middle', col: C.white });
  D.line(cx - 50 * PX_PER_UM, 212, cx + 50 * PX_PER_UM, 212, C.dim, 1.5);
  for (let v = -50; v <= 50; v += 10) {
    const x = cx - v * PX_PER_UM;
    D.line(x, 212, x, v % 50 === 0 ? 218 : 215, C.dim, 1.5);
    if (v % 50 === 0) D.text(st.fix(v, 0), x, 231, { size: 12, col: C.dim, align: 'center' });
  }
  D.arrow(mx, 193, mx, 210, C.ink, 2);
  D.text(t({ de: 'z in µm', en: 'z in µm' }), cx, 251, { size: 12.5, align: 'center', bold: true });
}

function drawSeismicTrace(st, time, traces) {
  const { D, C, t } = st;
  const x0 = time - TRACE_SPAN;
  const a = traces.a.pts.filter(([tx]) => tx >= x0), z = traces.z.pts.filter(([tx]) => tx >= x0);
  const peak = [...a, ...z].reduce((m, [, v]) => Math.max(m, Math.abs(v)), 0);
  const full = TRACE_SCALES.find((s) => s >= peak) || TRACE_SCALES[TRACE_SCALES.length - 1];
  const tick = { 1.2: 1, 2.4: 2, 6: 5 }[full];
  const m = D.map({ x: 62, y: 326, w: 288, h: 78, x0, x1: time, y0: -full, y1: full });
  D.axes(m, {
    xt: [x0, x0 + TRACE_SPAN / 2, time], xf: (v) => st.fix(((v - time) / SLOWDOWN) * 1000, 0),
    yt: [-tick, 0, tick], yf: (v) => st.fix(v, 0),
    yl: t({ de: 'a in 10 m/s², z in 10 µm', en: 'a in 10 m/s², z in 10 µm' }), xl: t({ de: 'Zeit in ms (0 = jetzt)', en: 'time in ms (0 = now)' }),
  });
  D.legend([['a', C.ink], ['z', C.w]], 268, 318);
  D.series(m, a, C.ink, 1.8, [6, 4]);
  D.series(m, z, C.w, 2.6);
}

function drawResponse(st, eta, damping) {
  const { D, C, t } = st;
  const col = C.w;
  const mR = D.map({ x: 424, y: 44, w: 312, h: 170, x0: 0, x1: 2.6, y0: 0, y1: 5.4 });
  const xt = [0, 0.5, 1, 1.5, 2, 2.5], xf = (v) => st.fix(v, 1);
  D.axes(mR, { xt, yt: [0, 1, 2, 3, 4, 5], xf, yl: t({ de: 'Amplitudenverhältnis', en: 'amplitude ratio' }) });
  D.legend([[`D = ${st.fix(damping, 2)}`, col], [st.fix(0.7, 1), C.faint]], 598, 36);
  D.hline(mR, 1, C.dim);
  D.curve(mR, (x) => amplitudeRatio(x, 0.7), 0, 2.6, C.faint, 2);
  D.curve(mR, (x) => amplitudeRatio(x, damping), 0, 2.6, col, 2.6);
  D.dot(mR, eta, amplitudeRatio(eta, damping), C.bad, 6);
  const mP = D.map({ x: 424, y: 284, w: 312, h: 120, x0: 0, x1: 2.6, y0: 0, y1: 180 });
  D.axes(mP, { xt, yt: [0, 90, 180], xf, yf: (v) => `${v}°`, yl: t({ de: 'Verspätung φ (Phase)', en: 'delay φ (phase)' }), xl: 'η = ω/ω_0' });
  D.curve(mP, (x) => toDeg(phaseLag(x, 0.7)), 0, 2.6, C.faint, 2);
  D.curve(mP, (x) => toDeg(phaseLag(x, damping)), 0, 2.6, col, 2.6);
  D.dot(mP, eta, toDeg(phaseLag(eta, damping)), C.bad, 6);
}

const seismicAnim = {
  id: 's05-seismic',
  title: { de: 'Eine Masse verrät die Beschleunigung', en: 'A mass reveals the acceleration' },
  hint: {
    de: 'Zeitlupe, 200-mal langsamer. Die Auslenkung $z$ ist stark vergrößert, zählt nach links und passt in Größe und Phase. Der Weg des Gehäuses ist nicht maßstäblich. Bei „Konstant“ fährt die Kamera mit. $η$ wirkt nur bei „Vibration“, $a$ nur bei „Konstant“.',
    en: 'Slow motion, 200 times slower. The deflection $z$ is strongly enlarged, counts to the left and is right in size and phase. The travel of the housing is not to scale. In “Constant” the camera moves along. $η$ only acts in “Vibration”, $a$ only in “Constant”.',
  },
  height: 456,
  build(st) {
    const { D, t } = st;
    let time = 0, theta = 0, state = { z: 0, v: 0 }; // z here relative to the deflection for 10 m/s²
    const traces = { a: new Trace(900), z: new Trace(900) };
    const modeS = st.select({
      label: { de: 'Beschleunigung', en: 'Acceleration' }, value: 'vibration',
      options: [{ v: 'vibration', label: { de: 'Vibration', en: 'Vibration' } }, { v: 'constant', label: { de: 'Konstant', en: 'Constant' } }],
    });
    const etaS = st.slider({ label: { de: 'Tempo $η = ω/ω_0$', en: 'Pace $η = ω/ω_0$' }, min: 0.1, max: 2.5, step: 0.05, value: 0.3 });
    const dS = st.slider({ label: { de: 'Dämpfung $D$', en: 'Damping $D$' }, min: 0.1, max: 1.5, step: 0.05, value: 0.7 });
    const aS = st.slider({ label: { de: 'konstantes $a$', en: 'constant $a$' }, min: -20, max: 20, step: 1, value: 10, unit: 'm/s²' });

    st.loop((dt) => {
      const vib = modeS.value === 'vibration';
      const eta = vib ? etaS.value : 0;
      const damping = dS.value;
      time += dt;
      theta = (theta + eta * W0_SHOWN * dt) % TAU;
      const a = vib ? A0 * Math.cos(theta) : aS.value;
      if (vib) state = { z: steadyDeflection(eta, damping, theta), v: 0 };
      else for (let k = 0; k < 8; k++) state = stepSeismic(state, a / A0, W0_SHOWN, damping, dt / 8);
      const z = state.z * Z0; // µm
      if (dt > 0) { traces.a.push(time, a / A0); traces.z.push(time, state.z); }

      const ratio = amplitudeRatio(eta, damping), phase = toDeg(phaseLag(eta, damping));
      const verdict = VERDICT[classify(ratio)];
      D.clear();
      D.text(vib ? t(verdict) : t({ de: 'Konstant: Die Masse findet eine neue Ruhelage', en: 'Constant: the mass finds a new rest position' }), 24, 34, { size: 15, bold: true });
      D.text(vib
        ? t({ de: `Das Gehäuse zittert mit ${st.fix((eta * W0) / TAU, 0)} Hz.`, en: `The housing shakes at ${st.fix((eta * W0) / TAU, 0)} Hz.` })
        : t({ de: 'Gleich bleibendes a bedeutet η = 0.', en: 'An unchanging a means η = 0.' }), 24, 56, { size: 13, col: st.C.dim });
      drawSeismic(st, vib ? -12 * Math.cos(theta) : 0, a, z);
      drawSeismicTrace(st, time, traces);
      drawResponse(st, eta, damping);

      if (vib) {
        st.readout(`$η$ = <b>${st.fix(eta, 2)}</b> &nbsp;·&nbsp; ${t({ de: 'Amplitudenverhältnis', en: 'amplitude ratio' })} = <b>${st.fix(ratio, 3)}</b> &nbsp;·&nbsp; ${t({ de: 'größte Auslenkung', en: 'largest deflection' })}: <span class="w"><b>${st.fix(ratio * Z0, 1)} µm</b></span> ${t({ de: 'statt', en: 'instead of' })} ${st.fix(Z0, 1)} µm &nbsp;·&nbsp; $φ$ = <b>${st.fix(phase, 0)}°</b> &nbsp;·&nbsp; <b>${t(verdict)}</b>`);
      } else {
        st.readout(`$a$ = <b>${st.fix(a, 0)} m/s²</b> &nbsp;·&nbsp; ${t({ de: 'Ruhelage', en: 'rest position' })} $m·a/k$ = <b>${st.fix(staticDeflection(SEISMIC.m, SEISMIC.k, a) * 1e6, 1)} µm</b> &nbsp;·&nbsp; ${t({ de: 'gerade', en: 'right now' })} $z$ = <span class="w"><b>${st.fix(z, 1)} µm</b></span>`);
      }
    });
  },
};

// ------------------------------------------------------------------ animation 2: differential capacitor
const DD_MAX = 1.6; // µm, keeps a gap of 0.4 µm
const PX_GAP = 40; // px per µm
const SWING = { size: 1, period: 5 }; // µm, s

// 760 × 440
// left   24..380: rail y 50 (label y 40) · resistors x 44 (labels x 64) · U_a arrow y 180, x 68..104, label y 200
//                 plates x 130..240: plate 1 y 90..100, plate 2 y 260..270, middle plate 176..184 ± 64
//                 names at x 156, y 80 and y 288 · gap arrows x 256, gap labels x 266..376
//                 rail y 310, earth y 310..326 · text rows y 356, 378, 400
// right 440..736: capacitance plot y 44..204 (title and legend y 36, ticks y 219)
//                 voltage plot y 274..394 (title y 266, ticks y 409, x title y 425)
function drawPlates(st, dd, caps, Ue, Ua) {
  const { D, C, t } = st;
  const mid = 180 - dd * PX_GAP;
  D.wire([[145, 90], [145, 50], [44, 50], [44, 70]]);
  D.wire([[145, 270], [145, 310], [44, 310], [44, 290]]);
  D.resistor(44, 60, 44, 180);
  D.resistor(44, 180, 44, 300);
  D.text('R', 64, 120, { bold: true, base: 'middle' });
  D.text('R', 64, 240, { bold: true, base: 'middle' });
  D.gnd(95, 310);
  D.text(`U_e = ${st.fix(Ue, 1)} V`, 44, 38, { size: 14, bold: true, col: C.U });
  D.wire([[44, 180], [64, 180]]);
  D.wire([[130, mid], [112, mid], [112, 180]], C.w);
  D.node(44, 180); D.node(64, 180); D.node(112, 180, C.w);
  D.arrow(106, 180, 70, 180, C.U, 2);
  D.text('U_a', 88, 201, { size: 14, bold: true, align: 'center', col: C.U });
  D.rect(130, 90, 110, 10, { fill: C.cu, stroke: C.ink });
  D.rect(130, 260, 110, 10, { fill: C.fe, stroke: C.ink });
  D.rect(130, mid - 4, 110, 8, { fill: C.w, stroke: C.ink });
  D.text(t({ de: 'Platte 1, fest', en: 'plate 1, fixed' }), 156, 80);
  D.text(t({ de: 'Platte 2, fest', en: 'plate 2, fixed' }), 156, 289);
  const gap = (y0, y1, name, d, c) => {
    const y = (y0 + y1) / 2;
    D.arrow(256, y, 256, y0, C.ink, 1.5); D.arrow(256, y, 256, y1, C.ink, 1.5);
    D.text(`d_${name} = ${st.fix(d, 2)} µm`, 266, y - 4);
    D.text(`C_${name} = ${st.fix(c * 1e12, 2)} pF`, 266, y + 14, { bold: true });
  };
  gap(100, mid - 4, 1, 2 - dd, caps.c1);
  gap(mid + 4, 260, 2, 2 + dd, caps.c2);
  D.text(`Δd = ${st.fix(dd, 2)} µm`, 24, 356, { size: 15, bold: true, col: C.w });
  D.text(`U_a = ${st.fix(Ua, 2)} V`, 180, 356, { size: 15, bold: true, col: C.U });
  D.text(t({ de: 'Grün: bewegliche Platte, sie hängt an der Masse.', en: 'Green: moving plate, attached to the mass.' }), 24, 380);
  D.text(t({ de: 'Plus heißt: näher an Platte 1.', en: 'Plus means: closer to plate 1.' }), 24, 400);
}

const capacitiveAnim = {
  id: 's05-capacitive',
  title: { de: 'Drei Platten, zwei Kondensatoren', en: 'Three plates, two capacitors' },
  hint: {
    de: 'Die Abstände sind stark vergrößert, das Tempo ist verlangsamt. In Wirklichkeit ist $U_e$ eine schnelle Wechselspannung. Gezeigt sind ihre Amplituden. Ein Minus bei $U_a$ heißt: Sie schwingt umgekehrt.',
    en: 'The gaps are strongly enlarged and the pace is slowed down. In reality $U_e$ is a fast alternating voltage. The amplitudes are shown. A minus at $U_a$ means: it swings the other way round.',
  },
  height: 440,
  build(st) {
    const { D, C, t } = st;
    let phase = 0;
    const swingT = st.toggle({ label: { de: 'Platte schwingt von selbst', en: 'Plate swings by itself' }, value: true });
    const ddS = st.slider({ label: { de: 'Verschiebung $Δd$', en: 'Shift $Δd$' }, min: -DD_MAX, max: DD_MAX, step: 0.05, value: 0, unit: 'µm', on: () => swingT.set(false) });
    const ueS = st.slider({ label: { de: 'Versorgung $U_e$', en: 'Supply $U_e$' }, min: 1, max: 10, step: 0.5, value: 5, unit: 'V' });
    const capsAt = (um) => differentialCaps(CAP_SENSOR.A, CAP_SENSOR.d0, um * 1e-6, CAP_SENSOR.epsR);
    const outAt = (um) => capBridgeOut(ueS.value, CAP_SENSOR.d0, um * 1e-6);

    st.loop((dt) => {
      if (swingT.value && dt > 0) {
        phase = (phase + (TAU * dt) / SWING.period) % TAU;
        ddS.set(Number((SWING.size * Math.sin(phase)).toFixed(2)));
      }
      const dd = swingT.value ? SWING.size * Math.sin(phase) : ddS.value;
      const caps = capsAt(dd), Ua = outAt(dd);
      D.clear();
      drawPlates(st, dd, caps, ueS.value, Ua);

      const xt = [-2, -1, 0, 1, 2], xf = (v) => st.fix(v, 0);
      const mC = D.map({ x: 440, y: 44, w: 296, h: 160, x0: -2, x1: 2, y0: 0, y1: 24 });
      D.axes(mC, { xt, xf, yt: [0, 5, 10, 15, 20], yl: t({ de: 'Kapazität in pF', en: 'capacitance in pF' }) });
      D.legend([['C_1', C.cu], ['C_2', C.fe]], 640, 36);
      D.curve(mC, (v) => capsAt(v).c1 * 1e12, -DD_MAX, DD_MAX, C.cu, 2.8);
      D.curve(mC, (v) => capsAt(v).c2 * 1e12, -DD_MAX, DD_MAX, C.fe, 2.8);
      D.vline(mC, dd, C.dim);
      D.dot(mC, dd, caps.c1 * 1e12, C.cu, 5);
      D.dot(mC, dd, caps.c2 * 1e12, C.fe, 5);
      const mU = D.map({ x: 440, y: 274, w: 296, h: 120, x0: -2, x1: 2, y0: -4.5, y1: 4.5 });
      D.axes(mU, { xt, xf, yt: [-4, -2, 0, 2, 4], yf: (v) => st.fix(v, 0), yl: t({ de: 'Ausgang U_a in V', en: 'output U_a in V' }), xl: t({ de: 'Verschiebung Δd in µm', en: 'shift Δd in µm' }) });
      D.curve(mU, outAt, -DD_MAX, DD_MAX, C.U, 2.8);
      D.dot(mU, dd, Ua, C.U, 6);

      st.readout(`$Δd$ = <span class="w"><b>${st.fix(dd, 2)} µm</b></span> &nbsp;·&nbsp; $C_1$ = <b>${st.fix(caps.c1 * 1e12, 2)} pF</b> &nbsp;·&nbsp; $C_2$ = <b>${st.fix(caps.c2 * 1e12, 2)} pF</b> &nbsp;·&nbsp; $U_a = U_e·Δd/(2·d_0)$ = <span class="U"><b>${st.fix(Ua, 2)} V</b></span>`);
    });
  },
};

// ------------------------------------------------------------------ animation 3: gyroscope
const SHAKE_HZ = 0.5; // vibration on the screen
const GYRO_SPAN = 6; // s shown in the plots
const DRIVE_PX = 58; // drawn amplitude along the drive axis
const SENSE_PX = 16; // drawn sideways deflection per rad/s
const FORCE_PX = 24; // drawn force arrow per rad/s
const PLATE = { x: 214, y: 218 };

// 760 × 420
// left   16..430: header y 28 · turntable centre (214, 218), radius 170 (x 44..384, y 48..388)
//                 frame 260 × 212 turning inside it (corner radius 168)
//                 rotation arrow radius 182 around angle 0 (x up to 400) · "Ω" text x 408, y 218
//                 bottom row y 408 · right 500..736: speed plot y 44..164, force plot y 234..354 (x title y 385)
function drawGyro(st, angle, omega, u, speed) {
  const { D, C, ctx } = st;
  D.circle(PLATE.x, PLATE.y, 170, { fill: C.panel, stroke: C.faint, lw: 1.5 });
  const span = 0.28 * Math.abs(omega);
  const turn = Math.sign(omega); // positive = counter-clockwise on the screen
  D.arcArrow(PLATE.x, PLATE.y, 182, turn * span, -turn * span, C.w, 4);
  D.text('Ω', 410, PLATE.y, { size: 17, bold: true, base: 'middle', col: C.w });
  ctx.save();
  ctx.translate(PLATE.x, PLATE.y);
  ctx.rotate(-angle);
  D.rect(-130, -106, 260, 212, { stroke: C.ink, lw: 5, r: 4 });
  D.line(-120, 0, 120, 0, C.faint, 1.2, [3, 5]);
  const wide = SENSE_PX * Math.abs(omega);
  const path = [];
  for (let k = 0; k <= 48; k++) path.push([DRIVE_PX * Math.sin((TAU * k) / 48), wide * Math.cos((TAU * k) / 48)]);
  D.poly(path, C.dim, 1.5, { dash: [4, 4] });
  const mx = DRIVE_PX * u, my = SENSE_PX * omega * speed; // to the right of the motion for Ω > 0
  D.spring(-127, 0, mx - 15, my, { col: C.dim, amp: 6, coils: 6, lead: 6, lw: 1.6 });
  D.spring(127, 0, mx + 15, my, { col: C.dim, amp: 6, coils: 6, lead: 6, lw: 1.6 });
  const push = FORCE_PX * omega * speed;
  if (Math.abs(push) > 0.5) D.arrow(mx, my, mx, my + push + Math.sign(push) * 15, C.M, 4);
  D.rect(mx - 15, my - 15, 30, 30, { fill: C.fe, stroke: C.ink, lw: 2, r: 3 });
  D.arrow(mx, my, mx + 44 * speed, my, C.w, 4);
  ctx.restore();
}

const gyroAnim = {
  id: 's05-gyro',
  title: { de: 'Drehung schiebt die Masse zur Seite', en: 'Rotation pushes the mass sideways' },
  hint: {
    de: 'Blick von oben. Die Drehung läuft in Echtzeit. Das Schwingen ist extreme Zeitlupe, und die seitliche Auslenkung ist viele Millionen Mal vergrößert. Bei plus dreht der Rahmen gegen den Uhrzeigersinn.',
    en: 'View from above. The rotation runs in real time. The vibration is extreme slow motion, and the sideways deflection is enlarged many million times. Plus means that the frame turns counter-clockwise.',
  },
  height: 420,
  build(st) {
    const { D, C, t } = st;
    let time = 0, angle = 0, theta = 0;
    const traces = { v: new Trace(500), F: new Trace(500) };
    const omegaS = st.slider({ label: { de: 'Drehrate $Ω$', en: 'Angular rate $Ω$' }, min: -2, max: 2, step: 0.1, value: 1, unit: 'rad/s' });
    st.button({ de: 'Drehung stoppen', en: 'Stop rotation' }, () => omegaS.set(0));

    st.loop((dt) => {
      const omega = omegaS.value;
      time += dt;
      angle = (angle + omega * dt) % TAU;
      theta = (theta + TAU * SHAKE_HZ * dt) % TAU;
      const speed = Math.cos(theta); // relative to the peak speed
      const v = GYRO.v * speed;
      const F = coriolisForce(GYRO.m, v, omega);
      if (dt > 0) { traces.v.push(time, v); traces.F.push(time, F * 1e10); }

      D.clear();
      D.legend([[t({ de: 'Geschwindigkeit v', en: 'speed v' }), C.w], [t({ de: 'Corioliskraft F_c', en: 'Coriolis force F_c' }), C.M]], 24, 28);
      drawGyro(st, angle, omega, Math.sin(theta), speed);
      const x0 = time - GYRO_SPAN;
      const seen = (tr) => tr.pts.filter(([tx]) => tx >= x0);
      const mV = D.map({ x: 500, y: 44, w: 236, h: 120, x0, x1: time, y0: -0.13, y1: 0.13 });
      D.axes(mV, { xt: [], yt: [-0.1, 0, 0.1], yf: (n) => st.fix(n, 1), yl: t({ de: 'v in m/s', en: 'v in m/s' }) });
      D.series(mV, seen(traces.v), C.w, 2.6);
      const mF = D.map({ x: 500, y: 234, w: 236, h: 120, x0, x1: time, y0: -4.8, y1: 4.8 });
      D.axes(mF, { xt: [], yt: [-4, -2, 0, 2, 4], yf: (n) => st.fix(n, 0), yl: t({ de: 'F_c in 10^{-10} N', en: 'F_c in 10^{-10} N' }), xl: t({ de: 'Zeit → (Zeitlupe)', en: 'time → (slow motion)' }) });
      D.series(mF, seen(traces.F), C.M, 2.6);

      const Fmax = Math.abs(coriolisForce(GYRO.m, GYRO.v, omega));
      st.readout(`$Ω$ = <span class="w"><b>${st.fix(omega, 1)} rad/s</b></span> = ${st.fix(toDeg(omega), 0)} °/s &nbsp;·&nbsp; ${t({ de: 'größte Kraft', en: 'largest force' })} $2·m·v·Ω$ = <span class="M"><b>${st.num(Fmax, 2)} N</b></span> &nbsp;·&nbsp; ${t({ de: 'seitliche Auslenkung', en: 'sideways deflection' })}: <b>${st.si(senseDeflection(Fmax, GYRO.ks), 'm', 2)}</b>${omega === 0 ? ` &nbsp;·&nbsp; ${t({ de: 'keine Drehung, keine Kraft', en: 'no rotation, no force' })}` : ''}`);
    });
  },
};

// ------------------------------------------------------------------ the sheet
export default {
  id: 's05',
  blocks: [
    h({ de: 'Eine Masse, die zurückbleibt', en: 'A mass that stays behind' }),
    p({
      de: 'Du stehst im Bus, und er bremst. Dein Körper will weiter, also kippst du nach vorn. Je stärker der Bus bremst, desto weiter kippst du.',
      en: 'You are standing in a bus, and it brakes. Your body wants to keep going, so you tip forward. The harder the bus brakes, the further you tip.',
    }),
    p({
      de: 'Genau so arbeitet ein <b>Beschleunigungssensor</b>. In einem Gehäuse hängt eine kleine Masse an einer Feder. Man nennt sie <b>seismische Masse</b>.',
      en: 'An <b>acceleration sensor</b> (Beschleunigungssensor) works in exactly this way. Inside a housing a small mass hangs on a spring. It is called the <b>seismic mass</b> (seismische Masse).',
    }),
    p({
      de: 'Wird das Gehäuse nach rechts beschleunigt, bleibt die Masse links zurück. Die <b>Auslenkung</b> $z$ (in m) sagt, wie weit. Sie ist unser Maß für die Beschleunigung $a$ (in m/s²).',
      en: 'If the housing is accelerated to the right, the mass stays behind on the left. The <b>deflection</b> (Auslenkung) $z$ (in m) says how far. It is our measure for the acceleration $a$ (in m/s²).',
    }),
    p({
      de: 'Zwei Regler brauchst du gleich. $η$ („eta“) sagt, wie schnell das Gehäuse zittert. $D$ sagt, wie stark die Masse gebremst wird. Beide erklären wir danach genau.',
      en: 'You will need two sliders in a moment. $η$ (“eta”) says how fast the housing shakes. $D$ says how strongly the mass is braked. We explain both in detail afterwards.',
    }),
    anim(seismicAnim),
    tryIt({
      de: [
        'Lass $η = 0,3$ und $D = 0,7$. Die Masse folgt $a$ fast perfekt: rund 10 µm bei 10 m/s².',
        'Stell $D$ auf 0,1 und $η$ auf 1. Jetzt schwingt die Masse 50 µm weit. Der Sensor zeigt fünfmal zu viel!',
        'Stell $D$ zurück auf 0,7 und $η$ auf 2,5. Die Masse kommt nicht mehr mit: nur noch 1,6 µm.',
        'Wähle <b>Konstant</b> und ändere $a$ mit $D = 0,1$. Die Masse pendelt lange, bis sie ruht. Mit $D = 0,7$ geht es schnell.',
      ],
      en: [
        'Keep $η = 0.3$ and $D = 0.7$. The mass follows $a$ almost perfectly: about 10 µm at 10 m/s².',
        'Set $D$ to 0.1 and $η$ to 1. Now the mass swings 50 µm far. The sensor shows five times too much!',
        'Set $D$ back to 0.7 and $η$ to 2.5. The mass can no longer keep up: only 1.6 µm are left.',
        'Choose <b>Constant</b> and change $a$ with $D = 0.1$. The mass swings for a long time before it rests. With $D = 0.7$ it is quick.',
      ],
    }),

    h({ de: 'Welche Kräfte wirken auf die Masse?', en: 'Which forces act on the mass?' }),
    p({
      de: 'Das Gesetz von Newton sagt: Kraft ist Masse mal Beschleunigung. Zwei Kräfte ziehen die Masse hinter dem Gehäuse her.',
      en: 'Newton’s law says: force is mass times acceleration. Two forces pull the mass along behind the housing.',
    }),
    table({
      head: { de: ['Ausdruck', 'Bedeutung', 'Einheit'], en: ['Term', 'Meaning', 'Unit'] },
      rows: [
        ['$m$', { de: 'die seismische Masse', en: 'the seismic mass' }, 'kg'],
        ['$z′$', { de: '„z Strich“: Tempo der Auslenkung, also Änderung von $z$ pro Sekunde', en: '“z prime”: speed of the deflection, so the change of $z$ per second' }, 'm/s'],
        ['$z″$', { de: '„z zwei Strich“: Beschleunigung der Auslenkung, also Änderung von $z′$ pro Sekunde', en: '“z double prime”: acceleration of the deflection, so the change of $z′$ per second' }, 'm/s²'],
        ['$k·z$', { de: 'Federkraft. $k$ ist die Federsteife in N/m: Kraft pro Meter.', en: 'spring force. $k$ is the spring stiffness (Federsteife) in N/m: force per metre.' }, 'N'],
        ['$c·z′$', { de: 'Dämpferkraft. $c$ ist die Dämpfungskonstante in N·s/m: Kraft pro Tempo.', en: 'damper force. $c$ is the damping constant (Dämpfungskonstante) in N·s/m: force per speed.' }, 'N'],
      ],
    }),
    steps({
      de: [
        'Das Gehäuse beschleunigt mit $a$. Die Masse bleibt mit $z″$ zurück. Sie selbst beschleunigt also mit $a − z″$.',
        'Newton: $m·(a − z″) = c·z′ + k·z$. Rechts stehen Dämpferkraft und Federkraft.',
        'Klammer auflösen: $m·a − m·z″ = c·z′ + k·z$.',
        'Auf beiden Seiten $m·z″$ addieren: $m·a = m·z″ + c·z′ + k·z$.',
        'Seiten tauschen. Fertig.',
      ],
      en: [
        'The housing accelerates with $a$. The mass falls behind with $z″$. So the mass itself accelerates with $a − z″$.',
        'Newton: $m·(a − z″) = c·z′ + k·z$. Damper force and spring force are on the right.',
        'Multiply out the bracket: $m·a − m·z″ = c·z′ + k·z$.',
        'Add $m·z″$ on both sides: $m·a = m·z″ + c·z′ + k·z$.',
        'Swap the sides. Done.',
      ],
    }),
    formula('$m·z″ + c·z′ + k·z = m·a$', {
      de: [['m·z″', 'Trägheit: Die Masse will nicht schneller oder langsamer werden, in N.'], ['c·z′', 'Der Dämpfer bremst die Bewegung, in N.'], ['k·z', 'Die Feder zieht zur Mitte zurück, in N.'], ['m·a', 'der Antrieb von außen: Masse mal Beschleunigung des Gehäuses, in N.']],
      en: [['m·z″', 'inertia: the mass does not want to become faster or slower, in N.'], ['c·z′', 'the damper brakes the motion, in N.'], ['k·z', 'the spring pulls back to the middle, in N.'], ['m·a', 'the drive from outside: mass times acceleration of the housing, in N.']],
    }),
    p({
      de: 'Zahlen: 0,1 g sind $10^{-4}$ kg. Bei $a = 10$ m/s² ist der Antrieb $m·a = 10^{-4}·10 = 0,001$ N. Das ist 1 mN, eine winzige Kraft.',
      en: 'Numbers: 0.1 g is $10^{-4}$ kg. At $a = 10$ m/s² the drive is $m·a = 10^{-4}·10 = 0.001$ N. That is 1 mN, a tiny force.',
    }),

    h({ de: 'Fall 1: Die Beschleunigung bleibt gleich', en: 'Case 1: the acceleration stays the same' }),
    p({
      de: 'Nach kurzem Pendeln ruht die Masse an einer neuen Stelle. Dann bewegt sich $z$ nicht mehr.',
      en: 'After a short swing the mass rests at a new place. Then $z$ no longer moves.',
    }),
    steps({
      de: [
        'Keine Bewegung heißt $z′ = 0$ und $z″ = 0$.',
        'Einsetzen: $m·0 + c·0 + k·z = m·a$.',
        'Es bleibt: $k·z = m·a$.',
        'Durch $k$ teilen: $z = [[m·a|k]]$.',
      ],
      en: [
        'No motion means $z′ = 0$ and $z″ = 0$.',
        'Insert: $m·0 + c·0 + k·z = m·a$.',
        'What remains: $k·z = m·a$.',
        'Divide by $k$: $z = [[m·a|k]]$.',
      ],
    }),
    formula('$z = [[m·a|k]]$', {
      de: [['z', 'Auslenkung in Ruhe, in m.'], ['m', 'Masse in kg: Schwerer heißt mehr Auslenkung.'], ['a', 'Beschleunigung in m/s².'], ['k', 'Federsteife in N/m: Steifer heißt weniger Auslenkung.']],
      en: [['z', 'deflection at rest, in m.'], ['m', 'mass in kg: heavier means more deflection.'], ['a', 'acceleration in m/s².'], ['k', 'spring stiffness in N/m: stiffer means less deflection.']],
    }),
    p({
      de: 'Zahlen mit $k = 100$ N/m: $z = 0,001/100 = 10^{-5}$ m, also 10 µm. In Worten: Doppeltes $a$ gibt doppeltes $z$. Der Sensor ist linear.',
      en: 'Numbers with $k = 100$ N/m: $z = 0.001/100 = 10^{-5}$ m, so 10 µm. In words: twice the $a$ gives twice the $z$. The sensor is linear.',
    }),

    h({ de: 'Zwei Kennwerte: $ω_0$ und $D$', en: 'Two characteristic numbers: $ω_0$ and $D$' }),
    p({
      de: 'Zupfst du die Masse an, schwingt sie in ihrem eigenen Takt. Dieses Tempo heißt <b>Eigenkreisfrequenz</b> $ω_0$ und hat die Einheit rad/s.',
      en: 'If you pluck the mass, it swings at its own beat. This pace is called the <b>natural angular frequency</b> (Eigenkreisfrequenz) $ω_0$ and has the unit rad/s.',
    }),
    steps({
      de: [
        'Ohne Dämpfer und ohne $a$ bleibt: $m·z″ + k·z = 0$.',
        '$k·z$ auf beiden Seiten abziehen: $m·z″ = −k·z$.',
        'Durch $m$ teilen: $z″ = −[[k|m]]·z$.',
        'Für jede Kosinus-Schwingung mit dem Tempo $ω_0$ gilt: $z″ = −ω_0^2·z$. (Kosinus zweimal ableiten.)',
        'Vergleichen: $ω_0^2 = [[k|m]]$.',
        'Wurzel ziehen: $ω_0 = √(k/m)$.',
      ],
      en: [
        'Without damper and without $a$ we are left with: $m·z″ + k·z = 0$.',
        'Subtract $k·z$ on both sides: $m·z″ = −k·z$.',
        'Divide by $m$: $z″ = −[[k|m]]·z$.',
        'Every cosine swing with the pace $ω_0$ obeys: $z″ = −ω_0^2·z$. (Take the derivative of the cosine twice.)',
        'Compare: $ω_0^2 = [[k|m]]$.',
        'Take the square root: $ω_0 = √(k/m)$.',
      ],
    }),
    p({
      de: 'Die <b>Dämpfung</b> $D$ sagt, wie schnell das Pendeln aufhört. Wir finden sie durch Vergleich mit der Standardform von Blatt A10.',
      en: 'The <b>damping</b> (Dämpfung) $D$ says how quickly the swinging stops. We find it by comparing with the standard form from sheet A10.',
    }),
    steps({
      de: [
        'Ganze Gleichung durch $m$ teilen: $z″ + [[c|m]]·z′ + [[k|m]]·z = a$.',
        'Die Standardform lautet: $z″ + 2·D·ω_0·z′ + ω_0^2·z = a$.',
        'Die Teile vor $z′$ vergleichen: $2·D·ω_0 = [[c|m]]$.',
        'Durch $2·ω_0$ teilen: $D = [[c|2·m·ω_0]]$.',
      ],
      en: [
        'Divide the whole equation by $m$: $z″ + [[c|m]]·z′ + [[k|m]]·z = a$.',
        'The standard form reads: $z″ + 2·D·ω_0·z′ + ω_0^2·z = a$.',
        'Compare the parts in front of $z′$: $2·D·ω_0 = [[c|m]]$.',
        'Divide by $2·ω_0$: $D = [[c|2·m·ω_0]]$.',
      ],
    }),
    formula('$ω_0 = √(k/m)$ &emsp;&emsp; $D = [[c|2·m·ω_0]]$', {
      de: [['ω_0', 'Eigenkreisfrequenz in rad/s. Steife Feder und kleine Masse machen sie groß.'], ['D', 'Dämpfung, ohne Einheit. Unter 1 schwingt die Masse über.'], ['c', 'Dämpfungskonstante in N·s/m.']],
      en: [['ω_0', 'natural angular frequency in rad/s. A stiff spring and a small mass make it large.'], ['D', 'damping, no unit. Below 1 the mass overshoots.'], ['c', 'damping constant in N·s/m.']],
    }),
    p({
      de: 'Zahlen: $ω_0 = √(100/10^{-4}) = √(10^6) = 1000$ rad/s. Geteilt durch $2·π$ sind das 159 Schwingungen pro Sekunde, also 159 Hz.',
      en: 'Numbers: $ω_0 = √(100/10^{-4}) = √(10^6) = 1000$ rad/s. Divided by $2·π$ that is 159 swings per second, so 159 Hz.',
    }),
    p({
      de: 'Mit $c = 0,14$ N·s/m ist $D = 0,14/(2·10^{-4}·1000) = 0,14/0,2 = 0,7$.',
      en: 'With $c = 0.14$ N·s/m we get $D = 0.14/(2·10^{-4}·1000) = 0.14/0.2 = 0.7$.',
    }),

    h({ de: 'Fall 2: Das Gehäuse vibriert', en: 'Case 2: the housing vibrates' }),
    p({
      de: 'Jetzt schwingt $a$ hin und her, mit dem Tempo $ω$ (in rad/s) und der größten Beschleunigung $a_0$. Wir vergleichen das Tempo mit dem eigenen Takt der Masse:',
      en: 'Now $a$ swings back and forth, with the pace $ω$ (in rad/s) and the largest acceleration $a_0$. We compare the pace with the mass’s own beat:',
    }),
    formula('$η = [[ω|ω_0]]$', {
      de: [['η', '„eta“, ohne Einheit. 0,5 heißt: halb so schnell wie der eigene Takt.'], ['ω', 'Kreisfrequenz der Vibration in rad/s.'], ['ω_0', 'Eigenkreisfrequenz des Sensors in rad/s.']],
      en: [['η', '“eta”, no unit. 0.5 means: half as fast as its own beat.'], ['ω', 'angular frequency of the vibration in rad/s.'], ['ω_0', 'natural angular frequency of the sensor in rad/s.']],
    }),
    p({
      de: 'Zahlen: Vibriert das Gehäuse mit 500 rad/s, dann ist $η = 500/1000 = 0,5$.',
      en: 'Numbers: if the housing vibrates with 500 rad/s, then $η = 500/1000 = 0.5$.',
    }),
    p({
      de: 'Die Masse schwingt im selben Tempo mit. Ihre größte Auslenkung heißt $Z$. Sie kommt um den Winkel $φ$ zu spät. So findet man $Z$:',
      en: 'The mass swings along at the same pace. Its largest deflection is called $Z$. It is late by the angle $φ$. This is how to find $Z$:',
    }),
    steps({
      de: [
        'Feder: größte Kraft $k·Z$. Trägheit: größte Kraft $m·ω^2·Z$, genau entgegengesetzt. Zusammen: $(k − m·ω^2)·Z$.',
        'Dämpfer: größte Kraft $c·ω·Z$. Er ist eine Viertelschwingung versetzt, also im rechten Winkel dazu.',
        'Rechter Winkel heißt Pythagoras: $m·a_0 = Z·√((k − m·ω^2)^2 + (c·ω)^2)$.',
        'In der Wurzel $k$ herausziehen: $m·a_0 = Z·k·√((1 − m·ω^2/k)^2 + (c·ω/k)^2)$.',
        'Wegen $k = m·ω_0^2$ ist $m·ω^2/k = η^2$.',
        'Wegen $c = 2·D·m·ω_0$ ist $c·ω/k = 2·D·η$.',
        'Einsetzen: $m·a_0 = Z·k·√((1 − η^2)^2 + (2·D·η)^2)$.',
        'Durch $k$ und durch die Wurzel teilen. Vorn steht dann $m·a_0/k$, die Auslenkung aus Fall 1.',
      ],
      en: [
        'Spring: largest force $k·Z$. Inertia: largest force $m·ω^2·Z$, exactly opposite. Together: $(k − m·ω^2)·Z$.',
        'Damper: largest force $c·ω·Z$. It is shifted by a quarter of a swing, so it is at a right angle.',
        'A right angle means Pythagoras: $m·a_0 = Z·√((k − m·ω^2)^2 + (c·ω)^2)$.',
        'Pull $k$ out of the root: $m·a_0 = Z·k·√((1 − m·ω^2/k)^2 + (c·ω/k)^2)$.',
        'Because of $k = m·ω_0^2$ we have $m·ω^2/k = η^2$.',
        'Because of $c = 2·D·m·ω_0$ we have $c·ω/k = 2·D·η$.',
        'Insert: $m·a_0 = Z·k·√((1 − η^2)^2 + (2·D·η)^2)$.',
        'Divide by $k$ and by the root. In front we then have $m·a_0/k$, the deflection from case 1.',
      ],
    }),
    formula('$Z = [[m·a_0|k]]·[[1|√((1 − η^2)^2 + (2·D·η)^2)]]$', {
      de: [['Z', 'größte Auslenkung bei Vibration, in m.'], ['a_0', 'größte Beschleunigung der Vibration, in m/s².'], ['m·a_0/k', 'Auslenkung, die richtig wäre, in m.'], ['1/√( … )', 'das <b>Amplitudenverhältnis</b>, ohne Einheit. 1 ist perfekt.']],
      en: [['Z', 'largest deflection during vibration, in m.'], ['a_0', 'largest acceleration of the vibration, in m/s².'], ['m·a_0/k', 'deflection that would be correct, in m.'], ['1/√( … )', 'the <b>amplitude ratio</b> (Amplitudenverhältnis), no unit. 1 is perfect.']],
    }),
    p({
      de: 'Zahlen für $η = 1$ und $D = 0,7$: Die erste Klammer ist null. Es bleibt $1/(2·0,7·1) = 0,714$. Mit $D = 0,1$ sind es $1/0,2 = 5$.',
      en: 'Numbers for $η = 1$ and $D = 0.7$: the first bracket is zero. What remains is $1/(2·0.7·1) = 0.714$. With $D = 0.1$ it is $1/0.2 = 5$.',
    }),
    p({
      de: 'Die Verspätung kommt aus demselben rechtwinkligen Dreieck: Dämpferseite geteilt durch die andere Seite.',
      en: 'The delay comes from the same right-angled triangle: damper side divided by the other side.',
    }),
    formula('$φ = arctan([[2·D·η|1 − η^2]])$', {
      de: [['φ', 'Verspätung (Phase) in Grad: 360° wären eine ganze Schwingung.'], ['arctan', 'macht aus dem Seitenverhältnis einen Winkel, Taste tan⁻¹.'], ['η = 1', 'Hier ist $φ$ genau 90°. Für $η$ über 1 addierst du 180° zum Ergebnis des Taschenrechners.']],
      en: [['φ', 'delay (phase) in degrees: 360° would be one whole swing.'], ['arctan', 'turns the ratio of the sides into an angle, key tan⁻¹.'], ['η = 1', 'here $φ$ is exactly 90°. For $η$ above 1 you add 180° to the result of the calculator.']],
    }),
    example({
      title: { de: 'Der Sensor bei halbem Tempo', en: 'The sensor at half pace' },
      given: {
        de: ['$η = 0,5$', '$D = 0,7$', '$a_0 = 10$ m/s²', '$m·a_0/k = 10$ µm'],
        en: ['$η = 0.5$', '$D = 0.7$', '$a_0 = 10$ m/s²', '$m·a_0/k = 10$ µm'],
      },
      steps: {
        de: [
          'Erste Klammer: $1 − 0,5^2 = 0,75$. Quadrat: 0,5625.',
          'Zweite Klammer: $2·0,7·0,5 = 0,7$. Quadrat: 0,49.',
          'Addieren: $0,5625 + 0,49 = 1,0525$.',
          'Wurzel: $√1,0525 = 1,026$.',
          'Amplitudenverhältnis: $1/1,026 = 0,975$.',
          'Auslenkung: $Z = 10·0,975 = 9,75$ µm.',
          'Phase: $φ = arctan(0,7/0,75) = 43°$.',
        ],
        en: [
          'First bracket: $1 − 0.5^2 = 0.75$. Square: 0.5625.',
          'Second bracket: $2·0.7·0.5 = 0.7$. Square: 0.49.',
          'Add: $0.5625 + 0.49 = 1.0525$.',
          'Root: $√1.0525 = 1.026$.',
          'Amplitude ratio: $1/1.026 = 0.975$.',
          'Deflection: $Z = 10·0.975 = 9.75$ µm.',
          'Phase: $φ = arctan(0.7/0.75) = 43°$.',
        ],
      },
      result: { de: 'Der Sensor zeigt nur 2,5 % zu wenig. Das ist für vieles gut genug.', en: 'The sensor shows only 2.5 % too little. That is good enough for many things.' },
    }),

    h({ de: 'Wo darf man den Sensor benutzen?', en: 'Where may you use the sensor?' }),
    table({
      head: { de: ['$η$', 'Verhältnis bei $D = 0,1$', 'Verhältnis bei $D = 0,7$', 'Was passiert'], en: ['$η$', 'Ratio at $D = 0.1$', 'Ratio at $D = 0.7$', 'What happens'] },
      rows: [
        [{ de: '0,2', en: '0.2' }, { de: '1,04', en: '1.04' }, { de: '1,00', en: '1.00' }, { de: 'Masse folgt: gut', en: 'mass follows: good' }],
        [{ de: '0,5', en: '0.5' }, { de: '1,32', en: '1.32' }, { de: '0,975', en: '0.975' }, { de: 'nur mit Dämpfung brauchbar', en: 'only usable with damping' }],
        ['1', '5', { de: '0,714', en: '0.714' }, { de: 'eigener Takt getroffen', en: 'hits its own beat' }],
        ['2', { de: '0,33', en: '0.33' }, { de: '0,24', en: '0.24' }, { de: 'Masse kommt nicht mit', en: 'mass cannot keep up' }],
      ],
    }),
    p({
      de: 'Trifft die Vibration bei kleiner Dämpfung den eigenen Takt, schaukelt sich die Masse auf. Das heißt <b>Resonanz</b>. Der Sensor zeigt Unsinn und kann sogar brechen.',
      en: 'If the vibration hits the mass’s own beat at low damping, the swing builds up. This is called <b>resonance</b> (Resonanz). The sensor shows nonsense and can even break.',
    }),
    p({
      de: 'Regel: Benutze den Sensor nur deutlich <b>unterhalb</b> von $ω_0$. Mit $D ≈ 0,7$ bleibt die Kurve am längsten flach, ohne einen Buckel. Der Fehler bleibt dann bis $η ≈ 0,59$ unter 5 %.',
      en: 'Rule: only use the sensor well <b>below</b> $ω_0$. With $D ≈ 0.7$ the curve stays flat the longest without a hump. The error then stays below 5 % up to $η ≈ 0.59$.',
    }),
    p({
      de: 'Warum baut man nicht einfach ein riesiges $ω_0$? Wegen $k = m·ω_0^2$ ist $z = [[a|ω_0^2]]$. Ein 10-mal größeres $ω_0$ macht das Signal 100-mal kleiner: 0,1 µm statt 10 µm.',
      en: 'Why not simply build a huge $ω_0$? Because of $k = m·ω_0^2$ we have $z = [[a|ω_0^2]]$. A 10 times larger $ω_0$ makes the signal 100 times smaller: 0.1 µm instead of 10 µm.',
    }),

    h({ de: 'Wie liest man die Auslenkung ab?', en: 'How do you read the deflection?' }),
    p({
      de: 'Wenige Mikrometer sieht niemand. Drei Wege machen daraus ein elektrisches Signal.',
      en: 'Nobody can see a few micrometres. Three ways turn them into an electrical signal.',
    }),
    table({
      head: { de: ['Weg', 'Idee', 'Misst konstantes $a$?', 'Blatt'], en: ['Way', 'Idea', 'Measures constant $a$?', 'Sheet'] },
      rows: [
        [{ de: 'resistiv', en: 'resistive' }, { de: 'Dehnungsmessstreifen auf der Feder, in einer Brücke', en: 'strain gauges on the spring, in a bridge' }, { de: 'ja', en: 'yes' }, 'S02'],
        [{ de: 'kapazitiv', en: 'capacitive' }, { de: 'Masse ist eine Kondensatorplatte', en: 'the mass is a capacitor plate' }, { de: 'ja', en: 'yes' }, { de: 'gleich hier', en: 'right here' }],
        [{ de: 'piezoelektrisch', en: 'piezoelectric' }, { de: 'Masse drückt auf einen Kristall, er gibt Ladung ab', en: 'mass presses on a crystal, which releases charge' }, { de: 'nein, die Ladung fließt langsam ab', en: 'no, the charge slowly leaks away' }, 'A13'],
      ],
    }),
    p({
      de: 'Im Handy steckt alles in einem winzigen Chip. Masse, Federn und Platten sind aus Silizium geätzt. Das nennt man <b>MEMS</b>, ein mikromechanisches System.',
      en: 'In a phone everything sits in one tiny chip. Mass, springs and plates are etched from silicon. This is called <b>MEMS</b>, a micro-mechanical system.',
    }),

    h({ de: 'Kapazitiv: Der Abstand macht das Signal', en: 'Capacitive: the gap makes the signal' }),
    p({
      de: 'Ein <b>Kondensator</b> besteht aus zwei Platten mit Abstand. Je näher die Platten, desto mehr Ladung passt bei gleicher Spannung darauf.',
      en: 'A <b>capacitor</b> (Kondensator) consists of two plates with a gap. The closer the plates, the more charge fits on them at the same voltage.',
    }),
    formula('$C = [[ε_0·ε_r·A|d]]$', {
      de: [['C', 'Kapazität in F (Farad): Ladung pro Volt. 1 pF sind $10^{-12}$ F.'], ['ε_0', 'elektrische Feldkonstante, $8,85·10^{-12}$ F/m. Hier ist $ε$ keine Empfindlichkeit!'], ['ε_r', 'Zahl für das Material im Spalt, ohne Einheit. Luft hat 1.'], ['A', 'Fläche einer Platte in m².'], ['d', 'Abstand der Platten in m.']],
      en: [['C', 'capacitance (Kapazität) in F (farad): charge per volt. 1 pF is $10^{-12}$ F.'], ['ε_0', 'electric constant, $8.85·10^{-12}$ F/m. Here $ε$ is not a sensitivity!'], ['ε_r', 'number for the material in the gap, no unit. Air has 1.'], ['A', 'area of one plate in m².'], ['d', 'gap between the plates in m.']],
    }),
    p({
      de: 'Zahlen: $A = 1$ mm² sind $10^{-6}$ m², $d = 2$ µm sind $2·10^{-6}$ m. Dann ist $C = 8,85·10^{-12}·10^{-6}/(2·10^{-6}) = 4,43·10^{-12}$ F, also 4,43 pF.',
      en: 'Numbers: $A = 1$ mm² is $10^{-6}$ m², $d = 2$ µm is $2·10^{-6}$ m. Then $C = 8.85·10^{-12}·10^{-6}/(2·10^{-6}) = 4.43·10^{-12}$ F, so 4.43 pF.',
    }),
    p({
      de: 'Ein Problem bleibt: $d$ steht unten im Bruch, also ist die Kurve krumm. Der Trick heißt <b>Differentialanordnung</b>. Die bewegliche Platte sitzt zwischen zwei festen Platten.',
      en: 'One problem remains: $d$ is at the bottom of the fraction, so the curve is bent. The trick is a <b>differential arrangement</b> (Differentialanordnung). The moving plate sits between two fixed plates.',
    }),
    formula('$C_1 = [[ε_0·ε_r·A|d_0 − Δd]]$ &emsp;&emsp; $C_2 = [[ε_0·ε_r·A|d_0 + Δd]]$', {
      de: [['C_1, C_2', 'Kapazität zur Platte 1 und zur Platte 2, in F.'], ['d_0', 'Abstand in der Mitte, in m. Hier 2 µm.'], ['Δd', 'Verschiebung zur Platte 1 hin, in m. Ein Spalt schrumpft, der andere wächst.']],
      en: [['C_1, C_2', 'capacitance to plate 1 and to plate 2, in F.'], ['d_0', 'gap in the middle position, in m. Here 2 µm.'], ['Δd', 'shift towards plate 1, in m. One gap shrinks, the other grows.']],
    }),
    p({
      de: 'Zahlen für $Δd = 0,2$ µm: Die Spalte sind 1,8 µm und 2,2 µm. Das gibt $C_1 = 4,92$ pF und $C_2 = 4,02$ pF.',
      en: 'Numbers for $Δd = 0.2$ µm: the gaps are 1.8 µm and 2.2 µm. That gives $C_1 = 4.92$ pF and $C_2 = 4.02$ pF.',
    }),
    anim(capacitiveAnim),
    tryIt({
      de: [
        'Schau zu, wie die Platte schwingt. Oben sind die Kurven krumm. Unten ist die Linie schnurgerade.',
        'Stell $Δd$ auf 0,2 µm bei $U_e = 5$ V. Es kommen 0,25 V heraus.',
        'Schieb $Δd$ bis 1,6 µm. $C_1$ schießt auf 22,1 pF hoch, aber $U_a$ bleibt auf der Geraden: 2 V.',
        'Verdopple $U_e$ von 5 V auf 10 V. Auch $U_a$ verdoppelt sich.',
      ],
      en: [
        'Watch the plate swing. At the top the curves are bent. At the bottom the line is perfectly straight.',
        'Set $Δd$ to 0.2 µm at $U_e = 5$ V. You get 0.25 V.',
        'Push $Δd$ up to 1.6 µm. $C_1$ shoots up to 22.1 pF, but $U_a$ stays on the straight line: 2 V.',
        'Double $U_e$ from 5 V to 10 V. $U_a$ doubles as well.',
      ],
    }),
    p({
      de: 'Warum wird aus zwei krummen Kurven eine Gerade? $C_1$ und $C_2$ liegen in Reihe an der Spannung $U_e$. Sie teilen sich die Spannung auf.',
      en: 'Why do two bent curves give a straight line? $C_1$ and $C_2$ are in series at the voltage $U_e$. They share the voltage.',
    }),
    steps({
      de: [
        'In Reihe tragen beide dieselbe Ladung $Q$ (in Coulomb, C). Die Spannung ist $U = [[Q|C]]$.',
        '$[[1|C]]$ wächst genau mit dem Abstand $d$. Doppelter Abstand heißt also doppelte Spannung.',
        'Spannung am unteren Spalt: sein Anteil am ganzen Abstand, $U_2 = U_e·[[d_2|d_1 + d_2]]$.',
        'Abstände einsetzen: $d_1 = d_0 − Δd$ und $d_2 = d_0 + Δd$.',
        'Unten addieren: $d_1 + d_2 = d_0 − Δd + d_0 + Δd = 2·d_0$. Das $Δd$ fällt weg!',
        'Also ist $U_2 = U_e·[[d_0 + Δd|2·d_0]]$.',
        'Bruch aufteilen: $U_2 = [[U_e|2]] + [[U_e·Δd|2·d_0]]$.',
        'Zwei gleiche Widerstände $R$ liefern genau $[[U_e|2]]$ zum Vergleich.',
        'Abziehen: $U_a = U_2 − [[U_e|2]] = [[U_e·Δd|2·d_0]]$.',
      ],
      en: [
        'In series both carry the same charge $Q$ (in coulomb, C). The voltage is $U = [[Q|C]]$.',
        '$[[1|C]]$ grows exactly with the gap $d$. So twice the gap means twice the voltage.',
        'Voltage at the lower gap: its share of the total gap, $U_2 = U_e·[[d_2|d_1 + d_2]]$.',
        'Insert the gaps: $d_1 = d_0 − Δd$ and $d_2 = d_0 + Δd$.',
        'Add at the bottom: $d_1 + d_2 = d_0 − Δd + d_0 + Δd = 2·d_0$. The $Δd$ cancels!',
        'So $U_2 = U_e·[[d_0 + Δd|2·d_0]]$.',
        'Split the fraction: $U_2 = [[U_e|2]] + [[U_e·Δd|2·d_0]]$.',
        'Two equal resistors $R$ provide exactly $[[U_e|2]]$ for comparison.',
        'Subtract: $U_a = U_2 − [[U_e|2]] = [[U_e·Δd|2·d_0]]$.',
      ],
    }),
    formula('$U_a = U_e·[[Δd|2·d_0]]$', {
      de: [['U_a', 'Ausgangsspannung in V.'], ['U_e', 'Versorgungsspannung in V. Sie ist eine Wechselspannung, denn Gleichstrom fließt nicht durch einen Kondensator.'], ['Δd', 'Verschiebung der Platte in m.'], ['d_0', 'Abstand in der Mitte in m.']],
      en: [['U_a', 'output voltage in V.'], ['U_e', 'supply voltage in V. It is an alternating voltage, because direct current does not flow through a capacitor.'], ['Δd', 'shift of the plate in m.'], ['d_0', 'gap in the middle position in m.']],
    }),
    example({
      title: { de: 'Von der Verschiebung zur Spannung', en: 'From the shift to the voltage' },
      given: {
        de: ['$U_e = 5$ V', '$d_0 = 2$ µm', '$Δd = 0,2$ µm'],
        en: ['$U_e = 5$ V', '$d_0 = 2$ µm', '$Δd = 0.2$ µm'],
      },
      steps: {
        de: [
          'Unten im Bruch: $2·d_0 = 2·2 = 4$ µm.',
          'Bruch: $0,2/4 = 0,05$. Die µm kürzen sich.',
          'Mal $U_e$: $U_a = 5·0,05 = 0,25$ V.',
        ],
        en: [
          'Bottom of the fraction: $2·d_0 = 2·2 = 4$ µm.',
          'Fraction: $0.2/4 = 0.05$. The µm cancel.',
          'Times $U_e$: $U_a = 5·0.05 = 0.25$ V.',
        ],
      },
      result: { de: '0,2 Tausendstel Millimeter geben 0,25 V. Das kann man bequem messen.', en: '0.2 thousandths of a millimetre give 0.25 V. That is easy to measure.' },
    }),

    h({ de: 'Drehrate: Wie schnell dreht sich etwas?', en: 'Angular rate: how fast does something turn?' }),
    p({
      de: 'Die <b>Drehrate</b> $Ω$ („Omega“) sagt, um welchen Winkel sich etwas pro Sekunde dreht. Einheit: rad/s. Der Sensor dafür heißt <b>Gyroskop</b>.',
      en: 'The <b>angular rate</b> (Drehrate) $Ω$ (“omega”) says by which angle something turns per second. Unit: rad/s. The sensor for it is called a <b>gyroscope</b> (Gyroskop).',
    }),
    p({
      de: 'Stell dir eine Drehscheibe auf dem Spielplatz vor. Du gehst geradeaus von der Mitte nach außen. Außen bewegt sich der Boden schneller als innen.',
      en: 'Imagine a turning disc on a playground. You walk straight from the middle to the edge. The floor moves faster at the edge than near the middle.',
    }),
    p({
      de: 'Du bringst dieses Tempo noch nicht mit. Darum fühlst du dich zur Seite gedrückt. Diese Kraft heißt <b>Corioliskraft</b>. Ohne Drehung oder ohne Gehen gibt es sie nicht.',
      en: 'You do not have this speed yet. So you feel pushed to the side. This force is called the <b>Coriolis force</b> (Corioliskraft). Without turning or without walking it does not exist.',
    }),
    formula('$F_c = 2·m·v·Ω$', {
      de: [['F_c', 'Corioliskraft in N. Sie zeigt quer zur Bewegung.'], ['m', 'bewegte Masse in kg.'], ['v', 'Geschwindigkeit der Masse auf der Scheibe in m/s.'], ['Ω', 'Drehrate in rad/s. Die Formel gilt, wenn $v$ in der Drehebene liegt.']],
      en: [['F_c', 'Coriolis force in N. It points across the motion.'], ['m', 'moving mass in kg.'], ['v', 'speed of the mass on the disc in m/s.'], ['Ω', 'angular rate in rad/s. The formula holds if $v$ lies in the plane of rotation.']],
    }),
    p({
      de: 'Zahlen: 1 µg sind $10^{-9}$ kg. Mit $v = 0,1$ m/s und $Ω = 1$ rad/s ist $F_c = 2·10^{-9}·0,1·1 = 2·10^{-10}$ N. Das ist unvorstellbar wenig.',
      en: 'Numbers: 1 µg is $10^{-9}$ kg. With $v = 0.1$ m/s and $Ω = 1$ rad/s we get $F_c = 2·10^{-9}·0.1·1 = 2·10^{-10}$ N. That is unimaginably small.',
    }),
    p({
      de: 'Im Sensor kann die Masse nicht immer weiter geradeaus laufen. Darum lässt man sie schnell hin und her schwingen:',
      en: 'Inside the sensor the mass cannot keep moving straight on. So it is made to vibrate quickly back and forth:',
    }),
    steps({
      de: [
        'Ein Antrieb lässt die Masse entlang der Antriebsachse schwingen. So ist immer eine Geschwindigkeit $v$ da.',
        'Dreht sich der Sensor, drückt $F_c$ die Masse quer dazu.',
        'Beim Rückweg wechselt $v$ das Vorzeichen, also auch $F_c$. Die Masse pendelt im selben Takt zur Seite.',
        'Kondensatorplatten messen dieses seitliche Pendeln, wie oben gezeigt.',
        'Doppelte Drehrate gibt doppeltes Signal.',
      ],
      en: [
        'A drive makes the mass vibrate along the drive axis. So there is always a speed $v$.',
        'If the sensor turns, $F_c$ pushes the mass across this direction.',
        'On the way back $v$ changes its sign, and so does $F_c$. The mass swings sideways at the same beat.',
        'Capacitor plates measure this sideways swing, as shown above.',
        'Twice the angular rate gives twice the signal.',
      ],
    }),
    anim(gyroAnim),
    tryIt({
      de: [
        'Drück <b>Drehung stoppen</b>. Die Masse schwingt nur auf einer Linie. Der violette Pfeil fehlt.',
        'Stell $Ω$ auf 1 rad/s, dann auf 2 rad/s. Die Ellipse wird doppelt so breit, die Kraft doppelt so groß.',
        'Achte auf die Mitte der Bahn. Dort ist $v$ am größten, also auch die Kraft.',
        'Stell $Ω$ auf −2 rad/s. Die Kraft zeigt jetzt zur anderen Seite.',
      ],
      en: [
        'Press <b>Stop rotation</b>. The mass only vibrates on a line. The violet arrow is gone.',
        'Set $Ω$ to 1 rad/s, then to 2 rad/s. The ellipse becomes twice as wide, the force twice as large.',
        'Watch the middle of the path. There $v$ is largest, and so is the force.',
        'Set $Ω$ to −2 rad/s. The force now points to the other side.',
      ],
    }),

    note({
      de: [
        'Beschleunigung: Die Masse bleibt zurück. Bei konstantem $a$ gilt $z = [[m·a|k]]$.',
        'Nur weit unter $ω_0 = √(k/m)$ messen. $D ≈ 0,7$ verhindert die Resonanzspitze.',
        'Differentialkondensator: $U_a = U_e·[[Δd|2·d_0]]$, eine exakte Gerade. Gyroskop: $F_c = 2·m·v·Ω$, quer zur Schwingung.',
      ],
      en: [
        'Acceleration: the mass stays behind. For constant $a$ we have $z = [[m·a|k]]$.',
        'Only measure far below $ω_0 = √(k/m)$. $D ≈ 0.7$ prevents the resonance peak.',
        'Differential capacitor: $U_a = U_e·[[Δd|2·d_0]]$, an exact straight line. Gyroscope: $F_c = 2·m·v·Ω$, across the vibration.',
      ],
    }),

    quiz([
      {
        q: { de: 'Masse $m = 0,2$ g, Feder $k = 50$ N/m, konstante Beschleunigung 5 m/s². Wie groß ist $z$?', en: 'Mass $m = 0.2$ g, spring $k = 50$ N/m, constant acceleration 5 m/s². How large is $z$?' },
        answer: 20, unit: 'µm', decimals: 0,
        why: { de: '$m·a = 2·10^{-4}·5 = 0,001$ N. Geteilt durch 50 N/m sind das $2·10^{-5}$ m, also 20 µm.', en: '$m·a = 2·10^{-4}·5 = 0.001$ N. Divided by 50 N/m that is $2·10^{-5}$ m, so 20 µm.' },
      },
      {
        q: { de: 'Ein Sensor hat $m = 0,25$ g und $k = 1000$ N/m. Wie groß ist $ω_0$?', en: 'A sensor has $m = 0.25$ g and $k = 1000$ N/m. How large is $ω_0$?' },
        answer: 2000, unit: 'rad/s', decimals: 0,
        why: { de: '$k/m = 1000/(2,5·10^{-4}) = 4·10^6$. Die Wurzel daraus ist 2000.', en: '$k/m = 1000/(2.5·10^{-4}) = 4·10^6$. The square root is 2000.' },
      },
      {
        q: { de: 'Ein schwach gedämpfter Sensor ($D = 0,1$) vibriert genau mit $ω_0$. Was zeigt er an?', en: 'A weakly damped sensor ($D = 0.1$) vibrates exactly at $ω_0$. What does it show?' },
        options: { de: ['den richtigen Wert', 'fast nichts', 'das Fünffache des richtigen Werts'], en: ['the correct value', 'almost nothing', 'five times the correct value'] },
        correct: 2,
        why: { de: 'Bei $η = 1$ ist das Verhältnis $1/(2·D) = 1/0,2 = 5$. Das ist Resonanz.', en: 'At $η = 1$ the ratio is $1/(2·D) = 1/0.2 = 5$. That is resonance.' },
      },
      {
        q: { de: 'Differentialkondensator mit $U_e = 4$ V, $d_0 = 2$ µm und $Δd = 0,5$ µm. Wie groß ist $U_a$?', en: 'Differential capacitor with $U_e = 4$ V, $d_0 = 2$ µm and $Δd = 0.5$ µm. How large is $U_a$?' },
        answer: 0.5, unit: 'V', decimals: 2,
        why: { de: '$Δd/(2·d_0) = 0,5/4 = 0,125$. Mal 4 V sind das 0,5 V.', en: '$Δd/(2·d_0) = 0.5/4 = 0.125$. Times 4 V that is 0.5 V.' },
      },
    ]),
  ],
};
