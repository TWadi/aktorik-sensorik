// A09 — Speed control with PI: quality of a loop, P versus PI, two design recipes, saturation.

import { h, p, anim, formula, tryIt, note, steps, example, quiz, table } from '../core/dsl.js';
import { Trace, clamp } from '../core/draw.js';
import { EXAMPLE_MOTOR, stepMotor, speedGain, timeConstants } from '../physics/dcmotor.js';
import { piStep, pStep } from '../physics/control.js';
import { bode, logspace } from '../physics/lti.js';
import {
  pSteadyError, piLoop, piOpenLoop, piMargin, marginClass, piClosedStep, piStepQuality,
  stepMeter, stepMeterPush, stepMeterRead,
} from '../physics/design.js';

const K = speedGain(EXAMPLE_MOTOR); // rad/(V·s)
const TAU = timeConstants(EXAMPLE_MOTOR).tau; // s
const RATE = 0.02; // slow motion: 1 s on screen = 20 ms in the motor
const SPAN = 0.12; // seconds of motor time shown
const LEAD = 0.02; // standstill before the step (1 s on screen)
const U_MAX = 12; // V
const LOAD = 0.01; // N·m
// the small step stays below 12 V at the default gains, the large one does not
const STEPS = { small: { to: 100, top: 160, yt: [0, 50, 100, 150] }, large: { to: 300, top: 480, yt: [0, 100, 200, 300, 400] } }; // rad/s

// local helpers (drawing only): a slider that carries an exponent, and a legend entry with a
// dashed sample (D.legend draws solid samples only). `key` returns the x of the next entry.
const two = (x) => Number((10 ** x).toPrecision(2));
const key = (D, x, y, label, col, lw, dash) => {
  D.line(x, y - 4, x + 18, y - 4, col, lw, dash);
  return x + 24 + D.text(label, x + 24, y, { size: 12 }) + 16;
};

const gainSlider = (st) => st.slider({
  label: { de: 'Verstärkung $V_R$', en: 'Gain $V_R$' }, min: -2.3, max: -0.52, step: 0.02, value: -1.2,
  fmt: (x) => `${st.num(two(x), 2)} V·s/rad`,
});
const resetSlider = (st) => st.slider({ label: { de: 'Nachstellzeit $T_N$', en: 'Reset time $T_N$' }, min: 2, max: 100, step: 1, value: 10, unit: 'ms' });

const piAnim = {
  id: 'a09-pi',
  title: { de: 'Der Drehzahlregelkreis antwortet auf Sprung und Last', en: 'The speed loop answers a step and a load' },
  hint: {
    de: 'Zeitlupe: 1 s im Bild sind 20 ms im Motor. Der Sprung kommt bei $t = 0$. Der Steller liefert 0 bis 12 V. Die zwei Punkte markieren 10 % und 90 % des Sprungs.',
    en: 'Slow motion: 1 s on screen is 20 ms in the motor. The step comes at $t = 0$. The driver delivers 0 to 12 V. The two dots mark 10 % and 90 % of the step.',
  },
  height: 450,
  build(st) {
    const { D, C, t } = st;
    const P = EXAMPLE_MOTOR;
    const LOAD_ON = { de: 'Last 10 mNm auflegen', en: 'Apply 10 mNm load' };
    const LOAD_OFF = { de: 'Last wegnehmen', en: 'Remove load' };
    // one run = standstill, setpoint step at t = 0, then whatever the reader does. uI is the integral
    // part of the controller output in V (kept in volts, so the sliders cause no jump).
    const newRun = (step) => ({
      step, state: { i: 0, w: 0, phi: 0 }, uI: 0, u: 0, t: -LEAD, loadOn: false, tLoad: null,
      limited: false, peak: 0, meter: stepMeter(0, step.to, 0),
    });
    let run = newRun(STEPS.small);
    const trW = new Trace(2000), trU = new Trace(2000), trSet = new Trace(2000);

    const vS = gainSlider(st);
    const nS = resetSlider(st);
    const iOn = st.toggle({ label: { de: 'I-Anteil', en: 'Integral part' }, value: true, on: () => { run = { ...run, uI: 0 }; } });
    let loadBtn = null;
    const start = (step) => {
      run = newRun(step);
      [trW, trU, trSet].forEach((tr) => tr.clear());
      loadBtn.label(LOAD_ON);
      st.play();
    };
    st.button({ de: 'Kleiner Sprung (100)', en: 'Small step (100)' }, () => start(STEPS.small), 'primary');
    st.button({ de: 'Großer Sprung (300)', en: 'Large step (300)' }, () => start(STEPS.large));
    loadBtn = st.button(LOAD_ON, () => {
      run = { ...run, loadOn: !run.loadOn, tLoad: run.t };
      loadBtn.label(run.loadOn ? LOAD_OFF : LOAD_ON);
      st.play();
    });

    // one sub-step of controller and motor; returns the new run
    const advance = (r, VR, TN, hh) => {
      const wSet = r.t >= 0 ? r.step.to : 0;
      const e = wSet - r.state.w;
      let { uI } = r, u;
      if (iOn.value) {
        const out = piStep({ integ: (uI * TN) / VR }, e, { kp: VR, ti: TN, uMin: 0, uMax: U_MAX }, hh);
        uI = (VR * out.integ) / TN;
        u = out.u;
      } else u = pStep(e, VR, 0, U_MAX);
      const next = stepMotor(r.state, { U: u, Ml: r.loadOn ? LOAD : 0 }, P, hh);
      const state = next.w < 0 ? { ...next, w: 0 } : next; // the load only brakes, it never drives backwards
      const now = r.t + hh;
      // overshoot and rise time belong to the setpoint step: stop measuring once the load was touched
      const meter = r.tLoad === null && now >= 0 ? stepMeterPush(r.meter, now, state.w) : r.meter;
      return { ...r, state, uI, u, t: now, meter, limited: r.limited || u >= U_MAX, peak: Math.max(r.peak, state.w) };
    };

    // plots 62..736 · top: speed (y 50..200), key at y 42 · bottom: controller output (y 272..392)
    st.loop((dt) => {
      const VR = two(vS.value), TN = nS.value / 1000;
      const n = 20, hh = (dt * RATE) / n;
      for (let k = 0; k < n && dt > 0; k++) {
        run = advance(run, VR, TN, hh);
        if (k % 10 === 9) { trW.push(run.t, run.state.w); trU.push(run.t, run.u); trSet.push(run.t, run.t >= 0 ? run.step.to : 0); }
      }
      const { t: tSim, state, u, step, meter, tLoad, loadOn } = run;
      const wSet = tSim >= 0 ? step.to : 0;
      const tall = run.peak > step.top - 5; // rare: extreme gains or load removed during the overshoot
      const top = tall ? step.top * 1.5 : step.top;

      const x0 = Math.max(-LEAD, tSim - SPAN);
      const xt = [];
      for (let k = Math.ceil(x0 / 0.02 - 1e-9); k * 0.02 <= x0 + SPAN + 1e-9; k++) xt.push(k * 0.02);
      const xf = (v) => st.fix(v * 1000, 0);
      const mw = D.map({ x: 62, y: 50, w: 674, h: 150, x0, x1: x0 + SPAN, y0: 0, y1: top });
      const mu = D.map({ x: 62, y: 272, w: 674, h: 120, x0, x1: x0 + SPAN, y0: 0, y1: 14 });

      D.clear();
      D.axes(mw, { xt, xf, yt: step.yt, yl: t({ de: 'Drehzahl ω in rad/s', en: 'speed ω in rad/s' }), xl: 't in ms' });
      D.axes(mu, { xt, xf, yt: [0, 4, 8, 12], yl: t({ de: 'Stellgröße u in V', en: 'controller output u in V' }), xl: 't in ms' });
      const next = key(D, 540, 42, t({ de: 'Sollwert', en: 'setpoint' }), C.dim, 1.6, [6, 5]);
      key(D, next, 42, t({ de: 'Istwert', en: 'actual' }), C.w, 3);

      if (tLoad !== null && tLoad > x0) {
        const px = mw.X(tLoad), right = px > mw.x + mw.w - 90;
        D.vline(mw, tLoad, C.M);
        D.text(loadOn ? t({ de: 'Last ein', en: 'load on' }) : t({ de: 'Last aus', en: 'load off' }), px + (right ? -5 : 5), mw.y + 14, { size: 11.5, align: right ? 'right' : 'left' });
      }
      D.series(mw, trSet.pts, C.dim, 1.6, [6, 5]);
      D.series(mw, trW.pts, C.w, 2.8);
      const span = meter.to - meter.from;
      if (meter.t10 !== null) D.dot(mw, meter.t10, meter.from + 0.1 * span, C.ink, 3);
      if (meter.t90 !== null) D.dot(mw, meter.t90, meter.from + 0.9 * span, C.ink, 3);
      D.dot(mw, tSim, state.w, C.w, 4);

      D.hline(mu, U_MAX, C.bad);
      D.text(t({ de: 'Grenze 12 V', en: 'limit 12 V' }), mu.x + 6, mu.Y(U_MAX) - 5, { size: 11.5 });
      D.series(mu, trU.pts, C.U, 2.5);
      D.dot(mu, tSim, u, C.U, 4);

      const q = stepMeterRead(meter);
      const loop = piLoop(K, TAU, VR, TN);
      const theory = iOn.value
        ? `${t({ de: 'Formel', en: 'formula' })}: $D$ = <b>${st.num(loop.D, 2)}</b>, $ω_0$ = <b>${st.num(loop.w0, 3)} rad/s</b>`
        : `${t({ de: 'P allein: Es bleiben', en: 'P only: what remains is' })} <b>${st.num(pSteadyError(K, VR) * 100, 3)} %</b>`;
      const limit = run.limited ? ` &nbsp;·&nbsp; <span class="U">${t({ de: '$u$ war an der Grenze', en: '$u$ was at the limit' })}</span>` : '';
      st.readout(`<span class="w">$e$ = <b>${st.fix(wSet - state.w, 1)} rad/s</b></span> &nbsp;·&nbsp; ${t({ de: 'Überschwingen', en: 'overshoot' })} <b>${st.fix(q.overshoot * 100, 1)} %</b> &nbsp;·&nbsp; $t_r$ = <b>${q.tRise === null ? '–' : st.si(q.tRise, 's')}</b> &nbsp;·&nbsp; ${theory}${limit}`);
    });
  },
};

const VERDICT = {
  good: { de: 'gut gedämpft', en: 'well damped' },
  fair: { de: 'schwingt etwas über', en: 'overshoots a little' },
  poor: { de: 'schwingt deutlich', en: 'oscillates clearly' },
};

const bodeAnim = {
  id: 'a09-bode',
  title: { de: 'Der offene Kreis im Bode-Diagramm', en: 'The open loop in the Bode plot' },
  hint: {
    de: 'Die Strecke ist hier ohne $L$ gerechnet: $K/(1 + s·τ)$. Rechts antwortet der geschlossene Kreis, ohne Spannungsgrenze.',
    en: 'The plant is calculated without $L$ here: $K/(1 + s·τ)$. On the right the closed loop answers, without a voltage limit.',
  },
  height: 450,
  build(st) {
    const { D, C, t } = st;
    const vS = gainSlider(st);
    const nS = resetSlider(st);
    const ws = logspace(0, 4, 161);
    const plant = bode([K], [TAU, 1], ws);
    const pts = (ys) => ws.map((w, k) => [Math.log10(w), ys[k]]);
    const plantDb = pts(plant.db), plantDeg = pts(plant.deg);
    let cached = { VR: null, TN: null, q: null };
    const xt = [0, 1, 2, 3, 4];
    const xf = (v) => (v >= 3 ? `10^{${v}}` : String(10 ** v));
    const yf = (v) => st.num(v, 3);

    // left 62..462: |L| (y 50..200, key at y 42) and phase (y 270..400)
    // right 536..736: closed-loop step (y 50..200), numbers (y 292..366)
    st.loop(() => {
      const VR = two(vS.value), TN = nS.value / 1000;
      const { wc, pm } = piMargin(K, TAU, VR, TN);
      const L = piOpenLoop(K, TAU, VR, TN);
      const open = bode(L.num, L.den, ws);
      if (cached.VR !== VR || cached.TN !== TN) cached = { VR, TN, q: piStepQuality(K, TAU, VR, TN) };
      const { q } = cached;
      const cls = marginClass(pm);
      const col = cls === 'good' ? C.ok : cls === 'fair' ? C.warn : C.bad;
      const lc = Math.log10(wc);

      D.clear();
      const mm = D.map({ x: 62, y: 50, w: 400, h: 150, x0: 0, x1: 4, y0: -80, y1: 80 });
      const mp = D.map({ x: 62, y: 270, w: 400, h: 130, x0: 0, x1: 4, y0: -225, y1: 0 });
      D.axes(mm, { xt, xf, yt: [-80, -40, 0, 40, 80], yf, yl: t({ de: 'Betrag in dB', en: 'magnitude in dB' }), xl: 'ω in rad/s' });
      D.axes(mp, { xt, xf, yt: [-180, -135, -90, -45, 0], yf, yl: t({ de: 'Phase in °', en: 'phase in °' }), xl: 'ω in rad/s' });
      const next = key(D, 200, 42, t({ de: 'offener Kreis L', en: 'open loop L' }), C.ink, 2.5);
      key(D, next, 42, t({ de: 'Strecke allein', en: 'plant alone' }), C.dim, 1.4, [5, 4]);

      // magnitude: 0 dB is the zero line of the axes; the crossover is where the curve cuts it
      D.series(mm, plantDb, C.dim, 1.4, [5, 4]);
      D.vline(mm, lc, C.dim, 'ω_c');
      D.series(mm, pts(open.db), C.ink, 2.5);
      D.dot(mm, lc, 0, col, 5);

      // phase: the margin is the gap between the curve and −180° at the crossover
      const px = mp.X(lc), yLow = mp.Y(-180), yCut = mp.Y(pm - 180);
      D.series(mp, plantDeg, C.dim, 1.4, [5, 4]);
      D.hline(mp, -180, C.dim);
      D.line(px, mp.y, px, yCut, C.dim, 1.2, [5, 4]);
      D.series(mp, pts(open.deg), C.ink, 2.5);
      D.line(px, yLow, px, yCut, col, 5);
      D.line(px - 7, yLow, px + 7, yLow, col, 2.5);
      D.dot(mp, lc, pm - 180, col, 5);
      D.text(`φ_R = ${st.fix(pm, 0)}°`, clamp(px, mp.x + 40, mp.x + mp.w - 40), yLow + 18, { size: 12.5, bold: true, align: 'center' });

      // closed-loop step response
      const mc = D.map({ x: 536, y: 50, w: 200, h: 150, x0: 0, x1: 0.2, y0: 0, y1: 1.5 });
      D.axes(mc, { xt: [0, 0.05, 0.1, 0.15, 0.2], xf: (v) => st.fix(v * 1000, 0), yt: [0, 0.5, 1, 1.5], yf, yl: t({ de: 'Sprungantwort ω/ω_{soll}', en: 'step response ω/ω_{soll}' }), xl: 't in ms' });
      D.hline(mc, 1, C.dim);
      D.curve(mc, (x) => piClosedStep(K, TAU, VR, TN, x), 0, 0.2, C.w, 2.5);
      D.text(t({ de: 'Geschlossener Kreis', en: 'Closed loop' }), 536, 292, { size: 13, bold: true });
      D.text(`${t({ de: 'Überschwingen', en: 'overshoot' })}: ${st.fix(q.overshoot * 100, 1)} %`, 536, 316, { size: 12.5 });
      D.text(`${t({ de: 'Anstiegszeit', en: 'rise time' })}: ${q.tRise === null ? '–' : st.si(q.tRise, 's')}`, 536, 338, { size: 12.5 });
      D.circle(543, 362, 6, { fill: col });
      D.text(t(VERDICT[cls]), 557, 366, { size: 12.5, bold: true });

      st.readout(`${t({ de: 'Durchtritt', en: 'crossover' })} $ω_c$ = <b>${st.num(wc, 3)} rad/s</b> &nbsp;·&nbsp; ${t({ de: 'Phasenrand', en: 'phase margin' })} $φ_R$ = <b>${st.fix(pm, 1)}°</b> &nbsp;·&nbsp; <b>${t(VERDICT[cls])}</b>`);
    });
  },
};

export default {
  id: 'a09',
  blocks: [
    h({ de: 'Was der Regelkreis tut', en: 'What the control loop does' }),
    p({
      de: 'Du willst eine bestimmte Drehzahl. Ein <b>Sensor</b> misst, was der Motor wirklich macht. Der <b>Regler</b> vergleicht beides und stellt die Spannung nach. Das Bild dazu steht auf Blatt A01.',
      en: 'You want a certain speed. A <b>sensor</b> measures what the motor really does. The <b>controller</b> (Regler) compares both and corrects the voltage. Sheet A01 has the picture.',
    }),
    table({
      head: { de: ['Zeichen', 'Name', 'In Worten', 'Einheit'], en: ['Symbol', 'Name', 'In words', 'Unit'] },
      rows: [
        ['$ω_{soll}$', { de: 'Sollwert', en: 'Setpoint (Sollwert)' }, { de: 'die Drehzahl, die du haben willst', en: 'the speed you want to have' }, 'rad/s'],
        ['$ω$', { de: 'Istwert', en: 'Actual value (Istwert)' }, { de: 'die Drehzahl, die der Sensor misst', en: 'the speed the sensor measures' }, 'rad/s'],
        ['$e = ω_{soll} − ω$', { de: 'Regelabweichung, kurz: Fehler', en: 'Control error (Regelabweichung)' }, { de: 'was noch fehlt', en: 'what is still missing' }, 'rad/s'],
        ['$u$', { de: 'Stellgröße', en: 'Controller output (Stellgröße)' }, { de: 'die Spannung, die der Regler an den Motor gibt', en: 'the voltage the controller gives to the motor' }, 'V'],
      ],
    }),

    h({ de: 'Drei Zahlen sagen, wie gut er regelt', en: 'Three numbers tell how well it controls' }),
    table({
      head: { de: ['Zeichen', 'Name', 'So liest du es ab', 'Sagt aus'], en: ['Symbol', 'Name', 'How to read it off', 'Tells you'] },
      rows: [
        ['$t_r$', { de: 'Anstiegszeit in s', en: 'Rise time (Anstiegszeit) in s' }, { de: 'Zeit von 10 % bis 90 % des Sprungs', en: 'time from 10 % to 90 % of the step' }, { de: 'wie schnell der Kreis ist', en: 'how fast the loop is' }],
        ['$M_p$', { de: 'Überschwingweite in %', en: 'Overshoot (Überschwingweite) in %' }, { de: 'höchster Punkt minus Sollwert, geteilt durch die Sprunghöhe', en: 'highest point minus setpoint, divided by the step height' }, { de: 'wie gut er gedämpft ist', en: 'how well it is damped' }],
        ['$e(∞)$', { de: 'bleibende Regelabweichung in rad/s', en: 'Steady-state error (bleibende Regelabweichung) in rad/s' }, { de: 'Sollwert minus Endwert; ∞ heißt: nach langer Zeit', en: 'setpoint minus final value; ∞ means: after a long time' }, { de: 'wie genau er am Ende ist', en: 'how accurate it is in the end' }],
      ],
    }),
    p({
      de: 'Der Motor steht. Dann springt der Sollwert auf 100 rad/s. Schau zu, wie die Drehzahl folgt. $V_R$ und $T_N$ sind die zwei Einstellungen des Reglers; wir erklären sie gleich.',
      en: 'The motor stands still. Then the setpoint jumps to 100 rad/s. Watch how the speed follows. $V_R$ and $T_N$ are the two settings of the controller; we explain them soon.',
    }),
    anim(piAnim),
    tryIt({
      de: [
        'Lies die Zahlen ab: Die Anstiegszeit $t_r$ ist etwa 12 ms. Die Drehzahl steigt kurz auf 111 rad/s, also $M_p$ ≈ 11 %. Am Ende ist $e = 0$.',
        'Schalte den <b>I-Anteil</b> aus und drück <b>Kleiner Sprung</b>. Die Drehzahl bleibt bei 72 rad/s hängen. Es fehlen 28 %.',
        'Leg jetzt die <b>Last</b> auf. Ohne I-Anteil sinkt die Drehzahl auf 48 rad/s und bleibt dort.',
        'Schalte den I-Anteil ein und wiederhole beides. Mit Last sinkt die Drehzahl kurz auf 85 rad/s. Dann holt der Regler sie zurück auf 100.',
        'Stell $T_N$ auf 2 ms und starte neu: Die Drehzahl schwingt rund 41 % über. Mit 50 ms kriecht sie zum Sollwert.',
        'Drück <b>Großer Sprung</b>. Die Spannung klebt kurz an der 12-V-Grenze. Der Anstieg dauert jetzt etwa 20 ms statt 12 ms.',
      ],
      en: [
        'Read off the numbers: the rise time $t_r$ is about 12 ms. The speed briefly climbs to 111 rad/s, so $M_p$ ≈ 11 %. In the end $e = 0$.',
        'Switch the <b>integral part</b> off and press <b>Small step</b>. The speed gets stuck at 72 rad/s. 28 % are missing.',
        'Now apply the <b>load</b>. Without the integral part the speed drops to 48 rad/s and stays there.',
        'Switch the integral part on and repeat both. With load the speed briefly drops to 85 rad/s. Then the controller brings it back to 100.',
        'Set $T_N$ to 2 ms and restart: the speed overshoots by about 41 %. With 50 ms it creeps towards the setpoint.',
        'Press <b>Large step</b>. The voltage sticks to the 12 V limit for a moment. The rise now takes about 20 ms instead of 12 ms.',
      ],
    }),
    p({
      de: '<b>Sättigung</b> heißt: Der Regler verlangt mehr als 12 V, bekommt aber nur 12 V. Der Motor beschleunigt dann langsamer als berechnet. Die Formeln auf diesem Blatt gelten nur ohne Sättigung.',
      en: '<b>Saturation</b> (Sättigung) means: the controller asks for more than 12 V but only gets 12 V. The motor then accelerates more slowly than calculated. The formulas on this sheet only hold without saturation.',
    }),

    h({ de: 'P-Regler: Spannung nur bei Fehler', en: 'P controller: voltage only with an error' }),
    p({
      de: 'Der einfachste Regler multipliziert den Fehler mit einer festen Zahl. Doppelter Fehler heißt doppelte Spannung. Das P steht für „proportional“.',
      en: 'The simplest controller multiplies the error by a fixed number. Twice the error means twice the voltage. The P stands for “proportional”.',
    }),
    formula('$u = V_R·e$', {
      de: [['u', 'Spannung am Motor in V.'], ['V_R', 'Reglerverstärkung in V·s/rad: So viel Volt gibt es pro rad/s Fehler.'], ['e', 'Fehler in rad/s.']],
      en: [['u', 'voltage at the motor in V.'], ['V_R', 'controller gain (Reglerverstärkung) in V·s/rad: this many volts per rad/s of error.'], ['e', 'error in rad/s.']],
    }),
    p({
      de: 'Mit Zahlen: $V_R = 0,05$ V·s/rad und $e = 100$ rad/s ergeben $u = 0,05·100 = 5$ V.',
      en: 'With numbers: $V_R = 0.05$ V·s/rad and $e = 100$ rad/s give $u = 0.05·100 = 5$ V.',
    }),
    p({
      de: 'Warum bleibt am Ende ein Fehler? Unser Motor braucht 2,46 V, um 100 rad/s zu <b>halten</b>. Bei $e = 0$ gibt der P-Regler aber 0 V aus. Also muss ein Fehler übrig bleiben, der die Spannung erzeugt.',
      en: 'Why does an error remain in the end? Our motor needs 2.46 V to <b>hold</b> 100 rad/s. But at $e = 0$ the P controller outputs 0 V. So some error must stay, and it creates the voltage.',
    }),
    p({
      de: 'Wie groß ist dieser Rest? Dafür brauchen wir die <b>Motorverstärkung</b> $K$. Sie sagt: Jedes Volt bringt am Ende 40,609 rad/s. Die Einheit ist rad/(V·s).',
      en: 'How large is this remainder? For that we need the <b>motor gain</b> $K$. It says: every volt brings 40.609 rad/s in the end. The unit is rad/(V·s).',
    }),
    steps({
      de: [
        'Am Ende dreht der Motor gleichmäßig: $ω = K·u$.',
        'Regler einsetzen, $u = V_R·e$: $ω = K·V_R·e$.',
        'Fehler aufschreiben: $e = ω_{soll} − ω$.',
        'Für $ω$ einsetzen: $e = ω_{soll} − K·V_R·e$.',
        'Auf beiden Seiten $K·V_R·e$ addieren: $e + K·V_R·e = ω_{soll}$.',
        'Links $e$ ausklammern: $e·(1 + K·V_R) = ω_{soll}$.',
        'Durch die Klammer teilen: $e = [[ω_{soll}|1 + K·V_R]]$.',
        'Durch $ω_{soll}$ teilen. Links steht jetzt der Fehler als Anteil vom Sollwert.',
      ],
      en: [
        'In the end the motor turns steadily: $ω = K·u$.',
        'Insert the controller, $u = V_R·e$: $ω = K·V_R·e$.',
        'Write down the error: $e = ω_{soll} − ω$.',
        'Insert for $ω$: $e = ω_{soll} − K·V_R·e$.',
        'Add $K·V_R·e$ on both sides: $e + K·V_R·e = ω_{soll}$.',
        'Factor out $e$ on the left: $e·(1 + K·V_R) = ω_{soll}$.',
        'Divide by the bracket: $e = [[ω_{soll}|1 + K·V_R]]$.',
        'Divide by $ω_{soll}$. The left side is now the error as a share of the setpoint.',
      ],
    }),
    formula('$[[e(∞)|ω_{soll}]] = [[1|1 + V_R·K]]$', {
      de: [['e(∞)/ω_{soll}', 'Anteil, der am Ende fehlt, ohne Einheit; 0,33 heißt 33 %.'], ['V_R·K', 'einmal durch Regler und Motor, ohne Einheit.'], ['1 +', 'Die 1 kommt vom Fehler selbst. Darum wird der Nenner nie unendlich.']],
      en: [['e(∞)/ω_{soll}', 'share that is missing in the end, no unit; 0.33 means 33 %.'], ['V_R·K', 'once through controller and motor, no unit.'], ['1 +', 'The 1 comes from the error itself. The denominator never becomes infinite.']],
    }),
    table({
      head: { de: ['$V_R$ in V·s/rad', '$V_R·K$', 'Fehler am Ende', 'Spannung beim Start (Sprung 100 rad/s)'], en: ['$V_R$ in V·s/rad', '$V_R·K$', 'Error in the end', 'Voltage at the start (step 100 rad/s)'] },
      rows: [
        [{ de: '0,05', en: '0.05' }, { de: '2,03', en: '2.03' }, { de: '1/3,03 = 33 %', en: '1/3.03 = 33 %' }, '5 V'],
        [{ de: '0,2', en: '0.2' }, { de: '8,12', en: '8.12' }, { de: '1/9,12 = 11 %', en: '1/9.12 = 11 %' }, '20 V'],
        [{ de: '1', en: '1' }, { de: '40,6', en: '40.6' }, { de: '1/41,6 = 2,4 %', en: '1/41.6 = 2.4 %' }, '100 V'],
      ],
    }),
    p({
      de: 'In Worten: Mehr Verstärkung macht den Rest kleiner, aber nie null. Und die nötige Spannung wird schnell unmöglich. Wir brauchen eine andere Idee.',
      en: 'In words: more gain makes the remainder smaller, but never zero. And the required voltage soon becomes impossible. We need another idea.',
    }),

    h({ de: 'PI-Regler: Er merkt sich den Fehler', en: 'PI controller: it remembers the error' }),
    p({
      de: 'Der PI-Regler hat zwei Teile. Der P-Anteil reagiert auf den Fehler <b>jetzt</b>. Der I-Anteil sammelt den Fehler über die Zeit auf, wie der Integrator auf Blatt A07.',
      en: 'The PI controller has two parts. The P part reacts to the error <b>now</b>. The integral part (I-Anteil) collects the error over time, like the integrator on sheet A07.',
    }),
    formula('$u = V_R·(e + [[1|T_N]]·∫e dt)$', {
      de: [['V_R', 'Reglerverstärkung in V·s/rad, wie beim P-Regler.'], ['∫e dt', 'aufgesammelter Fehler: die Fläche unter der Fehlerkurve, in rad.'], ['T_N', 'Nachstellzeit in s: Sie bestimmt, wie stark der I-Anteil wirkt.'], ['1/T_N', 'Ein kleines $T_N$ macht diesen Faktor groß. Der I-Anteil ist dann stark.']],
      en: [['V_R', 'controller gain in V·s/rad, as in the P controller.'], ['∫e dt', 'collected error: the area under the error curve, in rad.'], ['T_N', 'reset time (Nachstellzeit) in s: it sets how strongly the integral part acts.'], ['1/T_N', 'A small $T_N$ makes this factor large. The integral part is strong then.']],
    }),
    p({
      de: 'Mit Zahlen: Der Fehler ist 10 ms lang 20 rad/s. Die Fläche ist $20·0,01 = 0,2$ rad. Bei $T_N = 10$ ms ist der I-Anteil in der Klammer $0,2/0,01 = 20$ rad/s.',
      en: 'With numbers: the error is 20 rad/s for 10 ms. The area is $20·0.01 = 0.2$ rad. With $T_N = 10$ ms the integral part in the bracket is $0.2/0.01 = 20$ rad/s.',
    }),
    p({
      de: 'Das ist genau so viel wie $e$ selbst. So kannst du dir $T_N$ merken: Nach dieser Zeit hat der I-Anteil den P-Anteil eingeholt, wenn der Fehler gleich bleibt.',
      en: 'That is exactly as much as $e$ itself. This is how to remember $T_N$: after this time the integral part has caught up with the P part, if the error stays constant.',
    }),
    p({
      de: 'Warum wird der Fehler null? Solange $e$ nicht null ist, ändert sich die Fläche und damit $u$. Ruhe gibt es erst bei $e = 0$. Die gesammelte Fläche bleibt stehen und liefert die 2,46 V.',
      en: 'Why does the error become zero? As long as $e$ is not zero, the area changes and so does $u$. It only comes to rest at $e = 0$. The collected area stays and delivers the 2.46 V.',
    }),
    p({
      de: 'Jetzt schreiben wir den Regler als Übertragungsfunktion $G_{PI}$, also Ausgang durch Eingang. Integrieren heißt „durch $s$ teilen“. Große Buchstaben sind die transformierten Signale.',
      en: 'Now we write the controller as a transfer function $G_{PI}$, that is output over input. Integrating means “divide by $s$”. Capital letters are the transformed signals.',
    }),
    steps({
      de: [
        'Aus $∫e dt$ wird $[[E|s]]$: $U = V_R·(E + [[E|s·T_N]])$.',
        '$E$ ausklammern: $U = V_R·(1 + [[1|s·T_N]])·E$.',
        'Durch $E$ teilen: $G_{PI} = [[U|E]] = V_R·(1 + [[1|s·T_N]])$.',
        'Die 1 als Bruch schreiben: $1 = [[s·T_N|s·T_N]]$.',
        'Beide Brüche addieren: $G_{PI} = V_R·[[s·T_N + 1|s·T_N]]$.',
      ],
      en: [
        '$∫e dt$ becomes $[[E|s]]$: $U = V_R·(E + [[E|s·T_N]])$.',
        'Factor out $E$: $U = V_R·(1 + [[1|s·T_N]])·E$.',
        'Divide by $E$: $G_{PI} = [[U|E]] = V_R·(1 + [[1|s·T_N]])$.',
        'Write the 1 as a fraction: $1 = [[s·T_N|s·T_N]]$.',
        'Add both fractions: $G_{PI} = V_R·[[s·T_N + 1|s·T_N]]$.',
      ],
    }),
    formula('$G_{PI}(s) = V_R·(1 + [[1|s·T_N]]) = V_R·[[s·T_N + 1|s·T_N]]$', {
      de: [['G_{PI}(s)', 'Spannung $U$ geteilt durch Fehler $E$, in V·s/rad.'], ['1', 'der P-Anteil.'], ['1/(s·T_N)', 'der I-Anteil: integrieren und durch $T_N$ teilen.'], ['s', 'Laplace-Variable, Einheit 1/s. Das Produkt $s·T_N$ hat keine Einheit.']],
      en: [['G_{PI}(s)', 'voltage $U$ divided by error $E$, in V·s/rad.'], ['1', 'the P part.'], ['1/(s·T_N)', 'the integral part: integrate and divide by $T_N$.'], ['s', 'Laplace variable, unit 1/s. The product $s·T_N$ has no unit.']],
    }),
    p({
      de: 'Derselbe Regler wird auch anders geschrieben. Nur die Namen wechseln. Die Zahlen gehören zu $V_R = 0,0629$ V·s/rad und $T_N = 10,06$ ms.',
      en: 'The same controller is also written in other ways. Only the names change. The numbers belong to $V_R = 0.0629$ V·s/rad and $T_N = 10.06$ ms.',
    }),
    table({
      head: { de: ['Form', 'Umrechnung', 'Mit Zahlen'], en: ['Form', 'Conversion', 'With numbers'] },
      rows: [
        ['$V_R·(1 + [[1|s·T_N]])$', { de: 'unsere Form', en: 'our form' }, { de: '$V_R = 0,0629$ und $T_N = 0,01006$ s', en: '$V_R = 0.0629$ and $T_N = 0.01006$ s' }],
        ['$[[K_p·s + K_i|s]]$', '$K_p = V_R$, &nbsp; $K_i = [[V_R|T_N]]$', { de: '$K_p = 0,0629$ und $K_i = 6,25$ V/rad', en: '$K_p = 0.0629$ and $K_i = 6.25$ V/rad' }],
        ['$[[V·(1 + s·T)|s]]$', '$T = T_N$, &nbsp; $V = [[V_R|T_N]]$', { de: '$T = 0,01006$ s und $V = 6,25$ V/rad', en: '$T = 0.01006$ s and $V = 6.25$ V/rad' }],
      ],
    }),

    h({ de: 'Den Kreis schließen', en: 'Closing the loop' }),
    p({
      de: 'Der Motor heißt in der Regelung <b>Strecke</b>. Ohne Induktivität ist er ein einfaches Verzögerungsglied, siehe Blatt A08.',
      en: 'In control, the motor is called the <b>plant</b> (Strecke). Without inductance it is a simple first-order lag, see sheet A08.',
    }),
    formula('$G_S(s) = [[K|1 + s·τ]]$', {
      de: [['G_S(s)', 'Drehzahl geteilt durch Spannung, in rad/(V·s).'], ['K', 'Motorverstärkung, hier 40,609 rad/(V·s).'], ['τ', 'Zeitkonstante, hier 25,381 ms: Nach dieser Zeit sind 63 % der Drehzahl erreicht.']],
      en: [['G_S(s)', 'speed divided by voltage, in rad/(V·s).'], ['K', 'motor gain, here 40.609 rad/(V·s).'], ['τ', 'time constant, here 25.381 ms: after this time 63 % of the speed is reached.']],
    }),
    p({
      de: 'Regler und Strecke liegen in Reihe: $L = G_{PI}·G_S$. Das ist der <b>offene Kreis</b>. Zurück geht es über den Sensor. Wir nehmen an, er misst richtig, also mit Faktor 1.',
      en: 'Controller and plant are in series: $L = G_{PI}·G_S$. That is the <b>open loop</b> (offener Kreis). The way back goes through the sensor. We assume it measures correctly, so with factor 1.',
    }),
    p({
      de: 'Jetzt hilft die Regel von Blatt A07: vorwärts geteilt durch „1 plus einmal rundherum“. Hier steht beide Male $L$.',
      en: 'Now the rule from sheet A07 helps: forward divided by “1 plus once around”. Here both of them are $L$.',
    }),
    formula('$G_g(s) = [[Ω|Ω_{soll}]] = [[L|1 + L]]$', {
      de: [['G_g(s)', 'der geschlossene Kreis: Istwert durch Sollwert, ohne Einheit.'], ['L', 'der offene Kreis $G_{PI}·G_S$, ohne Einheit.'], ['Ω, Ω_{soll}', 'die transformierten Drehzahlen $ω$ und $ω_{soll}$.']],
      en: [['G_g(s)', 'the closed loop (geschlossener Kreis): actual value over setpoint, no unit.'], ['L', 'the open loop $G_{PI}·G_S$, no unit.'], ['Ω, Ω_{soll}', 'the transformed speeds $ω$ and $ω_{soll}$.']],
    }),
    p({
      de: 'Nun rechnen wir das aus. Das Ziel ist ein Nenner, der mit einem einzelnen $s^2$ beginnt. Pro Zeile passiert nur eine Sache.',
      en: 'Now we work this out. The goal is a denominator that starts with a single $s^2$. Only one thing happens per line.',
    }),
    steps({
      de: [
        'Einsetzen: $L = V_R·[[s·T_N + 1|s·T_N]]·[[K|1 + s·τ]]$.',
        'Auf einen Bruch schreiben: $L = [[K·V_R·(s·T_N + 1)|s·T_N·(1 + s·τ)]]$.',
        'Oben kurz $Z$ nennen, unten $N$. Dann ist $L = [[Z|N]]$.',
        'In $L/(1 + L)$ Zähler und Nenner mit $N$ malnehmen: $G_g = [[Z|N + Z]]$.',
        '$N$ ausmultiplizieren: $N = s·T_N + s^2·T_N·τ$.',
        '$Z$ ausmultiplizieren: $Z = K·V_R·T_N·s + K·V_R$.',
        'Addieren und nach $s$ ordnen: $N + Z = T_N·τ·s^2 + T_N·s + K·V_R·T_N·s + K·V_R$.',
        'Bei den Gliedern mit $s$ das $T_N·s$ ausklammern: $T_N·τ·s^2 + T_N·(1 + K·V_R)·s + K·V_R$.',
        'Alles durch $T_N·τ$ teilen. Vor $s^2$ steht dann 1: $s^2 + [[1 + K·V_R|τ]]·s + [[K·V_R|τ·T_N]]$.',
        'Auch oben durch $T_N·τ$ teilen: $[[K·V_R|τ·T_N]]·(s·T_N + 1)$. Fertig.',
      ],
      en: [
        'Insert: $L = V_R·[[s·T_N + 1|s·T_N]]·[[K|1 + s·τ]]$.',
        'Write it as one fraction: $L = [[K·V_R·(s·T_N + 1)|s·T_N·(1 + s·τ)]]$.',
        'Call the top $Z$ and the bottom $N$. Then $L = [[Z|N]]$.',
        'In $L/(1 + L)$ multiply top and bottom by $N$: $G_g = [[Z|N + Z]]$.',
        'Multiply out $N$: $N = s·T_N + s^2·T_N·τ$.',
        'Multiply out $Z$: $Z = K·V_R·T_N·s + K·V_R$.',
        'Add and sort by $s$: $N + Z = T_N·τ·s^2 + T_N·s + K·V_R·T_N·s + K·V_R$.',
        'Factor $T_N·s$ out of the terms with $s$: $T_N·τ·s^2 + T_N·(1 + K·V_R)·s + K·V_R$.',
        'Divide everything by $T_N·τ$. Then $s^2$ has the factor 1: $s^2 + [[1 + K·V_R|τ]]·s + [[K·V_R|τ·T_N]]$.',
        'Divide the top by $T_N·τ$ as well: $[[K·V_R|τ·T_N]]·(s·T_N + 1)$. Done.',
      ],
    }),
    formula('$G_g(s) = [[(s·T_N + 1)·K·V_R/(τ·T_N)|s^2 + s·(1 + K·V_R)/τ + K·V_R/(τ·T_N)]]$', {
      de: [['s^2', 'höchste Potenz im Nenner: Der Kreis ist ein System 2. Ordnung. Er kann schwingen.'], ['(1 + K·V_R)/τ', 'die Zahl vor $s$, in 1/s.'], ['K·V_R/(τ·T_N)', 'das Glied ohne $s$, in 1/s².'], ['s·T_N + 1', 'die Nullstelle des Reglers im Zähler; sie kommt später dran.']],
      en: [['s^2', 'highest power in the denominator: the loop is a 2nd-order system. It can oscillate.'], ['(1 + K·V_R)/τ', 'the number in front of $s$, in 1/s.'], ['K·V_R/(τ·T_N)', 'the term without $s$, in 1/s².'], ['s·T_N + 1', 'the zero (Nullstelle) of the controller in the numerator; we come to it later.']],
    }),
    p({
      de: 'Schnelle Probe: Am Ende gilt $s = 0$. Dann stehen oben und unten gleiche Zahlen, also $G_g = 1$. Istwert gleich Sollwert, der Fehler ist null.',
      en: 'Quick check: in the end $s = 0$ holds. Then top and bottom are equal, so $G_g = 1$. Actual value equals setpoint, the error is zero.',
    }),

    h({ de: 'Weg 1: Koeffizientenvergleich', en: 'Method 1: comparing coefficients' }),
    p({
      de: 'Ein System 2. Ordnung lässt sich mit zwei Zahlen beschreiben. Der Nenner hat dann diese Form:',
      en: 'A 2nd-order system can be described by two numbers. The denominator then has this form:',
    }),
    formula('$s^2 + 2·D·ω_0·s + ω_0^2$', {
      de: [['D', 'Dämpfung, ohne Einheit. Unter 1 schwingt der Kreis über. Üblich ist 0,7.'], ['ω_0', 'Kennkreisfrequenz in rad/s: das Tempo des Kreises. Doppelt so groß heißt doppelt so schnell.']],
      en: [['D', 'damping (Dämpfung), no unit. Below 1 the loop overshoots. 0.7 is usual.'], ['ω_0', 'natural frequency (Kennkreisfrequenz) in rad/s: the pace of the loop. Twice as large means twice as fast.']],
    }),
    table({
      head: { de: ['Dämpfung $D$', 'Überschwingen ohne Nullstelle', 'Verhalten'], en: ['Damping $D$', 'Overshoot without a zero', 'Behaviour'] },
      rows: [
        [{ de: '0,3', en: '0.3' }, '37 %', { de: 'schwingt mehrmals nach', en: 'keeps swinging several times' }],
        [{ de: '0,5', en: '0.5' }, '16 %', { de: 'schwingt sichtbar über', en: 'overshoots visibly' }],
        [{ de: '0,7', en: '0.7' }, { de: '4,6 %', en: '4.6 %' }, { de: 'schnell und fast ohne Schwingen', en: 'fast and almost without swinging' }],
        [{ de: '1', en: '1' }, '0 %', { de: 'kein Überschwingen, etwas langsamer', en: 'no overshoot, a little slower' }],
      ],
    }),
    p({
      de: 'Ein <b>Koeffizient</b> ist die Zahl vor einer Potenz von $s$. Zwei Nenner sind gleich, wenn alle Koeffizienten gleich sind. Wir legen also beide untereinander und vergleichen Spalte für Spalte.',
      en: 'A <b>coefficient</b> is the number in front of a power of $s$. Two denominators are equal when all coefficients are equal. So we put both below each other and compare column by column.',
    }),
    table({
      head: { de: ['Nenner', 'vor $s^2$', 'vor $s$', 'ohne $s$'], en: ['Denominator', 'before $s^2$', 'before $s$', 'without $s$'] },
      rows: [
        [{ de: 'unser Kreis', en: 'our loop' }, '1', '$[[1 + K·V_R|τ]]$', '$[[K·V_R|τ·T_N]]$'],
        [{ de: 'Wunsch', en: 'wish' }, '1', '$2·D·ω_0$', '$ω_0^2$'],
      ],
    }),
    p({
      de: 'Das gibt zwei Gleichungen für zwei Unbekannte. In der Spalte „vor $s$“ kommt nur $V_R$ vor. Darum fangen wir dort an.',
      en: 'That gives two equations for two unknowns. The column “before $s$” only contains $V_R$. That is why we start there.',
    }),
    steps({
      de: [
        'Spalte „vor $s$“: $[[1 + K·V_R|τ]] = 2·D·ω_0$.',
        'Mal $τ$: $1 + K·V_R = 2·D·ω_0·τ$.',
        'Minus 1: $K·V_R = 2·D·ω_0·τ − 1$.',
        'Durch $K$ teilen: $V_R = [[2·D·ω_0·τ − 1|K]]$.',
        'Spalte „ohne $s$“: $[[K·V_R|τ·T_N]] = ω_0^2$.',
        'Mal $T_N$: $[[K·V_R|τ]] = ω_0^2·T_N$.',
        'Durch $ω_0^2$ teilen: $T_N = [[K·V_R|τ·ω_0^2]]$.',
      ],
      en: [
        'Column “before $s$”: $[[1 + K·V_R|τ]] = 2·D·ω_0$.',
        'Times $τ$: $1 + K·V_R = 2·D·ω_0·τ$.',
        'Minus 1: $K·V_R = 2·D·ω_0·τ − 1$.',
        'Divide by $K$: $V_R = [[2·D·ω_0·τ − 1|K]]$.',
        'Column “without $s$”: $[[K·V_R|τ·T_N]] = ω_0^2$.',
        'Times $T_N$: $[[K·V_R|τ]] = ω_0^2·T_N$.',
        'Divide by $ω_0^2$: $T_N = [[K·V_R|τ·ω_0^2]]$.',
      ],
    }),
    formula({ de: '$V_R = [[2·D·ω_0·τ − 1|K]]$ &nbsp; und &nbsp; $T_N = [[K·V_R|τ·ω_0^2]]$', en: '$V_R = [[2·D·ω_0·τ − 1|K]]$ &nbsp; and &nbsp; $T_N = [[K·V_R|τ·ω_0^2]]$' }, {
      de: [['V_R', 'Reglerverstärkung in V·s/rad; zuerst ausrechnen.'], ['T_N', 'Nachstellzeit in s; danach ausrechnen, denn sie braucht $V_R$.'], ['2·D·ω_0·τ', 'muss größer als 1 sein. Sonst wird $V_R$ negativ und der Wunsch passt nicht.']],
      en: [['V_R', 'controller gain in V·s/rad; calculate it first.'], ['T_N', 'reset time in s; calculate it second, because it needs $V_R$.'], ['2·D·ω_0·τ', 'must be greater than 1. Otherwise $V_R$ is negative and the wish does not fit.']],
    }),
    p({
      de: 'Das ganze Vorgehen als Rezept. Es klappt auch, wenn die Strecke andere Buchstaben hat.',
      en: 'The whole procedure as a recipe. It also works when the plant uses other letters.',
    }),
    steps({
      de: [
        'Offenen Kreis aufschreiben: $L = G_{PI}·G_S$.',
        'Schließen: $G_g = [[L|1 + L]]$. Zähler und Nenner mit dem Nenner von $L$ malnehmen.',
        'Nenner ausmultiplizieren und nach $s^2$, $s$ und „ohne $s$“ ordnen.',
        'So teilen, dass vor $s^2$ eine 1 steht.',
        'Koeffizienten mit $s^2 + 2·D·ω_0·s + ω_0^2$ vergleichen. Nur der <b>Nenner</b> zählt.',
        'Nach $V_R$ und $T_N$ auflösen. Dann erst Zahlen einsetzen.',
        'Probe: beide Werte zurück in den Nenner stecken.',
      ],
      en: [
        'Write down the open loop: $L = G_{PI}·G_S$.',
        'Close it: $G_g = [[L|1 + L]]$. Multiply top and bottom by the denominator of $L$.',
        'Multiply out the denominator and sort it by $s^2$, $s$ and “without $s$”.',
        'Divide so that $s^2$ has the factor 1.',
        'Compare coefficients with $s^2 + 2·D·ω_0·s + ω_0^2$. Only the <b>denominator</b> counts.',
        'Solve for $V_R$ and $T_N$. Only then insert numbers.',
        'Check: put both values back into the denominator.',
      ],
    }),
    example({
      title: { de: 'PI-Regler für unseren Motor', en: 'PI controller for our motor' },
      given: {
        de: ['$K = 40,609$ rad/(V·s)', '$τ = 25,381$ ms $= 0,025381$ s', 'Wunsch: $D = 0,7$', 'Wunsch: $ω_0 = 100$ rad/s'],
        en: ['$K = 40.609$ rad/(V·s)', '$τ = 25.381$ ms $= 0.025381$ s', 'wish: $D = 0.7$', 'wish: $ω_0 = 100$ rad/s'],
      },
      steps: {
        de: [
          '$2·D·ω_0 = 2·0,7·100 = 140$ 1/s.',
          'Mal $τ$: $140·0,025381 = 3,553$. Das ist größer als 1, also geht es.',
          'Minus 1: $K·V_R = 2,553$.',
          'Durch $K$: $V_R = 2,553/40,609 = 0,0629$ V·s/rad.',
          'Quadrat: $ω_0^2 = 100^2 = 10000$ 1/s².',
          'Nenner von $T_N$: $τ·ω_0^2 = 0,025381·10000 = 253,81$.',
          '$T_N = 2,553/253,81 = 0,01006$ s $= 10,06$ ms.',
          'Probe vor $s$: $(1 + 2,553)/0,025381 = 140$. Passt zu $2·D·ω_0$.',
          'Probe ohne $s$: $2,553/(0,025381·0,01006) ≈ 10000$. Passt zu $ω_0^2$.',
        ],
        en: [
          '$2·D·ω_0 = 2·0.7·100 = 140$ 1/s.',
          'Times $τ$: $140·0.025381 = 3.553$. That is greater than 1, so it works.',
          'Minus 1: $K·V_R = 2.553$.',
          'Divide by $K$: $V_R = 2.553/40.609 = 0.0629$ V·s/rad.',
          'Square: $ω_0^2 = 100^2 = 10000$ 1/s².',
          'Denominator of $T_N$: $τ·ω_0^2 = 0.025381·10000 = 253.81$.',
          '$T_N = 2.553/253.81 = 0.01006$ s $= 10.06$ ms.',
          'Check before $s$: $(1 + 2.553)/0.025381 = 140$. Matches $2·D·ω_0$.',
          'Check without $s$: $2.553/(0.025381·0.01006) ≈ 10000$. Matches $ω_0^2$.',
        ],
      },
      result: {
        de: '$V_R ≈ 0,063$ V·s/rad und $T_N ≈ 10$ ms. Das sind die Startwerte der Animation oben.',
        en: '$V_R ≈ 0.063$ V·s/rad and $T_N ≈ 10$ ms. These are the start values of the animation above.',
      },
    }),
    example({
      title: { de: 'Noch einmal, mit einem größeren Motor', en: 'Once more, with a larger motor' },
      given: {
        de: ['$K = 25$ rad/(V·s)', '$τ = 40$ ms', 'Wunsch: $D = 0,8$', 'Wunsch: $ω_0 = 60$ rad/s', 'Gesucht: $V_R$, $T_N$ und $K_i$'],
        en: ['$K = 25$ rad/(V·s)', '$τ = 40$ ms', 'wish: $D = 0.8$', 'wish: $ω_0 = 60$ rad/s', 'wanted: $V_R$, $T_N$ and $K_i$'],
      },
      steps: {
        de: [
          'Nenner des Kreises: $s^2 + [[1 + 25·V_R|0,04]]·s + [[25·V_R|0,04·T_N]]$.',
          'Wunsch-Nenner: $2·0,8·60 = 96$ und $60^2 = 3600$, also $s^2 + 96·s + 3600$.',
          'Vor $s$ vergleichen: $1 + 25·V_R = 96·0,04 = 3,84$.',
          'Minus 1: $25·V_R = 2,84$. Durch 25: $V_R = 0,1136$ V·s/rad.',
          'Ohne $s$ vergleichen: $[[2,84|0,04·T_N]] = 3600$.',
          'Auflösen: $T_N = 2,84/(0,04·3600) = 2,84/144 = 0,0197$ s.',
          'Andere Form: $K_i = V_R/T_N = 0,1136/0,01972 = 5,76$ V/rad.',
          'Probe: $3,84/0,04 = 96$ und $2,84/(0,04·0,01972) ≈ 3600$. Beides passt.',
        ],
        en: [
          'Denominator of the loop: $s^2 + [[1 + 25·V_R|0.04]]·s + [[25·V_R|0.04·T_N]]$.',
          'Wished denominator: $2·0.8·60 = 96$ and $60^2 = 3600$, so $s^2 + 96·s + 3600$.',
          'Compare before $s$: $1 + 25·V_R = 96·0.04 = 3.84$.',
          'Minus 1: $25·V_R = 2.84$. Divide by 25: $V_R = 0.1136$ V·s/rad.',
          'Compare without $s$: $[[2.84|0.04·T_N]] = 3600$.',
          'Solve: $T_N = 2.84/(0.04·3600) = 2.84/144 = 0.0197$ s.',
          'Other form: $K_i = V_R/T_N = 0.1136/0.01972 = 5.76$ V/rad.',
          'Check: $3.84/0.04 = 96$ and $2.84/(0.04·0.01972) ≈ 3600$. Both fit.',
        ],
      },
      result: {
        de: '$V_R = 0,1136$ V·s/rad, $T_N = 19,7$ ms, $K_i = 5,76$ V/rad',
        en: '$V_R = 0.1136$ V·s/rad, $T_N = 19.7$ ms, $K_i = 5.76$ V/rad',
      },
    }),

    h({ de: 'Warum es trotzdem mehr überschwingt', en: 'Why it still overshoots more' }),
    p({
      de: 'Mit $D = 0,7$ erwartest du 4,6 % Überschwingen. Berechnet man unseren Kreis genau, sind es 11,4 %. Der Koeffizientenvergleich ist trotzdem richtig.',
      en: 'With $D = 0.7$ you expect 4.6 % overshoot. An exact calculation of our loop gives 11.4 %. The comparison of coefficients is still correct.',
    }),
    p({
      de: 'Der Grund steht im Zähler: $s·T_N + 1$. Er wird null bei $s = −1/T_N = −99,4$ 1/s. Diese <b>Nullstelle</b> gibt der Drehzahl am Anfang einen zusätzlichen Schubs.',
      en: 'The reason is in the numerator: $s·T_N + 1$. It becomes zero at $s = −1/T_N = −99.4$ 1/s. This <b>zero</b> (Nullstelle) gives the speed an extra push at the beginning.',
    }),
    p({
      de: 'Stört dich das? Dann wähle $D$ größer, zum Beispiel 1. Bei gleichem $ω_0$ sind es dann noch 4,3 %. Der Preis ist mehr Spannung, denn $V_R$ steigt auf 0,1 V·s/rad.',
      en: 'Does that bother you? Then choose a larger $D$, for example 1. With the same $ω_0$ it is only 4.3 % then. The price is more voltage, because $V_R$ rises to 0.1 V·s/rad.',
    }),

    h({ de: 'Weg 2: das Bode-Diagramm', en: 'Method 2: the Bode plot' }),
    p({
      de: 'Der zweite Weg schaut nur auf den <b>offenen</b> Kreis $L = G_{PI}·G_S$. Wir schicken Sinusschwingungen hindurch. Das <b>Bode-Diagramm</b> zeigt zwei Dinge über der Frequenz $ω$.',
      en: 'The second method only looks at the <b>open</b> loop $L = G_{PI}·G_S$. We send sine waves through it. The <b>Bode plot</b> shows two things over the frequency $ω$.',
    }),
    table({
      head: { de: ['Zeichen', 'Name', 'In Worten', 'Wofür'], en: ['Symbol', 'Name', 'In words', 'Used for'] },
      rows: [
        ['$|L|$', { de: 'Betrag', en: 'Magnitude (Betrag)' }, { de: 'Ausgang durch Eingang; 0 dB heißt: gleich groß, also Faktor 1', en: 'output over input; 0 dB means: equally large, so factor 1' }, { de: 'obere Kurve', en: 'upper curve' }],
        ['$φ$', { de: 'Phase in °', en: 'Phase in °' }, { de: 'wie weit der Ausgang dem Eingang hinterherläuft', en: 'how far the output lags behind the input' }, { de: 'untere Kurve', en: 'lower curve' }],
        ['$ω_c$', { de: 'Durchtrittsfrequenz in rad/s', en: 'Crossover frequency (Durchtrittsfrequenz) in rad/s' }, { de: 'Dort ist $|L| = 1$. Bis hierher kommt der Kreis mit.', en: 'There $|L| = 1$. Up to here the loop can keep up.' }, { de: 'Tempo', en: 'pace' }],
        ['$φ_R$', { de: 'Phasenrand in °', en: 'Phase margin (Phasenrand) in °' }, { de: 'Abstand der Phase zu −180° bei $ω_c$', en: 'distance of the phase from −180° at $ω_c$' }, { de: 'Dämpfung', en: 'damping' }],
      ],
    }),
    p({
      de: 'Warum gerade −180°? Dann kommt das Signal genau umgedreht zurück. Aus dem Abziehen wird ein Aufaddieren, und der Kreis schaukelt sich auf. Der Phasenrand ist also dein Sicherheitsabstand.',
      en: 'Why −180° of all values? Then the signal comes back exactly inverted. Subtracting turns into adding, and the loop builds up oscillations. So the phase margin is your safety distance.',
    }),
    anim(bodeAnim),
    tryIt({
      de: [
        'Erhöhe $V_R$. Die Betragskurve rutscht nach oben und $ω_c$ nach rechts. Die Sprungantwort wird schneller.',
        'Verkleinere $T_N$. Der Phasenrand schrumpft und die Sprungantwort schwingt stärker über.',
        'Stell $V_R = 0,042$ V·s/rad und $T_N = 8$ ms ein. Du liest $ω_c ≈ 100$ rad/s und $φ_R ≈ 60°$ ab.',
      ],
      en: [
        'Increase $V_R$. The magnitude curve slides up and $ω_c$ moves right. The step response gets faster.',
        'Decrease $T_N$. The phase margin shrinks and the step response overshoots more.',
        'Set $V_R = 0.042$ V·s/rad and $T_N = 8$ ms. You read $ω_c ≈ 100$ rad/s and $φ_R ≈ 60°$.',
      ],
    }),
    p({
      de: 'Jetzt drehen wir es um. Du gibst $ω_c$ und $φ_R$ vor und berechnest $T_N$ und $V_R$. Erst kommt die Phase, dann der Betrag.',
      en: 'Now we turn it around. You choose $ω_c$ and $φ_R$ and calculate $T_N$ and $V_R$. The phase comes first, then the magnitude.',
    }),
    formula({ de: '$φ_S = −arctan(ω_c·τ)$ &nbsp; und &nbsp; $φ_{PI} = φ_R − φ_S − 180°$', en: '$φ_S = −arctan(ω_c·τ)$ &nbsp; and &nbsp; $φ_{PI} = φ_R − φ_S − 180°$' }, {
      de: [['φ_S', 'Phase der Strecke bei $ω_c$, in °; immer zwischen −90° und 0°.'], ['φ_{PI}', 'Phase, die der Regler beisteuern muss, in °.'], ['φ_R', 'gewünschter Phasenrand in °.'], ['arctan', 'Umkehrung des Tangens. Stell den Taschenrechner auf Grad (DEG).']],
      en: [['φ_S', 'phase of the plant at $ω_c$, in °; always between −90° and 0°.'], ['φ_{PI}', 'phase the controller must contribute, in °.'], ['φ_R', 'wished phase margin in °.'], ['arctan', 'the inverse of the tangent. Set your calculator to degrees (DEG).']],
    }),
    p({
      de: 'Mit Zahlen für $ω_c = 100$ rad/s: $φ_S = −arctan(2,5381) = −68,5°$. Für $φ_R = 60°$ folgt $φ_{PI} = 60° + 68,5° − 180° = −51,5°$.',
      en: 'With numbers for $ω_c = 100$ rad/s: $φ_S = −arctan(2.5381) = −68.5°$. For $φ_R = 60°$ this gives $φ_{PI} = 60° + 68.5° − 180° = −51.5°$.',
    }),
    p({
      de: 'Woher kommt die zweite Formel? Beide Phasen zusammen sollen $φ_R$ über −180° liegen: $φ_S + φ_{PI} = −180° + φ_R$. Dann nur noch $φ_S$ abziehen.',
      en: 'Where does the second formula come from? Both phases together should lie $φ_R$ above −180°: $φ_S + φ_{PI} = −180° + φ_R$. Then just subtract $φ_S$.',
    }),
    p({
      de: '<b>Prüfen:</b> $φ_{PI}$ muss zwischen −90° und 0° liegen. Ein PI-Regler kann die Phase nur senken. Bei einem positiven Wert musst du $ω_c$ oder $φ_R$ kleiner wählen.',
      en: '<b>Check:</b> $φ_{PI}$ must lie between −90° and 0°. A PI controller can only lower the phase. If the value is positive, choose a smaller $ω_c$ or $φ_R$.',
    }),
    p({
      de: 'Nun $T_N$. Der Zähler $1 + s·T_N$ hebt die Phase um $arctan(ω_c·T_N)$. Das $s$ im Nenner senkt sie um 90°.',
      en: 'Now $T_N$. The numerator $1 + s·T_N$ raises the phase by $arctan(ω_c·T_N)$. The $s$ in the denominator lowers it by 90°.',
    }),
    steps({
      de: [
        'Phase des Reglers: $φ_{PI} = arctan(ω_c·T_N) − 90°$.',
        'Plus 90°: $φ_{PI} + 90° = arctan(ω_c·T_N)$.',
        'Tangens auf beiden Seiten: $tan(φ_{PI} + 90°) = ω_c·T_N$.',
        'Durch $ω_c$ teilen: $T_N = [[tan(φ_{PI} + 90°)|ω_c]]$.',
      ],
      en: [
        'Phase of the controller: $φ_{PI} = arctan(ω_c·T_N) − 90°$.',
        'Plus 90°: $φ_{PI} + 90° = arctan(ω_c·T_N)$.',
        'Tangent on both sides: $tan(φ_{PI} + 90°) = ω_c·T_N$.',
        'Divide by $ω_c$: $T_N = [[tan(φ_{PI} + 90°)|ω_c]]$.',
      ],
    }),
    p({
      de: 'Mit Zahlen: $T_N = tan(38,5°)/100 = 0,795/100 = 0,00795$ s $= 7,95$ ms.',
      en: 'With numbers: $T_N = tan(38.5°)/100 = 0.795/100 = 0.00795$ s $= 7.95$ ms.',
    }),
    p({
      de: 'Zum Schluss $V_R$. Es verschiebt nur den Betrag, nicht die Phase. Wir wählen es so, dass bei $ω_c$ genau $|L| = 1$ gilt. Der Betrag von $1 + j·x$ ist $√(1 + x^2)$.',
      en: 'Finally $V_R$. It only shifts the magnitude, not the phase. We choose it so that exactly $|L| = 1$ holds at $ω_c$. The magnitude of $1 + j·x$ is $√(1 + x^2)$.',
    }),
    steps({
      de: [
        'Betrag des Reglers: $|G_{PI}| = V_R·[[√(1 + (ω_c·T_N)^2)|ω_c·T_N]]$.',
        'Betrag der Strecke: $|G_S| = [[K|√(1 + (ω_c·τ)^2)]]$.',
        'Kurz schreiben: $x = ω_c·T_N$ und $y = ω_c·τ$.',
        'Bedingung $|G_{PI}|·|G_S| = 1$: $V_R·[[√(1 + x^2)|x]]·[[K|√(1 + y^2)]] = 1$.',
        'Mal $x$ und mal $√(1 + y^2)$: $V_R·√(1 + x^2)·K = x·√(1 + y^2)$.',
        'Durch $K$ und durch $√(1 + x^2)$ teilen: $V_R = [[x·√(1 + y^2)|K·√(1 + x^2)]]$.',
      ],
      en: [
        'Magnitude of the controller: $|G_{PI}| = V_R·[[√(1 + (ω_c·T_N)^2)|ω_c·T_N]]$.',
        'Magnitude of the plant: $|G_S| = [[K|√(1 + (ω_c·τ)^2)]]$.',
        'Short names: $x = ω_c·T_N$ and $y = ω_c·τ$.',
        'Condition $|G_{PI}|·|G_S| = 1$: $V_R·[[√(1 + x^2)|x]]·[[K|√(1 + y^2)]] = 1$.',
        'Times $x$ and times $√(1 + y^2)$: $V_R·√(1 + x^2)·K = x·√(1 + y^2)$.',
        'Divide by $K$ and by $√(1 + x^2)$: $V_R = [[x·√(1 + y^2)|K·√(1 + x^2)]]$.',
      ],
    }),
    formula('$V_R = [[ω_c·T_N·√(1 + (ω_c·τ)^2)|K·√(1 + (ω_c·T_N)^2)]]$', {
      de: [['ω_c·T_N', 'der Wert $tan(φ_{PI} + 90°)$ von eben, ohne Einheit.'], ['ω_c·τ', 'dasselbe Produkt wie in $φ_S$, ohne Einheit.'], ['K', 'Motorverstärkung in rad/(V·s).']],
      en: [['ω_c·T_N', 'the value $tan(φ_{PI} + 90°)$ from before, no unit.'], ['ω_c·τ', 'the same product as in $φ_S$, no unit.'], ['K', 'motor gain in rad/(V·s).']],
    }),
    example({
      title: { de: 'Das Bode-Rezept am Stück', en: 'The Bode recipe in one go' },
      given: {
        de: ['$K = 40,609$ rad/(V·s)', '$τ = 0,025381$ s', 'Wunsch: $ω_c = 100$ rad/s', 'Wunsch: $φ_R = 60°$'],
        en: ['$K = 40.609$ rad/(V·s)', '$τ = 0.025381$ s', 'wish: $ω_c = 100$ rad/s', 'wish: $φ_R = 60°$'],
      },
      steps: {
        de: [
          'Phase der Strecke: $φ_S = −arctan(100·0,025381) = −68,5°$.',
          'Phase des Reglers: $φ_{PI} = 60° + 68,5° − 180° = −51,5°$. Erlaubt.',
          'Nachstellzeit: $ω_c·T_N = tan(38,5°) = 0,795$, also $T_N = 7,95$ ms.',
          'Wurzel Strecke: $√(1 + 2,5381^2) = 2,728$.',
          'Wurzel Regler: $√(1 + 0,795^2) = 1,278$.',
          'Verstärkung: $V_R = [[0,795·2,728|40,609·1,278]] = 0,0418$ V·s/rad.',
          'Probe Betrag: $|G_{PI}| = 0,0672$ und $|G_S| = 14,89$. Das Produkt ist 1.',
          'Probe Phase: $−68,5° − 51,5° = −120°$. Bis −180° fehlen 60°. Passt.',
        ],
        en: [
          'Phase of the plant: $φ_S = −arctan(100·0.025381) = −68.5°$.',
          'Phase of the controller: $φ_{PI} = 60° + 68.5° − 180° = −51.5°$. Allowed.',
          'Reset time: $ω_c·T_N = tan(38.5°) = 0.795$, so $T_N = 7.95$ ms.',
          'Root for the plant: $√(1 + 2.5381^2) = 2.728$.',
          'Root for the controller: $√(1 + 0.795^2) = 1.278$.',
          'Gain: $V_R = [[0.795·2.728|40.609·1.278]] = 0.0418$ V·s/rad.',
          'Check the magnitude: $|G_{PI}| = 0.0672$ and $|G_S| = 14.89$. The product is 1.',
          'Check the phase: $−68.5° − 51.5° = −120°$. It is 60° away from −180°. It fits.',
        ],
      },
      result: { de: '$V_R ≈ 0,042$ V·s/rad und $T_N ≈ 8$ ms', en: '$V_R ≈ 0.042$ V·s/rad and $T_N ≈ 8$ ms' },
    }),
    p({
      de: 'Oft sind stattdessen $t_r$ und $M_p$ vorgegeben. Zwei <b>Faustregeln</b> übersetzen sie. Faustregel heißt: gut zum Starten, nicht genau.',
      en: 'Often $t_r$ and $M_p$ are given instead. Two <b>rules of thumb</b> (Faustregeln) translate them. That means: good for a start, not exact.',
    }),
    formula({ de: '$ω_c ≈ [[1,44|t_r]]$ &nbsp; und &nbsp; $φ_R ≈ 69° − 106°·M_p$', en: '$ω_c ≈ [[1.44|t_r]]$ &nbsp; and &nbsp; $φ_R ≈ 69° − 106°·M_p$' }, {
      de: [['t_r', 'gewünschte Anstiegszeit in s. Kürzer heißt: höheres $ω_c$.'], ['M_p', 'gewünschtes Überschwingen als Zahl: 10 % sind 0,1. Weniger heißt: größeres $φ_R$.'], ['1,44', 'Erfahrungswert, ohne Einheit.'], ['69°, 106°', 'Erfahrungswerte in Grad.']],
      en: [['t_r', 'wished rise time in s. Shorter means: higher $ω_c$.'], ['M_p', 'wished overshoot as a number: 10 % is 0.1. Less means: larger $φ_R$.'], ['1.44', 'empirical value, no unit.'], ['69°, 106°', 'empirical values in degrees.']],
    }),
    p({
      de: 'Mit Zahlen: $t_r = 15$ ms gibt $ω_c ≈ 1,44/0,015 = 96$ rad/s. Mit $M_p = 0,1$ folgt $φ_R ≈ 69° − 10,6° = 58,4°$.',
      en: 'With numbers: $t_r = 15$ ms gives $ω_c ≈ 1.44/0.015 = 96$ rad/s. With $M_p = 0.1$ this gives $φ_R ≈ 69° − 10.6° = 58.4°$.',
    }),
    p({
      de: 'Wie gut sind die Regeln? Unser Entwurf mit 100 rad/s und 60° hat $t_r = 14,1$ ms; die Regel sagt 14,4 ms. Er schwingt aber 15,7 % über statt 8,5 %. Schuld ist wieder die Nullstelle.',
      en: 'How good are the rules? Our design with 100 rad/s and 60° has $t_r = 14.1$ ms; the rule says 14.4 ms. But it overshoots by 15.7 % instead of 8.5 %. The zero is to blame again.',
    }),
    p({
      de: 'Darum prüft man am Ende die Sprungantwort. Zu viel Überschwingen? Dann $φ_R$ vergrößern. Zu langsam? Dann $ω_c$ erhöhen.',
      en: 'That is why you check the step response at the end. Too much overshoot? Then increase $φ_R$. Too slow? Then raise $ω_c$.',
    }),

    h({ de: 'Die Wirklichkeit hat Grenzen', en: 'Reality has limits' }),
    p({
      de: 'Der Steller liefert höchstens 12 V. An dieser Grenze könnte der I-Anteil trotzdem weiter sammeln. Später müsste er das alles wieder abbauen, und die Drehzahl schösse weit über das Ziel.',
      en: 'The driver delivers 12 V at most. At this limit the integral part could still keep collecting. Later it would have to undo all of that, and the speed would shoot far past the target.',
    }),
    p({
      de: 'Darum hält man den I-Anteil an, solange die Spannung an der Grenze ist. Dieser Schutz heißt <b>Anti-Windup</b>. In der Animation oben ist er eingebaut.',
      en: 'That is why the integral part is stopped while the voltage is at the limit. This protection is called <b>anti-windup</b>. It is built into the animation above.',
    }),
    note({
      de: [
        'P allein lässt einen Rest: $e(∞)/ω_{soll} = 1/(1 + V_R·K)$. Der I-Anteil macht ihn zu null.',
        'Koeffizientenvergleich: Kreis schließen, Nenner ordnen, mit $s^2 + 2·D·ω_0·s + ω_0^2$ vergleichen. Erst $V_R$, dann $T_N$.',
        'Bode: $ω_c$ steht für das Tempo, $φ_R$ für die Dämpfung. Erst die Phase ($T_N$), dann der Betrag ($V_R$).',
      ],
      en: [
        'P alone leaves a remainder: $e(∞)/ω_{soll} = 1/(1 + V_R·K)$. The integral part makes it zero.',
        'Comparing coefficients: close the loop, sort the denominator, compare with $s^2 + 2·D·ω_0·s + ω_0^2$. First $V_R$, then $T_N$.',
        'Bode: $ω_c$ stands for the pace, $φ_R$ for the damping. First the phase ($T_N$), then the magnitude ($V_R$).',
      ],
    }),
    quiz([
      {
        q: {
          de: 'Ein P-Regler mit $V_R = 0,1$ V·s/rad regelt unseren Motor ($K = 40,6$ rad/(V·s)). Wie viel Prozent des Sollwerts fehlen am Ende?',
          en: 'A P controller with $V_R = 0.1$ V·s/rad controls our motor ($K = 40.6$ rad/(V·s)). How many percent of the setpoint are missing in the end?',
        },
        answer: 19.8, unit: '%', decimals: 1,
        why: { de: '$1/(1 + 0,1·40,6) = 1/5,06 = 0,198$.', en: '$1/(1 + 0.1·40.6) = 1/5.06 = 0.198$.' },
      },
      {
        q: {
          de: 'Koeffizientenvergleich: $K = 20$ rad/(V·s), $τ = 50$ ms, Wunsch $D = 0,7$ und $ω_0 = 40$ rad/s. Wie groß ist $V_R$?',
          en: 'Comparing coefficients: $K = 20$ rad/(V·s), $τ = 50$ ms, wish $D = 0.7$ and $ω_0 = 40$ rad/s. How large is $V_R$?',
        },
        answer: 0.09, unit: 'V·s/rad', decimals: 2,
        why: {
          de: '$2·0,7·40·0,05 = 2,8$. Minus 1 ergibt 1,8. Durch 20 sind das 0,09. Dazu gehört $T_N = 1,8/(0,05·1600) = 22,5$ ms.',
          en: '$2·0.7·40·0.05 = 2.8$. Minus 1 gives 1.8. Divided by 20 that is 0.09. The matching $T_N$ is $1.8/(0.05·1600) = 22.5$ ms.',
        },
      },
      {
        q: {
          de: 'Das Bode-Rezept liefert $φ_{PI} = −45°$ bei $ω_c = 100$ rad/s. Wie groß ist $T_N$?',
          en: 'The Bode recipe gives $φ_{PI} = −45°$ at $ω_c = 100$ rad/s. How large is $T_N$?',
        },
        answer: 10, unit: 'ms', decimals: 0,
        why: { de: '$T_N = tan(−45° + 90°)/ω_c = tan(45°)/100 = 1/100$ s.', en: '$T_N = tan(−45° + 90°)/ω_c = tan(45°)/100 = 1/100$ s.' },
      },
      {
        q: { de: 'Die Sprungantwort schwingt zu stark über. Was hilft?', en: 'The step response overshoots too much. What helps?' },
        options: {
          de: ['den Phasenrand vergrößern', 'die Nachstellzeit $T_N$ verkleinern', 'den Phasenrand verkleinern'],
          en: ['increase the phase margin', 'decrease the reset time $T_N$', 'decrease the phase margin'],
        },
        correct: 0,
        why: {
          de: 'Mehr Phasenrand bedeutet mehr Dämpfung. Ein kleineres $T_N$ macht den I-Anteil stärker und den Phasenrand kleiner.',
          en: 'More phase margin means more damping. A smaller $T_N$ makes the integral part stronger and the phase margin smaller.',
        },
      },
    ]),
  ],
};
