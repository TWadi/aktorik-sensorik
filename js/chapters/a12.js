// A12 — The stepper motor: one pulse, one step, no sensor. Plus a short word on the linear motor.
//
// Angles in the drawing: clockwise from the top. Rotor north teeth sit at θ + k·72°, south teeth
// between them. Phase A holds θ = 0, phase B holds θ = 18° (STEPPER_DEMO: 5 pole pairs).

import { h, p, anim, formula, tryIt, note, example, quiz, table } from '../core/dsl.js';
import { Trace } from '../core/draw.js';
import {
  STEPPER_DEMO, fullStepAngle, speedFromStepRate, phaseCurrents, holdingFactor,
  equilibriumAngle, stepDifference, stepStepper,
} from '../physics/stepper.js';

const RAD = Math.PI / 180;
const FULL = fullStepAngle(STEPPER_DEMO.pr); // 18° in this demo motor
const stepOf = (mode) => (mode === 'half' ? FULL / 2 : FULL);

/** Point at radius r and angle th (rad, clockwise from the top) around (cx, cy). */
const polar = (cx, cy, r, th) => [cx + r * Math.sin(th), cy - r * Math.cos(th)];

/** Point given by its distance r along the direction th and an offset s to its right. */
const along = (cx, cy, r, s, th) => [
  cx + r * Math.sin(th) + s * Math.cos(th),
  cy - r * Math.cos(th) + s * Math.sin(th),
];

// Regions (760 x 440):
//   left 24..344: step angle text y 28 · stator centre 184/200, ring outer radius 138 -> y 62..338,
//     x 46..322 · phase letters at radius 151 -> y 49 and 351, x 33 and 335 · lines y 384 and 408
//   right 392..740: plot x 440..736, y 60..300 (y title y 52, axis title y 331) · legend y 358
//     counters: labels y 390, values y 416, columns x 440, 550, 660
const MO = { cx: 184, cy: 200, ring: 131, rotor: 76, face: 82 };
const PL = { x: 440, y: 60, w: 296, h: 240, span: 3 };
const SIM = { h: 1e-3, restW: 0.1, restTime: 0.2 };
const GLOW_ABOVE = 3; // steps/s: faster switching is shown as a steady glow, not as flicker
const BLUR_ABOVE = 12; // full steps/s: faster teeth are drawn as a ring

const POLES = [
  { name: 'A', phase: 0, sign: 1, at: 0 },
  { name: 'B', phase: 1, sign: 1, at: Math.PI / 2 },
  { name: 'A′', phase: 0, sign: -1, at: Math.PI },
  { name: 'B′', phase: 1, sign: -1, at: 1.5 * Math.PI },
];

/** Vertical window of the angle plot. Keeps the old one while the data fits, so the axis stays calm. */
function pickView(view, lo, hi, dir) {
  const fits = view && lo >= view.y0 && hi <= view.y0 + view.span;
  if (fits && (view.span <= 4 * FULL || hi - lo > 0.22 * view.span)) return view;
  for (let span = 4 * FULL; ; span *= 2) {
    const tick = span / 4, gap = tick / 2;
    const y0 = dir > 0 ? Math.floor((lo - gap) / tick) * tick : Math.ceil((hi + gap) / tick) * tick - span;
    if (y0 <= lo - gap && y0 + span >= hi + gap) return { y0, span };
  }
}

/** One stator pole with its two coil sides. face: 'N' | 'S' | null (no current), glow: steady light. */
function statorPole(D, C, pole, face, glow) {
  const { cx, cy } = MO;
  const box = (r0, r1, s0, s1) => [[r0, s0], [r0, s1], [r1, s1], [r1, s0]].map(([r, s]) => along(cx, cy, r, s, pole.at));
  const col = face === 'N' ? C.N : face === 'S' ? C.S : C.fe;
  D.poly(box(MO.face, 126, -22, 22), C.ink, 1.5, { close: true, fill: col });
  if (glow) D.poly(box(MO.face, 126, -22, 22), null, 0, { close: true, fill: C.hi });
  const coil = face || glow ? C.i : C.cu;
  [[-32, -23], [23, 32]].forEach(([a, b]) => D.poly(box(92, 118, a, b), C.ink, 1, { close: true, fill: coil }));
  if (face) D.text(face, ...along(cx, cy, 102, 0, pole.at), { size: 16, bold: true, align: 'center', base: 'middle', col: C.white });
  D.text(pole.name, ...along(cx, cy, 151, 0, pole.at), { size: 15, bold: true, align: 'center', base: 'middle' });
}

/** Toothed magnet rotor. Tooth 0 carries the green mark. blur: the teeth pass too fast to draw. */
function rotor(D, C, theta, blur) {
  const { cx, cy, rotor: R } = MO, n = 2 * STEPPER_DEMO.pr;
  if (blur) D.circle(cx, cy, 65, { stroke: C.faint, lw: 22 });
  D.circle(cx, cy, 54, { fill: C.fe, stroke: C.ink, lw: 1.5 });
  if (!blur) {
    for (let k = 0; k < n; k++) {
      const a = theta + (k * 2 * Math.PI) / n;
      const pts = [[52, -13], [R, -8.5], [R, 8.5], [52, 13]].map(([r, d]) => polar(cx, cy, r, a + d * RAD));
      D.poly(pts, C.ink, 1.2, { close: true, fill: k % 2 ? C.S : C.N });
    }
  }
  D.line(...polar(cx, cy, 14, theta), ...polar(cx, cy, 50, theta), C.w, 4);
  D.circle(...polar(cx, cy, 65, theta), 5, { fill: C.w, stroke: C.white, lw: 1.5 });
  D.circle(cx, cy, 13, { fill: C.panel, stroke: C.ink, lw: 2 });
}

const stepper = {
  id: 'a12-stepper',
  title: { de: 'Ein Takt, ein Schritt', en: 'One pulse, one step' },
  hint: {
    de: 'Zeitlupe, grobes Modell: 18° pro Vollschritt statt der üblichen 1,8°. Grüner Punkt: immer derselbe Zahn. Oberhalb von 3 Schritten/s leuchten die Pole gleichmäßig.',
    en: 'Slow motion, coarse model: 18° per full step instead of the usual 1.8°. Green dot: always the same tooth. Above 3 steps/s the poles glow steadily.',
  },
  height: 440,
  build(st) {
    const { D, C, t } = st;
    const cmd = new Trace(1600), real = new Trace(1600);
    let s = null, view = null;

    const restart = () => {
      cmd.clear(); real.clear();
      cmd.push(0, 0); real.push(0, 0);
      view = null;
      s = { theta: equilibriumAngle(mode.value, 0, STEPPER_DEMO.pr) * RAD, w: 0, index: 0, phase: 0, time: 0, rest: 1 };
    };
    const single = (d) => { run.set(false); s = { ...s, index: s.index + d, phase: 0 }; st.play(); };

    const fS = st.slider({ label: { de: 'Schrittrate $f$', en: 'Step rate $f$' }, min: 0.5, max: 40, step: 0.5, value: 2, unit: t({ de: 'Schritte/s', en: 'steps/s' }) });
    const mS = st.slider({ label: { de: 'Lastmoment $M_L$', en: 'Load torque $M_L$' }, min: 0, max: 0.5, step: 0.01, value: 0, unit: 'N·m' });
    const mode = st.select({
      label: { de: 'Betriebsart', en: 'Mode' }, value: 'full', on: () => restart(),
      options: [
        { v: 'wave', label: { de: 'Vollschritt, 1 Phase', en: 'Full step, 1 phase' } },
        { v: 'full', label: { de: 'Vollschritt, 2 Phasen', en: 'Full step, 2 phases' } },
        { v: 'half', label: { de: 'Halbschritt', en: 'Half step' } },
      ],
    });
    const dir = st.select({ label: { de: 'Richtung', en: 'Direction' }, value: 1, options: [{ v: 1, label: { de: 'rechts', en: 'right' } }, { v: -1, label: { de: 'links', en: 'left' } }] });
    const run = st.toggle({ label: { de: 'Takt läuft', en: 'Pulses on' }, value: true });
    st.button({ de: 'Schritt +', en: 'Step +' }, () => single(1), 'primary');
    st.button({ de: 'Schritt −', en: 'Step −' }, () => single(-1));
    st.button({ de: 'Neu zählen', en: 'Restart count' }, restart);
    restart();

    const command = (m, index) => equilibriumAngle(m, index, STEPPER_DEMO.pr);

    const simulate = (dt) => {
      const m = mode.value, d = Number(dir.value), f = run.value ? fS.value : 0;
      const n = Math.max(1, Math.ceil(dt / SIM.h)), step = dt / n;
      for (let k = 0; k < n; k++) {
        const phase = s.phase + f * step, pulse = phase >= 1;
        const index = s.index + (pulse ? d : 0);
        const next = stepStepper(s, { target: command(m, index) * RAD, factor: holdingFactor(...phaseCurrents(m, index)), Ml: mS.value }, STEPPER_DEMO, step);
        const rest = Math.abs(next.w) < SIM.restW ? s.rest + step : 0;
        s = { ...next, index, phase: pulse ? phase - 1 : phase, time: s.time + step, rest };
      }
    };

    const record = () => {
      const zero = command(mode.value, 0), c = command(mode.value, s.index) - zero;
      if (cmd.last[1] !== c) cmd.push(s.time, cmd.last[1]);
      cmd.push(s.time, c);
      real.push(s.time, s.theta / RAD - zero);
    };

    const drawMotor = (glow, blur, diff) => {
      const i = phaseCurrents(mode.value, s.index);
      D.circle(MO.cx, MO.cy, MO.ring, { stroke: C.fe, lw: 14 });
      POLES.forEach((pole) => {
        const v = i[pole.phase] * pole.sign;
        // a positive phase A pulls a rotor north tooth, so its pole face is a south pole
        statorPole(D, C, pole, glow || v === 0 ? null : v > 0 ? 'S' : 'N', glow);
      });
      rotor(D, C, s.theta, blur);
      D.text(`${t({ de: 'Schrittwinkel', en: 'step angle' })} α = ${st.fix(stepOf(mode.value), 0)}°`, 24, 28, { size: 14, bold: true, col: C.w });
      const sign = (v) => (v > 0 ? '+' : v < 0 ? '−' : '0');
      const coils = glow ? t({ de: 'Spulen schalten zu schnell zum Mitlesen', en: 'coils switch too fast to follow' })
        : `${t({ de: 'Strom', en: 'current' })}  A: ${sign(i[0])}   B: ${sign(i[1])}`;
      D.text(coils, MO.cx, 384, { size: 13, align: 'center', col: C.dim });
      D.text(diff ? t({ de: 'Der Rotor steht nicht am Sollwinkel!', en: 'The rotor is not where it should be!' }) : t({ de: 'Der Rotor folgt.', en: 'The rotor follows.' }), MO.cx, 408, { size: 14, align: 'center', bold: true, col: diff ? C.bad : C.ink });
    };

    const drawPlot = () => {
      const t0 = s.time - PL.span;
      const seen = [...cmd.pts, ...real.pts].filter((q) => q[0] >= t0).map((q) => q[1]);
      const lo = seen.reduce((a, b) => Math.min(a, b), cmd.last[1]), hi = seen.reduce((a, b) => Math.max(a, b), cmd.last[1]);
      view = pickView(view, lo, hi, Number(dir.value));
      const { y0, span } = view;
      const m = D.map({ x: PL.x, y: PL.y, w: PL.w, h: PL.h, x0: t0, x1: s.time, y0, y1: y0 + span });
      D.axes(m, {
        xt: [0, 1, 2, 3].map((k) => t0 + k), xf: (v) => st.fix(Math.round(v - s.time), 0),
        yt: [0, 1, 2, 3, 4].map((k) => y0 + (k * span) / 4), yf: (v) => st.fix(v, 0),
        yl: t({ de: 'Winkel ab Start in °', en: 'angle from start in °' }), xl: t({ de: 'Zeit in s (0 = jetzt)', en: 'time in s (0 = now)' }),
      });
      D.series(m, cmd.pts, C.ink, 1.8, [6, 4]);
      D.series(m, real.pts, C.w, 2.8);
      D.legend([[t({ de: 'Rotor', en: 'rotor' }), C.w], [t({ de: 'befohlen (gestrichelt)', en: 'commanded (dashed)' }), C.ink]], PL.x, 358);
    };

    const drawCounters = (diff) => {
      const cells = [
        [{ de: 'befohlen', en: 'commanded' }, s.index, C.ink],
        [{ de: 'ausgeführt', en: 'actual' }, s.index - diff, C.w],
        [{ de: 'Differenz', en: 'difference' }, diff, diff ? C.bad : C.ink],
      ];
      cells.forEach(([name, v, col], k) => {
        D.text(t(name), 440 + 110 * k, 390, { size: 12.5, col: C.dim });
        D.text(st.fix(v, 0), 440 + 110 * k, 416, { size: 20, bold: true, col });
      });
    };

    st.loop((dt) => {
      if (dt > 0) { simulate(dt); record(); }
      const m = mode.value, step = stepOf(m), f = fS.value;
      const diff = stepDifference(command(m, s.index), s.theta / RAD, STEPPER_DEMO.pr, step, s.rest > SIM.restTime);
      const n = run.value ? speedFromStepRate(f, step) : 0;
      D.clear();
      drawMotor(run.value && f > GLOW_ABOVE, run.value && (f * step) / FULL > BLUR_ABOVE, diff);
      drawPlot();
      drawCounters(diff);
      const hold = STEPPER_DEMO.MH * holdingFactor(...phaseCurrents(m, m === 'wave' ? 0 : 1));
      st.readout(`<span class="w">${t({ de: 'befohlene Drehzahl', en: 'commanded speed' })} n = <b>${st.fix(n, 2)}</b> ${t({ de: 'U/s', en: 'turns/s' })} = <b>${st.fix(n * 60, 1)} min⁻¹</b></span> &nbsp;·&nbsp; <span class="M">${t({ de: 'Haltemoment bis', en: 'holding torque up to' })} ${st.fix(hold, 2)} N·m</span> &nbsp;·&nbsp; <span class="M">$M_L$ = ${st.fix(mS.value, 2)} N·m</span>`);
    });
  },
};

const signOf = (v) => (v > 0 ? '+' : v < 0 ? '−' : '0');
const cell = (mode, k) => phaseCurrents(mode, k).map(signOf).join(' / ');
const switching = Array.from({ length: 8 }, (_, k) => [String(k + 1), cell('wave', k), cell('full', k), cell('half', k)]);

export default {
  id: 'a12',
  blocks: [
    h({ de: 'Zählen statt messen', en: 'Counting instead of measuring' }),
    p({
      de: 'Ein <b>Schrittmotor</b> dreht sich nicht gleitend, sondern in festen Schritten. Jeder elektrische <b>Takt</b> (Impuls) dreht den Rotor um denselben kleinen Winkel.',
      en: 'A <b>stepper motor</b> (Schrittmotor) does not glide, it moves in fixed steps. Each electrical <b>pulse</b> (Takt) turns the rotor by the same small angle.',
    }),
    p({
      de: 'Wer die Takte zählt, kennt die Position. Ein Sensor ist nicht nötig: Das ist eine <b>Steuerung</b>, keine Regelung. Im Stillstand hält der Motor seine Position fest.',
      en: 'If you count the pulses, you know the position. No sensor is needed: this is <b>open loop</b> (Steuerung), without feedback. At standstill the motor holds its position.',
    }),
    anim(stepper),
    tryIt({
      de: [
        'Drück <b>Schritt +</b>. Der Rotor springt um 18° weiter und zittert kurz nach.',
        'Wähle <b>Halbschritt</b>. Jeder Takt bringt jetzt nur noch 9°.',
        'Schalte den Takt aus, stelle zwei Phasen und 30 Schritte/s ein. Schalte ein: Der Rotor kommt nicht mit.',
        'Stelle 10 Schritte/s ein und drück <b>Neu zählen</b>. Schiebe dann langsam auf 30. Jetzt folgt er.',
        'Stelle 2 Schritte/s und 0,45 N·m Last ein. Der Rotor bleibt stehen, die Zählung läuft weiter.',
      ],
      en: [
        'Press <b>Step +</b>. The rotor jumps by 18° and trembles for a moment.',
        'Choose <b>Half step</b>. Each pulse now gives only 9°.',
        'Switch the pulses off, set two phases and 30 steps/s. Switch on: the rotor cannot keep up.',
        'Set 10 steps/s and press <b>Restart count</b>. Then slide slowly to 30. Now it follows.',
        'Set 2 steps/s and a load of 0.45 N·m. The rotor stands still, the count goes on.',
      ],
    }),

    h({ de: 'Schrittwinkel und Drehzahl', en: 'Step angle and speed' }),
    p({
      de: 'Der <b>Schrittwinkel</b> α (Alpha) sagt, wie weit ein Schritt dreht. Er wird in Grad angegeben. Eine volle Drehung hat 360°.',
      en: 'The <b>step angle</b> α (alpha, Schrittwinkel) tells how far one step turns. It is given in degrees. One full turn has 360°.',
    }),
    formula('$α = [[360°|z]]$', {
      de: [['α', 'Schrittwinkel in Grad'], ['z', 'Schritte pro Umdrehung, eine reine Zahl']],
      en: [['α', 'step angle in degrees'], ['z', 'steps per turn, a plain number']],
    }),
    p({
      de: 'Zahlenbeispiel: 360° / 200 Schritte = 1,8°. Das ist der häufigste Wert bei echten Motoren.',
      en: 'Number example: 360° / 200 steps = 1.8°. This is the most common value in real motors.',
    }),
    p({
      de: 'Die <b>Schrittrate</b> f zählt die Schritte pro Sekunde. Mehr Schritte pro Sekunde bedeuten eine höhere Drehzahl n.',
      en: 'The <b>step rate</b> f (Schrittrate) counts the steps per second. More steps per second mean a higher speed n.',
    }),
    formula('$n = [[f·α|360°]]$ &nbsp;&nbsp; $f = [[n·360°|α]]$', {
      de: [['n', 'Drehzahl in Umdrehungen pro Sekunde'], ['f', 'Schrittrate in Schritten pro Sekunde']],
      en: [['n', 'speed in turns per second'], ['f', 'step rate in steps per second']],
    }),
    p({
      de: 'Zahlenbeispiel: 1000 Schritte/s · 1,8° / 360° = 5 Umdrehungen/s. Mal 60 sind das 300 min⁻¹ (Umdrehungen pro Minute).',
      en: 'Number example: 1000 steps/s · 1.8° / 360° = 5 turns/s. Times 60 this is 300 min⁻¹ (turns per minute).',
    }),
    example({
      title: { de: 'Viertel Drehung und Wunschdrehzahl', en: 'Quarter turn and wanted speed' },
      given: {
        de: ['$α = 1,8°$', 'Aufgabe 1: 90° in 0,25 s drehen', 'Aufgabe 2: mit 600 min⁻¹ drehen'],
        en: ['$α = 1.8°$', 'Task 1: turn 90° in 0.25 s', 'Task 2: turn at 600 min⁻¹'],
      },
      steps: {
        de: [
          'Schritte für 90°: 90° / 1,8° = 50.',
          'Schrittrate: 50 Schritte / 0,25 s = 200 Schritte/s.',
          'Drehzahl dabei: $n = 200·1,8°/360° = 1$ Umdrehung/s.',
          'Aufgabe 2: 600 min⁻¹ / 60 = 10 Umdrehungen/s.',
          'Rückwärts gerechnet: $f = 10·360°/1,8° = 2000$ Schritte/s.',
        ],
        en: [
          'Steps for 90°: 90° / 1.8° = 50.',
          'Step rate: 50 steps / 0.25 s = 200 steps/s.',
          'Speed meanwhile: $n = 200·1.8°/360° = 1$ turn/s.',
          'Task 2: 600 min⁻¹ / 60 = 10 turns/s.',
          'Calculated backwards: $f = 10·360°/1.8° = 2000$ steps/s.',
        ],
      },
      result: { de: '50 Schritte mit 200 Schritten/s; 2000 Schritte/s für 600 min⁻¹', en: '50 steps at 200 steps/s; 2000 steps/s for 600 min⁻¹' },
    }),

    h({ de: 'Wie ein Schritt entsteht', en: 'How a step happens' }),
    p({
      de: 'Außen sitzen zwei Wicklungen, die <b>Phasen</b> A und B. A′ und B′ sind die Pole gegenüber, mit umgekehrter Polarität. Strom macht aus den Polen Elektromagnete.',
      en: 'Two windings sit on the outside, the <b>phases</b> A and B. A′ and B′ are the opposite poles, with reversed polarity. Current turns the poles into electromagnets.',
    }),
    p({
      de: 'Ein Takt schaltet die Ströme um. Das Statorfeld springt weiter, und der nächste passende Zahn des Rotors folgt. Umgekehrte Reihenfolge heißt umgekehrte Drehrichtung.',
      en: 'A pulse switches the currents. The stator field jumps on, and the nearest matching rotor tooth follows. The reverse order gives the reverse direction.',
    }),
    p({
      de: 'Die Tabelle zeigt die Ströme als A / B. Plus und Minus sind die Stromrichtung, 0 heißt aus. Von oben nach unten gelesen dreht der Motor rechts.',
      en: 'The table shows the currents as A / B. Plus and minus are the current direction, 0 means off. Read from top to bottom, the motor turns right.',
    }),
    table({
      head: {
        de: ['Takt', 'Vollschritt, 1 Phase', 'Vollschritt, 2 Phasen', 'Halbschritt'],
        en: ['Pulse', 'Full step, 1 phase', 'Full step, 2 phases', 'Half step'],
      },
      rows: [
        ...switching,
        [{ de: 'Winkel', en: 'Angle' }, 'α', 'α', 'α / 2'],
        [{ de: 'Moment', en: 'Torque' }, '71 %', '100 %', { de: 'wechselt: 71 % und 100 %', en: 'alternates: 71 % and 100 %' }],
      ],
    }),
    p({
      de: 'Zwei Phasen ziehen stärker als eine. Der Halbschritt wechselt zwischen beiden. Seine Schritte sind halb so groß, darum läuft der Motor ruhiger.',
      en: 'Two phases pull harder than one. The half step alternates between both. Its steps are half as large, so the motor runs more smoothly.',
    }),

    h({ de: 'Haltemoment und Rastmoment', en: 'Holding torque and detent torque' }),
    p({
      de: 'Das <b>Haltemoment</b> ist das größte Moment, das der Motor im Stand <b>mit Strom</b> hält. Ein Moment ist eine Drehwirkung, Einheit N·m. Unser Beispielmotor hält 0,4 N·m.',
      en: 'The <b>holding torque</b> (Haltemoment) is the largest torque the motor holds at rest <b>with current</b>. A torque is a turning effect, unit N·m. Our example motor holds 0.4 N·m.',
    }),
    p({
      de: 'Das <b>Rastmoment</b> wirkt auch <b>ohne Strom</b>. Es kommt von den Magneten im Rotor. Du spürst es beim Drehen von Hand. Typisch ist etwa ein Zwanzigstel, hier 0,02 N·m.',
      en: 'The <b>detent torque</b> (Rastmoment) also acts <b>without current</b>. It comes from the magnets in the rotor. You feel it when turning by hand. Typical is about one twentieth, here 0.02 N·m.',
    }),
    table({
      head: { de: ['Bauform', 'Rotor', 'Schrittwinkel', 'Rastmoment'], en: ['Type', 'Rotor', 'Step angle', 'Detent torque'] },
      rows: [
        [{ de: 'Reluktanz', en: 'Reluctance (Reluktanz)' }, { de: 'gezahntes Weicheisen ohne Magnet, leicht und schnell', en: 'toothed soft iron without a magnet, light and fast' }, { de: 'mittel, etwa 5° bis 15°', en: 'medium, about 5° to 15°' }, { de: 'keines', en: 'none' }],
        [{ de: 'Permanentmagnet', en: 'Permanent magnet' }, { de: 'Dauermagnet, einfach und kräftig', en: 'permanent magnet, simple and strong' }, { de: 'groß, etwa 7,5° bis 90°', en: 'large, about 7.5° to 90°' }, { de: 'ja', en: 'yes' }],
        [{ de: 'Hybrid', en: 'Hybrid' }, { de: 'Dauermagnet mit fein gezahntem Eisen, verbindet beides', en: 'permanent magnet with finely toothed iron, combines both' }, { de: 'klein, oft 1,8° oder 0,9°', en: 'small, often 1.8° or 0.9°' }, { de: 'ja', en: 'yes' }],
      ],
    }),

    h({ de: 'Jeder Schritt schwingt nach', en: 'Every step rings' }),
    p({
      de: 'Das Magnetfeld wirkt wie eine Feder: Je weiter der Rotor weg ist, desto stärker zieht es, bis zu einem ganzen Schritt. Der Rotor hat Schwung und schießt über das Ziel hinaus.',
      en: 'The magnetic field acts like a spring: the further away the rotor is, the harder it pulls, up to one full step. The rotor has momentum and shoots past the target.',
    }),
    p({
      de: 'Er pendelt zurück und kommt erst nach einigen Schwingungen zur Ruhe. In der Animation erreicht ein Schritt von 18° kurz etwa 26°. Reibung dämpft das Pendeln.',
      en: 'It swings back and settles only after a few oscillations. In the animation a step of 18° briefly reaches about 26°. Friction damps the swinging.',
    }),

    h({ de: 'Verlorene Schritte', en: 'Lost steps' }),
    p({
      de: 'Ist die Last zu groß oder der Takt zu schnell, kommt der Rotor nicht mit. Er rastet dann bei einem falschen Zahn ein. Danach fehlen gleich vier Vollschritte oder ein Vielfaches davon.',
      en: 'If the load is too large or the pulses are too fast, the rotor cannot keep up. It then locks onto a wrong tooth. After that, four full steps or a multiple of four are missing.',
    }),
    p({
      de: 'Das Tückische: Niemand merkt es. Die Steuerung zählt weiter, denn es gibt keinen Sensor. Alle späteren Positionen sind falsch.',
      en: 'The nasty part: nobody notices. The controller keeps counting, because there is no sensor. All later positions are wrong.',
    }),
    table({
      head: { de: ['Abhilfe', 'Warum es hilft'], en: ['Remedy', 'Why it helps'] },
      rows: [
        [{ de: 'langsam anfahren (<b>Rampe</b>)', en: 'start slowly (<b>ramp</b>, Rampe)' }, { de: 'Der Rotor muss nicht plötzlich schnell sein.', en: 'The rotor need not be fast all at once.' }],
        [{ de: 'Drehmomentreserve einplanen', en: 'plan a torque reserve' }, { de: 'Faustregel: Last höchstens halb so groß wie das Haltemoment.', en: 'Rule of thumb: load at most half the holding torque.' }],
        [{ de: 'Encoder (Drehwinkelsensor) anbauen', en: 'add an encoder (angle sensor)' }, { de: 'Er meldet fehlende Schritte, sie lassen sich nachholen.', en: 'It reports missing steps, so they can be made up.' }],
      ],
    }),

    h({ de: 'Ein Datenblatt lesen', en: 'Reading a data sheet' }),
    table({
      head: { de: ['Angabe', 'Wert', 'Bedeutung'], en: ['Entry', 'Value', 'Meaning'] },
      rows: [
        [{ de: 'Schrittwinkel α', en: 'Step angle α' }, { de: '1,8°', en: '1.8°' }, { de: '200 Schritte pro Umdrehung', en: '200 steps per turn' }],
        [{ de: 'Nennstrom I', en: 'Rated current I' }, { de: '1,7 A', en: '1.7 A' }, { de: 'erlaubter Dauerstrom je Phase', en: 'permitted continuous current per phase' }],
        [{ de: 'Widerstand R', en: 'Resistance R' }, { de: '1,5 Ω', en: '1.5 Ω' }, { de: 'Widerstand des Wickeldrahts je Phase', en: 'resistance of the winding wire per phase' }],
        [{ de: 'Induktivität L', en: 'Inductance L' }, { de: '2,8 mH', en: '2.8 mH' }, { de: 'bremst jede Stromänderung', en: 'slows every change of current' }],
        [{ de: 'Haltemoment', en: 'Holding torque' }, { de: '0,4 N·m', en: '0.4 N·m' }, { de: 'im Stand, mit Strom', en: 'at rest, with current' }],
      ],
    }),
    formula('$U = R·I$ &nbsp;&nbsp; $τ = [[L|R]]$', {
      de: [['U', 'Nennspannung in V, ergibt im Stand den Nennstrom'], ['τ', 'Zeitkonstante (Tau) in s: 63 % des Stroms sind erreicht']],
      en: [['U', 'rated voltage in V, gives the rated current at standstill'], ['τ', 'time constant (tau) in s: 63 % of the current is reached']],
    }),
    p({
      de: 'Zahlenbeispiel: U = 1,5 Ω · 1,7 A = 2,55 V. Und τ = 2,8 mH / 1,5 Ω = 1,87 ms.',
      en: 'Number example: U = 1.5 Ω · 1.7 A = 2.55 V. And τ = 2.8 mH / 1.5 Ω = 1.87 ms.',
    }),
    p({
      de: 'Bei 1000 Schritten/s dauert ein Schritt nur 1 ms. Mit 2,55 V ist der Strom dann noch klein, also auch das Moment.',
      en: 'At 1000 steps/s one step lasts only 1 ms. With 2.55 V the current is still small by then, and so is the torque.',
    }),
    p({
      de: 'Darum speist man schnelle Motoren mit viel höherer Spannung. Die Elektronik begrenzt den Strom. Mit 24 V sind 1,7 A schon nach 0,21 ms erreicht.',
      en: 'That is why fast motors get a much higher voltage. The electronics limit the current. With 24 V, 1.7 A are reached after only 0.21 ms.',
    }),

    h({ de: 'Verwandt: der Linearmotor', en: 'A relative: the linear motor' }),
    p({
      de: 'Schneide einen Motor in Gedanken auf und rolle ihn flach aus. Aus dem Drehfeld wird ein wanderndes Feld, aus der Drehung eine gerade Bewegung. Das ist ein <b>Linearmotor</b>.',
      en: 'Imagine you cut a motor open and roll it out flat. The rotating field becomes a travelling field, the rotation becomes straight motion. This is a <b>linear motor</b> (Linearmotor).',
    }),
    p({
      de: 'Er braucht weder Spindel noch Getriebe. Du findest ihn in Werkzeugmaschinen, in genauen Positioniertischen und in Magnetschwebebahnen.',
      en: 'It needs neither spindle nor gearbox. You find it in machine tools, in precise positioning tables and in maglev trains.',
    }),
    note({
      de: [
        'Ein Takt ist ein Schritt: $α = 360°/z$ und $n = f·α/360°$.',
        'Haltemoment: mit Strom. Rastmoment: ohne Strom, durch die Magnete.',
        'Zu schnell oder zu viel Last: Schritte gehen verloren, und ohne Sensor merkt es niemand.',
      ],
      en: [
        'One pulse is one step: $α = 360°/z$ and $n = f·α/360°$.',
        'Holding torque: with current. Detent torque: without current, from the magnets.',
        'Too fast or too much load: steps get lost, and without a sensor nobody notices.',
      ],
    }),
    quiz([
      {
        q: { de: 'Ein Motor hat $α = 0,9°$ und bekommt 800 Schritte/s. Wie groß ist die Drehzahl?', en: 'A motor has $α = 0.9°$ and gets 800 steps/s. What is the speed?' },
        answer: 120, unit: 'min⁻¹', decimals: 0,
        why: { de: '$800·0,9°/360° = 2$ Umdrehungen/s. Mal 60 sind das 120 min⁻¹.', en: '$800·0.9°/360° = 2$ turns/s. Times 60 this is 120 min⁻¹.' },
      },
      {
        q: { de: 'Ein Schrittmotor ohne Encoder verliert Schritte. Was passiert?', en: 'A stepper motor without an encoder loses steps. What happens?' },
        options: {
          de: ['Die Steuerung holt die Schritte nach', 'Die Steuerung zählt weiter, die Position ist falsch', 'Der Motor schaltet sich ab'],
          en: ['The controller makes up the steps', 'The controller keeps counting, the position is wrong', 'The motor switches itself off'],
        },
        correct: 1,
        why: { de: 'Es gibt keine Rückmeldung. Nur ein Sensor könnte den Fehler zeigen.', en: 'There is no feedback. Only a sensor could show the error.' },
      },
      {
        q: { de: 'Der Strom ist aus. Welcher Motor rastet trotzdem spürbar ein?', en: 'The current is off. Which motor still clicks into place noticeably?' },
        options: { de: ['Nur der Reluktanzmotor', 'Keiner', 'Der Hybridmotor'], en: ['Only the reluctance motor', 'None', 'The hybrid motor'] },
        correct: 2,
        why: { de: 'Sein Rotor enthält einen Dauermagneten. Der erzeugt das Rastmoment ohne Strom.', en: 'Its rotor contains a permanent magnet. It creates the detent torque without current.' },
      },
    ]),
  ],
};
