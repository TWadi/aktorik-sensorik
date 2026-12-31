// S10 — The signal chain: amplifier, low-pass filter, sampling, quantisation, converter types.

import { h, p, anim, formula, tryIt, note, steps, example, quiz, table } from '../core/dsl.js';
import {
  invertingGain, nonInvertingGain, limitedOut, minusInput, lowpassGain, lowpassTone, toneSum, toneRms, toDb,
  signedAlias, aliasFrequency, samplingVerdict, lsb, quantize, codeVoltage, toBinary, sarSteps,
} from '../physics/signalchain.js';

const TAU = 2 * Math.PI;

/** Slider that walks through a list of round values (used as a logarithmic slider). */
function listSlider(st, { label, list, value, fmt }) {
  const s = st.slider({ label, min: 0, max: list.length - 1, step: 1, value: list.indexOf(value), fmt: (k) => fmt(list[k]) });
  return { get value() { return list[s.value]; } };
}

// ------------------------------------------------------------------ animation 1: amplify and filter
const SENSOR_MV = 2.5; // mV, amplitude of the clean sensor signal
const NOISE = [ // mV, Hz, rad: fixed tones that together look like noise
  { a: 0.5, f: 1130, ph: 0.4 }, { a: 0.45, f: 1790, ph: 2.1 }, { a: 0.4, f: 2410, ph: 4.4 }, { a: 0.35, f: 3070, ph: 1.3 },
];
const GAINS = [10, 20, 50, 100, 200, 500, 1000];
const CUTOFFS = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000]; // Hz
const FILTER_SPAN = 0.02; // s shown in the plots
const FILTER_SLOW = 1e-3; // signal seconds per real second
const FILTER_POINTS = 500;

// y  16..56  five station boxes, 126 wide, gap 24, x 17..743 (the first three belong to this picture)
// y  92..192 plot 1: sensor in mV, x 62..740 (title and legend y 84, tick labels y 207)
// y 276..386 plot 2: output in V, x 62..740 (title and legend y 268, tick labels y 401, time title y 417)
const STATIONS = [
  { de: 'Sensor', en: 'Sensor' }, { de: 'Verstärker', en: 'Amplifier' }, { de: 'Tiefpass', en: 'Low-pass' },
  { de: 'Abtasten', en: 'Sampling' }, { de: 'Wandler', en: 'Converter' },
];

function drawStations(st, details) {
  const { D, C, t } = st;
  STATIONS.forEach((name, k) => {
    const x = 17 + k * 150, active = k < details.length;
    const col = active ? C.ink : C.faint;
    D.rect(x, 16, 126, 40, { fill: C.panel, stroke: col, lw: active ? 2 : 1.4, r: 4 });
    D.text(t(name), x + 63, 33, { size: 13, bold: true, align: 'center', col: active ? C.ink : C.dim });
    D.text(active ? details[k] : t({ de: 'kommt später', en: 'comes later' }), x + 63, 49, { size: 12, align: 'center', col: C.dim });
    if (k < STATIONS.length - 1) D.arrow(x + 127, 36, x + 149, 36, col, 2);
  });
}

const filterAnim = {
  id: 's10-filter',
  title: { de: 'Klein und verrauscht, dann groß und sauber', en: 'Small and noisy, then large and clean' },
  hint: {
    de: 'Zeitlupe, 1000-mal langsamer. Das Rauschen besteht hier aus vier festen hohen Tönen zwischen 1,1 und 3,1 kHz. Oben sind es Millivolt, unten Volt.',
    en: 'Slow motion, 1000 times slower. The noise here consists of four fixed high tones between 1.1 and 3.1 kHz. The upper plot shows millivolts, the lower one volts.',
  },
  height: 436,
  build(st) {
    const { D, C, t } = st;
    const gS = listSlider(st, { label: { de: 'Verstärkung', en: 'Gain' }, list: GAINS, value: 1000, fmt: (v) => `× ${v}` });
    const cS = listSlider(st, { label: { de: 'Grenzfrequenz $f_c$', en: 'Cut-off frequency $f_c$' }, list: CUTOFFS, value: 500, fmt: (v) => st.si(v, 'Hz') });
    const fS = st.slider({ label: { de: 'Signalfrequenz $f$', en: 'Signal frequency $f$' }, min: 50, max: 500, step: 10, value: 50, unit: 'Hz' });
    let now = 0;

    st.loop((dt) => {
      now += dt * FILTER_SLOW;
      const gain = gS.value, fc = cS.value, f = fS.value;
      const signal = { a: SENSOR_MV, f, ph: 0 };
      const input = [signal, ...NOISE];
      const output = input.map((tone) => lowpassTone(tone, fc));
      const x0 = now - FILTER_SPAN;
      const times = Array.from({ length: FILTER_POINTS + 1 }, (_, k) => x0 + (FILTER_SPAN * k) / FILTER_POINTS);
      const raw = times.map((x) => [x, toneSum(input, x)]);
      const volts = gain / 1000; // mV at the sensor -> V at the output
      const xt = [-20, -15, -10, -5, 0].map((ms) => now + ms / 1000);

      D.clear();
      drawStations(st, [`${st.num(SENSOR_MV)} mV`, `× ${gain}`, `f_c = ${st.si(fc, 'Hz')}`]);

      const m1 = D.map({ x: 62, y: 92, w: 678, h: 100, x0, x1: now, y0: -5, y1: 5 });
      D.axes(m1, { xt, yt: [-5, 0, 5], xf: () => '', yf: (v) => st.fix(v, 0), yl: t({ de: 'Sensor, Spannung in mV', en: 'Sensor, voltage in mV' }) });
      D.legend([[t({ de: 'mit Rauschen', en: 'with noise' }), C.U], [t({ de: 'reines Signal', en: 'clean signal' }), C.ink]], 500, 84);
      D.series(m1, raw, C.U, 1.6);
      D.series(m1, times.map((x) => [x, toneSum([signal], x)]), C.ink, 1.8, [6, 4]);

      const m2 = D.map({ x: 62, y: 276, w: 678, h: 110, x0, x1: now, y0: -5, y1: 5 });
      D.axes(m2, { xt, yt: [-5, 0, 5], xf: (v) => st.fix((v - now) * 1000, 0), yf: (v) => st.fix(v, 0), yl: t({ de: 'Ausgang, Spannung in V', en: 'Output, voltage in V' }), xl: t({ de: 'Zeit in ms (0 = jetzt)', en: 'time in ms (0 = now)' }) });
      D.legend([[t({ de: 'nur verstärkt', en: 'only amplified' }), C.faint], [t({ de: 'verstärkt und gefiltert', en: 'amplified and filtered' }), C.U]], 430, 268);
      D.series(m2, raw.map(([x, v]) => [x, v * volts]), C.faint, 1.4);
      D.series(m2, times.map((x) => [x, toneSum(output, x) * volts]), C.U, 2.6);

      const ratio = (tone, noise) => (tone.a / Math.SQRT2) / toneRms(noise);
      const passed = lowpassGain(f, fc);
      st.readout(`<span class="U">${t({ de: 'Signal am Ausgang', en: 'Signal at the output' })}: <b>${st.si((SENSOR_MV / 1000) * gain * passed, 'V')}</b></span> &nbsp;·&nbsp; ${t({ de: 'Filter lässt vom Signal durch', en: 'filter passes of the signal' })}: <b>${st.fix(passed * 100, 0)} %</b> (${st.fix(toDb(passed), 1)} dB) &nbsp;·&nbsp; ${t({ de: 'Signal zu Rauschen', en: 'signal to noise' })}: ${t({ de: 'vorher', en: 'before' })} ${st.fix(ratio(signal, NOISE), 1)}, ${t({ de: 'nachher', en: 'after' })} <b>${st.fix(ratio(output[0], output.slice(1)), 1)}</b>`);
    });
  },
};

// ------------------------------------------------------------------ animation 2: op-amp with two resistors
const R_LIST = [1, 2, 5, 10, 20, 50, 100]; // kΩ
const U_SUPPLY = 12; // V, the output cannot go beyond this
const I_FULL = 1e-3; // A, current at which the dots reach full speed

// left   16..430: headers y 32 and y 54 · op-amp tip (330, 210), size 90: "−" at (240, 187.5), "+" at (240, 232.5)
//                 feedback loop y 110 from x 205 to x 375, label y 92, current label (290, 142)
//                 outer resistor y 187.5, label y 168 · value at the minus input right-aligned (198, 207)
//                 inverting: U_e arrow x 40 (y 200..288) · non-inverting: ground of R_g x 60, U_e arrow x 100 (y 244..312)
//                 output arrow x 410 (y 222..288) · rules y 358 and y 380
// right 480..740: plot x 516..740, y 60..280 (title y 52, axis title y 311) · gain text y 346 and y 368
const NODE = [205, 187.5];

function drawOpampCircuit(st, s) {
  const { D, C, t } = st;
  const kOhm = (r) => `${r} kΩ`;
  D.wire([NODE, [205, 110]]);
  D.resistor(205, 110, 375, 110);
  D.wire([[375, 110], [375, 210]]);
  D.wire([[330, 210], [410, 210]]);
  D.wire([NODE, [242, 187.5]]);
  if (s.inverting) {
    D.wire([[40, 187.5], [80, 187.5]]);
    D.resistor(80, 187.5, 190, 187.5);
    D.wire([[190, 187.5], NODE]);
    D.wire([[242, 232.5], [215, 232.5], [215, 264]]);
    D.gnd(215, 264);
  } else {
    D.wire([[60, 187.5], [80, 187.5]]);
    D.resistor(80, 187.5, 190, 187.5);
    D.wire([[190, 187.5], NODE]);
    D.gnd(60, 187.5);
    D.wire([[100, 232.5], [242, 232.5]]);
  }
  const path = [[375, 210], [375, 110], [205, 110], NODE, [s.inverting ? 40 : 60, 187.5]];
  D.flow(s.inverting ? [...path].reverse() : path, s.phase, { col: C.i, r: 3.2, gap: 25 });
  D.opamp(330, 210, 90);
  D.node(...NODE);
  D.node(375, 210);
  D.text(`${s.inverting ? 'R_2' : 'R_f'} = ${kOhm(s.feedback)}`, 290, 92, { size: 14, bold: true, align: 'center' });
  D.text(`${s.inverting ? 'R_1' : 'R_g'} = ${kOhm(s.outer)}`, 135, 168, { size: 14, bold: true, align: 'center' });
  D.text(`I = ${st.si(Math.abs(s.I), 'A')}`, 290, 142, { size: 13, bold: true, align: 'center', col: C.i });
  D.text(`${st.fix(s.Um, 2)} V`, 198, 207, { size: 12.5, bold: true, align: 'right', col: C.U });

  const [ex, ey] = s.inverting ? [40, 187.5] : [100, 232.5];
  const eEnd = s.inverting ? 288 : 312;
  D.circle(ex, ey, 4, { fill: C.panel, stroke: C.ink, lw: 2 });
  D.arrow(ex, ey + 12, ex, eEnd, C.U, 2);
  D.gnd(ex, eEnd + 4);
  D.text('U_e', ex + 12, eEnd - 40, { size: 14, bold: true, col: C.U });
  D.text(`${st.fix(s.Ue, 2)} V`, ex + 12, eEnd - 22, { size: 13 });
  D.circle(410, 210, 4, { fill: C.panel, stroke: C.ink, lw: 2 });
  D.arrow(410, 222, 410, 288, C.U, 2);
  D.gnd(410, 292);
  D.text('U_a', 398, 250, { size: 14, bold: true, align: 'right', col: C.U });
  D.text(`${st.fix(s.Ua, 2)} V`, 398, 268, { size: 13, align: 'right' });
  const rule = s.clipped
    ? [t({ de: 'Am Anschlag: Der Ausgang kann nicht weiter.', en: 'At the limit: the output cannot go any further.' }), t({ de: 'Regel 2 gilt jetzt nicht mehr.', en: 'Rule 2 no longer holds now.' })]
    : [t({ de: 'Regel 1: In „−“ und „+“ fließt kein Strom.', en: 'Rule 1: no current flows into “−” and “+”.' }), t({ de: 'Regel 2: „−“ und „+“ haben die gleiche Spannung.', en: 'Rule 2: “−” and “+” have the same voltage.' })];
  D.text(rule[0], 24, 358, { size: 13, bold: s.clipped, col: s.clipped ? C.bad : C.ink });
  D.text(rule[1], 24, 380, { size: 13, bold: s.clipped, col: s.clipped ? C.bad : C.ink });
}

const opampAnim = {
  id: 's10-opamp',
  title: { de: 'Zwei Widerstände legen die Verstärkung fest', en: 'Two resistors set the gain' },
  hint: {
    de: 'Die Punkte zeigen den Strom durch beide Widerstände. Schnelle Punkte bedeuten viel Strom. Der Ausgang ist auf ±12 V begrenzt. Die Zahl neben dem Knoten ist die Spannung am Minus-Eingang.',
    en: 'The dots show the current through both resistors. Fast dots mean a large current. The output is limited to ±12 V. The number next to the node is the voltage at the minus input.',
  },
  height: 400,
  build(st) {
    const { D, C, t } = st;
    const modeS = st.select({
      label: { de: 'Schaltung', en: 'Circuit' }, value: 'inv',
      options: [{ v: 'inv', label: { de: 'invertierend', en: 'inverting' } }, { v: 'non', label: { de: 'nicht invertierend', en: 'non-inverting' } }],
    });
    const uS = st.slider({ label: { de: 'Eingang $U_e$', en: 'Input $U_e$' }, min: -1, max: 1, step: 0.05, value: 0.5, unit: 'V' });
    const kOhm = (v) => `${v} kΩ`;
    const oS = listSlider(st, { label: { de: 'Vorderer Widerstand $R_1$ oder $R_g$', en: 'Front resistor $R_1$ or $R_g$' }, list: R_LIST, value: 10, fmt: kOhm });
    const fS = listSlider(st, { label: { de: 'Rückkopplung $R_2$ oder $R_f$', en: 'Feedback $R_2$ or $R_f$' }, list: R_LIST, value: 100, fmt: kOhm });
    let phase = 0;

    st.loop((dt) => {
      const inverting = modeS.value === 'inv';
      const outer = oS.value, feedback = fS.value, Ue = uS.value;
      const gain = inverting ? invertingGain(outer, feedback) : nonInvertingGain(feedback, outer);
      const Ua = limitedOut(gain * Ue, U_SUPPLY);
      const clipped = Math.abs(gain * Ue) > U_SUPPLY * 1.0001;
      const Um = minusInput(inverting ? Ue : 0, Ua, outer, feedback);
      const I = (inverting ? Ue - Um : Um) / (outer * 1000);
      phase += Math.sign(I) * Math.sqrt(Math.min(1, Math.abs(I) / I_FULL)) * 70 * dt;

      D.clear();
      D.text(inverting ? t({ de: 'Invertierend: Das Vorzeichen dreht sich um', en: 'Inverting: the sign flips' }) : t({ de: 'Nicht invertierend: Das Vorzeichen bleibt', en: 'Non-inverting: the sign stays' }), 24, 32, { size: 14, bold: true });
      D.text(inverting ? t({ de: 'Das Signal kommt über R_1 herein.', en: 'The signal enters through R_1.' }) : t({ de: 'Das Signal geht direkt auf „+“.', en: 'The signal goes straight to “+”.' }), 24, 54, { size: 13, col: C.dim });
      drawOpampCircuit(st, { inverting, outer, feedback, Ue, Ua, Um, I, clipped, phase });

      const m = D.map({ x: 516, y: 60, w: 224, h: 220, x0: -1, x1: 1, y0: -15, y1: 15 });
      D.axes(m, { xt: [-1, -0.5, 0, 0.5, 1], yt: [-10, -5, 0, 5, 10], xf: (v) => st.num(v), yf: (v) => st.fix(v, 0), xl: t({ de: 'Eingang U_e in V', en: 'input U_e in V' }), yl: t({ de: 'Ausgang U_a in V', en: 'output U_a in V' }) });
      D.hline(m, U_SUPPLY, C.bad);
      D.text(t({ de: 'Grenze', en: 'limit' }), m.X(0), m.Y(U_SUPPLY) - 10, { size: 12, align: 'center', col: C.bad });
      D.hline(m, -U_SUPPLY, C.bad);
      D.curve(m, (u) => limitedOut(gain * u, U_SUPPLY), -1, 1, C.U, 2.6);
      D.dot(m, Ue, Ua, C.ink, 6);
      const ratio = inverting ? `−R_2/R_1 = −${feedback}/${outer}` : `1 + R_f/R_g = 1 + ${feedback}/${outer}`;
      D.text(t({ de: 'Verstärkung', en: 'Gain' }), 516, 346, { size: 13, col: C.dim });
      D.text(`${ratio} = ${st.num(gain, 4)}`, 516, 370, { size: 14, bold: true });

      st.readout(`${t({ de: 'Verstärkung', en: 'Gain' })} = <b>${st.num(gain, 4)}</b> &nbsp;·&nbsp; <span class="U">$U_a$ = ${st.num(gain, 4)} · ${Ue < 0 ? `(${st.fix(Ue, 2)})` : st.fix(Ue, 2)} V = <b>${st.fix(gain * Ue, 2)} V</b></span>${clipped ? ` → <b>${t({ de: 'begrenzt auf', en: 'limited to' })} ${st.fix(Ua, 0)} V</b>` : ''} &nbsp;·&nbsp; <span class="i">$I$ = <b>${st.si(Math.abs(I), 'A')}</b></span>`);
    });
  },
};

// ------------------------------------------------------------------ animation 3: sampling and quantisation
const U_REF = 5; // V
const WAVE = { mid: 2.5, a: 1.8, ph: 0.6 }; // V, V, rad (1.8 V keeps even 2 bits inside the range)
const WINDOWS = [0.02, 0.05, 0.1]; // s
const SCROLL_TIME = 20; // real seconds until the picture has moved by one window
const WAVE_POINTS = 600;

// y 28 verdict (x 24) · plot 1 x 62..740, y 62..250 (title y 54, legend x 300 y 54, tick labels y 265)
// plot 2 x 62..740, y 332..402 (title y 324, tick labels y 417, time title y 433)
const wave = (f, x) => WAVE.mid + WAVE.a * Math.sin(TAU * f * x + WAVE.ph);

function samplingText(st, f, fs) {
  const { t } = st;
  const verdict = samplingVerdict(f, fs);
  const seen = aliasFrequency(f, fs);
  if (verdict === 'ok') return t({ de: `Gut: ${fs} Hz ist mehr als das Doppelte von ${f} Hz.`, en: `Good: ${fs} Hz is more than twice ${f} Hz.` });
  if (verdict === 'edge') return t({ de: `Grenzfall: ${fs} Hz ist genau das Doppelte von ${f} Hz. Das reicht nicht.`, en: `Borderline: ${fs} Hz is exactly twice ${f} Hz. That is not enough.` });
  if (seen === 0) return t({ de: `Zu langsam: ${f} Hz sieht aus wie eine Gleichspannung.`, en: `Too slow: ${f} Hz looks like a constant voltage.` });
  return t({ de: `Zu langsam: ${f} Hz sieht aus wie ${st.num(seen)} Hz.`, en: `Too slow: ${f} Hz looks like ${st.num(seen)} Hz.` });
}

/** All samples whose hold time touches the window: [time, sampled voltage, held voltage]. */
function takeSamples(f, fs, bits, x0, x1) {
  const first = Math.floor(x0 * fs), last = Math.floor(x1 * fs);
  return Array.from({ length: last - first + 1 }, (_, k) => {
    const x = (first + k) / fs, u = wave(f, x);
    return [x, u, codeVoltage(quantize(u, U_REF, bits), U_REF, bits)];
  });
}

const samplingAnim = {
  id: 's10-sampling',
  title: { de: 'Aus der Kurve wird eine Treppe', en: 'The curve becomes a staircase' },
  hint: {
    de: 'Zeitlupe. Der gezeigte Zeitraum schaltet je nach Frequenz zwischen 20, 50 und 100 ms um. Der Wandler arbeitet von 0 bis 5 V. Rot erscheint nur, wenn zu langsam abgetastet wird.',
    en: 'Slow motion. The time span switches between 20, 50 and 100 ms, depending on the frequency. The converter works from 0 to 5 V. Red only appears when the sampling is too slow.',
  },
  height: 450,
  build(st) {
    const { D, C, t } = st;
    const fS = st.slider({ label: { de: 'Signalfrequenz $f$', en: 'Signal frequency $f$' }, min: 10, max: 1000, step: 10, value: 100, unit: 'Hz' });
    const sS = st.slider({ label: { de: 'Abtastrate $f_s$', en: 'Sampling rate $f_s$' }, min: 100, max: 2000, step: 100, value: 1000, unit: 'Hz' });
    const bS = st.slider({ label: { de: 'Auflösung', en: 'Resolution' }, min: 2, max: 8, step: 1, value: 4, unit: 'bit' });
    let scroll = 0; // in windows

    st.loop((dt) => {
      const f = fS.value, fs = sS.value, bits = bS.value;
      const need = Math.max(2 / f, 5 / fs);
      const span = WINDOWS.find((w) => w >= need * 0.999) || WINDOWS[WINDOWS.length - 1];
      scroll += dt / SCROLL_TIME;
      const x1 = scroll * span, x0 = x1 - span;
      const samples = takeSamples(f, fs, bits, x0, x1);
      const visible = samples.filter(([x]) => x >= x0);
      const few = samples.length <= 60;
      const step = lsb(U_REF, bits);
      const bad = samplingVerdict(f, fs) !== 'ok';
      const xt = [-1, -0.8, -0.6, -0.4, -0.2, 0].map((k) => x1 + k * span);

      D.clear();
      D.text(samplingText(st, f, fs), 24, 28, { size: 16, bold: true, col: bad ? C.bad : C.ink });
      const m1 = D.map({ x: 62, y: 62, w: 678, h: 188, x0, x1, y0: 0, y1: U_REF });
      D.axes(m1, { xt, yt: [0, 1, 2, 3, 4, 5], xf: () => '', yf: (v) => String(v), yl: t({ de: 'Spannung in V', en: 'voltage in V' }) });
      const items = [[t({ de: 'Signal', en: 'signal' }), C.U], [t({ de: 'gehaltener Wert', en: 'held value' }), C.ink]];
      D.legend(bad ? [...items, [t({ de: 'Scheinsignal', en: 'alias' }), C.bad]] : items, 300, 54);
      D.series(m1, Array.from({ length: WAVE_POINTS + 1 }, (_, k) => { const x = x0 + (span * k) / WAVE_POINTS; return [x, wave(f, x)]; }), C.U, 1.8);
      D.series(m1, samples.flatMap(([x, , held], k) => [[x, held], [k + 1 < samples.length ? samples[k + 1][0] : x1, held]]), C.ink, 1.8);
      if (bad) D.curve(m1, (x) => wave(signedAlias(f, fs), x), x0, x1, C.bad, 2.6);
      if (few) visible.forEach(([x, u]) => D.dot(m1, x, u, C.ink, 3.4));

      const half = step * 500; // half a step in mV
      const m2 = D.map({ x: 62, y: 332, w: 678, h: 70, x0, x1, y0: -1.25 * half, y1: 1.25 * half });
      D.axes(m2, { xt, yt: [-half, 0, half], xf: (v) => st.fix((v - x1) * 1000, 0), yf: (v) => st.num(v), yl: t({ de: 'Quantisierungsfehler in mV (Stufe minus Signal)', en: 'quantisation error in mV (step minus signal)' }), xl: t({ de: 'Zeit in ms (0 = jetzt)', en: 'time in ms (0 = now)' }) });
      visible.forEach(([x, u, held]) => {
        D.line(m2.X(x), m2.Y(0), m2.X(x), m2.Y((held - u) * 1000), C.U, 2);
        if (few) D.dot(m2, x, (held - u) * 1000, C.U, 2.6);
      });

      st.readout(`$f_s/2$ = <b>${st.num(fs / 2)} Hz</b> &nbsp;·&nbsp; ${t({ de: 'gesehene Frequenz', en: 'frequency seen' })}: <b>${st.num(aliasFrequency(f, fs))} Hz</b> &nbsp;·&nbsp; ${2 ** bits} ${t({ de: 'Stufen', en: 'steps' })} &nbsp;·&nbsp; <span class="U">$U_{LSB}$ = <b>${st.si(step, 'V')}</b></span> &nbsp;·&nbsp; ${t({ de: 'Fehler höchstens', en: 'error at most' })} ±${st.si(step / 2, 'V')}`);
    });
  },
};

// ------------------------------------------------------------------ animation 4: successive approximation
const SAR_BITS = 6;
const SAR_PACE = 0.5; // s per half step (place the weight, then decide)
const SAR_HOLD = 4; // s the finished result stays before the next automatic run

// left   16..492: plot x 62..442, y 56..346 (title y 48, tick labels y 361, axis title y 377)
//                 input label x 448..492 beside the line · legend y 410
// right 502..738: headline y 40 · six bit boxes 36 wide, gap 4, y 56..96 · bit values y 114
//                 comparison y 150, 174, 198 · sum y 236 · result box y 260..346
function drawSarPlot(st, U, list, micro) {
  const { D, C, t } = st;
  const m = D.map({ x: 62, y: 56, w: 380, h: 290, x0: 0.5, x1: SAR_BITS + 0.5, y0: 0, y1: 5.4 });
  D.axes(m, { xt: list.map((s) => s.k), yt: [0, 1, 2, 3, 4, 5], xf: (v) => String(v), yf: (v) => String(v), xl: t({ de: 'Schritt', en: 'step' }), yl: t({ de: 'Spannung in V', en: 'voltage in V' }) });
  list.forEach((s, j) => {
    if (micro < 2 * j + 1) return;
    const pending = micro === 2 * j + 1;
    const l = m.X(s.k - 0.5) + 3, r = m.X(s.k + 0.5) - 3;
    D.rect(l, m.Y(s.hi), r - l, m.Y(s.lo) - m.Y(s.hi), { fill: pending ? C.hi : C.shade });
    D.line(l, m.Y(s.trial), r, m.Y(s.trial), pending ? C.ink : s.keep ? C.ok : C.bad, 4);
  });
  D.line(m.x, m.Y(U), m.x + m.w, m.Y(U), C.U, 2.4);
  const ly = Math.min(334, Math.max(72, m.Y(U)));
  D.text('U_e', 448, ly - 4, { size: 14, bold: true, col: C.U });
  D.text(`${st.fix(U, 2)} V`, 448, ly + 13, { size: 12.5 });
  D.legend([[t({ de: 'wird geprüft', en: 'being tested' }), C.ink], [t({ de: 'bleibt liegen (1)', en: 'stays on (1)' }), C.ok], [t({ de: 'kommt weg (0)', en: 'taken off (0)' }), C.bad]], 62, 410);
}

function drawSarBits(st, U, list, micro) {
  const { D, C, t } = st;
  const done = Math.floor(micro / 2); // decided steps
  const pending = micro % 2 === 1;
  const current = list[Math.max(0, Math.ceil(micro / 2) - 1)];
  const finished = done === SAR_BITS;
  D.text(finished ? t({ de: 'Fertig nach 6 Schritten', en: 'Done after 6 steps' }) : micro === 0 ? t({ de: 'Die Waage ist leer', en: 'The scale is empty' }) : t({ de: `Schritt ${current.k} von 6`, en: `Step ${current.k} of 6` }), 502, 40, { size: 15, bold: true });
  list.forEach((s, j) => {
    const x = 502 + j * 40;
    const testing = pending && j === done;
    D.rect(x, 56, 36, 40, { fill: testing ? C.hi : C.panel, stroke: C.ink, lw: 2, r: 3 });
    const text = j < done ? (s.keep ? '1' : '0') : testing ? '?' : '';
    if (text) D.text(text, x + 18, 76, { size: 20, bold: true, align: 'center', base: 'middle' });
    D.text(String(2 ** (SAR_BITS - s.k)), x + 18, 114, { size: 12, align: 'center', col: C.dim });
  });
  const code = done > 0 ? list[done - 1].code : 0;
  if (micro > 0) {
    D.text(pending ? t({ de: `Lege ${st.fix(current.weight, 3)} V dazu.`, en: `Add ${st.fix(current.weight, 3)} V.` }) : t({ de: 'Vergleich fertig:', en: 'Comparison done:' }), 502, 150, { size: 13 });
    D.text(`${st.fix(U, 2)} V ${pending ? '≥' : current.keep ? '≥' : '<'} ${st.fix(current.trial, 3)} V${pending ? ' ?' : ''}`, 502, 174, { size: 15, bold: true });
    if (!pending) D.text(current.keep ? t({ de: 'Es passt. Das Bit bleibt 1.', en: 'It fits. The bit stays 1.' }) : t({ de: 'Zu viel. Das Bit wird 0.', en: 'Too much. The bit becomes 0.' }), 502, 198, { size: 13, bold: true, col: current.keep ? C.ok : C.bad });
  }
  D.text(t({ de: `Bisher sicher: ${st.fix(codeVoltage(code, U_REF, SAR_BITS), 3)} V`, en: `Certain so far: ${st.fix(codeVoltage(code, U_REF, SAR_BITS), 3)} V` }), 502, 236, { size: 13 });
  D.rect(502, 260, 236, 86, { fill: C.panel, stroke: C.faint, lw: 1, r: 4 });
  D.text(t({ de: 'Ergebnis', en: 'Result' }), 516, 282, { size: 13, col: C.dim });
  if (finished) {
    D.text(t({ de: `Zahl ${code}`, en: `Number ${code}` }), 516, 306, { size: 18, bold: true });
    D.text(`${code} · 5/64 V = ${st.fix(codeVoltage(code, U_REF, SAR_BITS), 3)} V`, 516, 330, { size: 13 });
  } else D.text(t({ de: 'noch offen', en: 'still open' }), 516, 306, { size: 14, col: C.dim });
}

const sarAnim = {
  id: 's10-sar',
  title: { de: 'Der Wandler wiegt die Spannung', en: 'The converter weighs the voltage' },
  hint: {
    de: '6 bit und 5 V. Jeder Schritt hat zwei Teile: erst Gewicht auflegen, dann entscheiden. Der hinterlegte Bereich zeigt, wo die Spannung noch liegen kann. „Nächster Schritt“ schaltet den Automatiklauf aus.',
    en: '6 bit and 5 V. Every step has two parts: first add a weight, then decide. The shaded area shows where the voltage can still be. “Next step” switches the automatic run off.',
  },
  height: 430,
  build(st) {
    const { D, t } = st;
    let micro = 0, timer = 0;
    const restart = () => { micro = 0; timer = 0; };
    const uS = st.slider({ label: { de: 'Eingang $U_e$', en: 'Input $U_e$' }, min: 0, max: 5, step: 0.05, value: 3.3, unit: 'V', on: restart });
    const autoS = st.toggle({ label: { de: 'Automatiklauf', en: 'automatic run' }, value: true });
    st.button({ de: 'Nächster Schritt', en: 'Next step' }, () => { autoS.set(false); timer = 0; micro = micro >= 2 * SAR_BITS ? 0 : micro + 1; }, 'primary');
    st.button({ de: 'Neu starten', en: 'Restart' }, restart);

    st.loop((dt) => {
      const U = uS.value;
      const list = sarSteps(U, U_REF, SAR_BITS);
      const finished = micro >= 2 * SAR_BITS;
      if (autoS.value) timer += dt;
      if (timer >= (finished ? SAR_HOLD : SAR_PACE)) { timer = 0; micro = finished ? 0 : micro + 1; }

      D.clear();
      drawSarPlot(st, U, list, micro);
      drawSarBits(st, U, list, micro);

      const done = Math.floor(micro / 2);
      const code = done > 0 ? list[done - 1].code : 0;
      const bits = toBinary(code, SAR_BITS).slice(0, done).padEnd(SAR_BITS, '–');
      const error = U - codeVoltage(code, U_REF, SAR_BITS);
      st.readout(`<span class="U">$U_e$ = <b>${st.fix(U, 2)} V</b></span> &nbsp;·&nbsp; ${t({ de: 'Bits', en: 'bits' })}: <b>${bits}</b> &nbsp;·&nbsp; $U_{LSB}$ = ${st.fix(lsb(U_REF, SAR_BITS) * 1000, 1)} mV &nbsp;·&nbsp; ${t({ de: 'es fehlen noch', en: 'still missing' })}: <b>${st.fix(error * 1000, 0)} mV</b>`);
    });
  },
};

// ------------------------------------------------------------------ the sheet
export default {
  id: 's10',
  blocks: [
    h({ de: 'Vom Millivolt zur Zahl', en: 'From millivolt to number' }),
    p({
      de: 'Ein Sensor liefert oft nur ein paar Millivolt, und die zittern auch noch. Ein Mikrocontroller will aber eine saubere <b>Zahl</b>. Dazwischen liegt die <b>Messkette</b>.',
      en: 'A sensor often delivers only a few millivolts, and even they are shaky. But a microcontroller wants a clean <b>number</b>. In between lies the <b>signal chain</b> (Messkette).',
    }),
    steps({
      de: [
        '<b>Sensor:</b> macht aus Kraft, Licht oder Temperatur eine kleine Spannung.',
        '<b>Verstärker:</b> macht sie groß genug für die nächsten Stufen.',
        '<b>Tiefpass-Filter:</b> wirft schnelles Zittern hinaus, das nicht zum Signal gehört.',
        '<b>Abtast-Halte-Glied:</b> nimmt einen Wert und hält ihn fest, damit der Wandler in Ruhe messen kann.',
        '<b>Analog-Digital-Wandler (ADC):</b> macht aus der gehaltenen Spannung eine ganze Zahl.',
      ],
      en: [
        '<b>Sensor:</b> turns force, light or temperature into a small voltage.',
        '<b>Amplifier</b> (Verstärker): makes it large enough for the next stages.',
        '<b>Low-pass filter</b> (Tiefpass): throws out fast shaking that does not belong to the signal.',
        '<b>Sample-and-hold</b> (Abtast-Halte-Glied): takes one value and holds it, so that the converter can measure in peace.',
        '<b>Analogue-to-digital converter</b> (ADC): turns the held voltage into a whole number.',
      ],
    }),
    p({
      de: 'Zuerst Verstärker und Filter. Die <b>Verstärkung</b> sagt, wie viel mal größer die Spannung wird. Die <b>Frequenz</b> $f$ zählt Schwingungen pro Sekunde, in Hz (Hertz). Die <b>Grenzfrequenz</b> $f_c$ sagt, ab wo der Filter deutlich bremst.',
      en: 'First the amplifier and the filter. The <b>gain</b> (Verstärkung) says how many times larger the voltage becomes. The <b>frequency</b> $f$ counts oscillations per second, in Hz (hertz). The <b>cut-off frequency</b> (Grenzfrequenz) $f_c$ says where the filter starts to brake clearly.',
    }),
    anim(filterAnim),
    tryIt({
      de: [
        'Stell die Verstärkung auf 10. Unten bleibt fast nur ein Strich. So ein Signal könnte der Wandler kaum lesen.',
        'Zurück auf 1000. Stell $f_c$ auf 10 kHz: Das Rauschen kommt fast ganz durch. Der Verstärker macht es genauso groß wie das Signal.',
        'Stell $f_c$ auf 20 Hz. Das Rauschen ist weg. Aber auch vom Signal bleiben nur 37 %.',
        'Stell $f_c$ und $f$ beide auf 500 Hz. Es bleiben 71 %. Genau das ist die Bedeutung von $f_c$.',
      ],
      en: [
        'Set the gain to 10. Almost only a flat line remains in the lower plot. The converter could hardly read such a signal.',
        'Back to 1000. Set $f_c$ to 10 kHz: nearly all the noise passes. The amplifier enlarges it just like the signal.',
        'Set $f_c$ to 20 Hz. The noise is gone. But only 37 % of the signal remains too.',
        'Set $f_c$ and $f$ both to 500 Hz. 71 % remains. That is exactly what $f_c$ means.',
      ],
    }),

    h({ de: 'Der Operationsverstärker: zwei Regeln', en: 'The op-amp: two rules' }),
    p({
      de: 'Ein <b>Operationsverstärker</b> hat zwei Eingänge, „+“ und „−“, und einen Ausgang. Allein verstärkt er riesig und ungenau. Darum führt man einen Teil des Ausgangs auf „−“ zurück. Das heißt <b>Gegenkopplung</b>.',
      en: 'An <b>operational amplifier</b> (op-amp, Operationsverstärker) has two inputs, “+” and “−”, and one output. On its own its gain is huge and inaccurate. So part of the output is led back to “−”. This is called <b>negative feedback</b> (Gegenkopplung).',
    }),
    steps({
      de: [
        '<b>Regel 1:</b> In die beiden Eingänge fließt kein Strom.',
        '<b>Regel 2:</b> Der Ausgang stellt sich so ein, dass zwischen „+“ und „−“ keine Spannung liegt.',
      ],
      en: [
        '<b>Rule 1:</b> no current flows into the two inputs.',
        '<b>Rule 2:</b> the output adjusts itself so that there is no voltage between “+” and “−”.',
      ],
    }),
    p({
      de: 'Mit diesen zwei Regeln kannst du jede Schaltung hier ausrechnen. Sie gelten für den idealen Verstärker mit Gegenkopplung, solange der Ausgang nicht am Anschlag ist.',
      en: 'With these two rules you can calculate every circuit here. They hold for the ideal amplifier with negative feedback, as long as the output is not at its limit.',
    }),
    anim(opampAnim),
    tryIt({
      de: [
        'Schau auf den Knoten vor „−“. Beim invertierenden Verstärker liegt er immer auf 0 V.',
        'Mach $R_2$ kleiner. Der Strom bleibt gleich, aber die Ausgangsspannung schrumpft.',
        'Schalte auf <b>nicht invertierend</b>. Jetzt liegt der Knoten auf $U_e$, und das Vorzeichen bleibt.',
        'Stell $R_1$ auf 1 kΩ und $R_2$ auf 100 kΩ. Der Ausgang stößt an 12 V. Mehr geht nicht.',
      ],
      en: [
        'Watch the node in front of “−”. In the inverting amplifier it always sits at 0 V.',
        'Make $R_2$ smaller. The current stays the same, but the output voltage shrinks.',
        'Switch to <b>non-inverting</b>. Now the node sits at $U_e$, and the sign stays.',
        'Set $R_1$ to 1 kΩ and $R_2$ to 100 kΩ. The output hits 12 V. It cannot go further.',
      ],
    }),

    h({ de: 'Invertierender Verstärker', en: 'Inverting amplifier' }),
    p({
      de: 'Achte auf den <b>Platz</b> der Widerstände, nicht auf den Namen. Jedes Buch nummeriert anders. Hier: $R_1$ sitzt zwischen Eingang und „−“. $R_2$ sitzt zwischen „−“ und Ausgang. „+“ liegt auf Masse, also auf 0 V.',
      en: 'Look at the <b>place</b> of the resistors, not at the name. Every book numbers them differently. Here: $R_1$ sits between input and “−”. $R_2$ sits between “−” and output. “+” is connected to ground, so to 0 V.',
    }),
    steps({
      de: [
        'Regel 2: „+“ liegt auf 0 V. Also liegt auch „−“ auf 0 V.',
        'Über $R_1$ liegt dann die ganze Eingangsspannung $U_e$. Ohmsches Gesetz: $I = [[U_e|R_1]]$.',
        'Regel 1: In „−“ fließt nichts. Der ganze Strom $I$ muss durch $R_2$ weiter.',
        'An $R_2$ fällt $I·R_2$ ab. Der Strom fließt von 0 V weg zum Ausgang, also liegt der Ausgang <b>tiefer</b>: $U_a = −I·R_2$.',
        '$I$ einsetzen: $U_a = −[[U_e|R_1]]·R_2$.',
        'Durch $U_e$ teilen: $[[U_a|U_e]] = −[[R_2|R_1]]$.',
      ],
      en: [
        'Rule 2: “+” is at 0 V. So “−” is at 0 V too.',
        'Then the whole input voltage $U_e$ lies across $R_1$. Ohm’s law: $I = [[U_e|R_1]]$.',
        'Rule 1: nothing flows into “−”. The whole current $I$ must go on through $R_2$.',
        '$R_2$ drops $I·R_2$. The current flows away from 0 V to the output, so the output is <b>lower</b>: $U_a = −I·R_2$.',
        'Insert $I$: $U_a = −[[U_e|R_1]]·R_2$.',
        'Divide by $U_e$: $[[U_a|U_e]] = −[[R_2|R_1]]$.',
      ],
    }),
    formula('$[[U_a|U_e]] = −[[R_2|R_1]]$', {
      de: [['U_e, U_a', 'Eingangs- und Ausgangsspannung in V.'], ['R_1', 'Widerstand vom Eingang zu „−“, in Ω.'], ['R_2', 'Widerstand vom Ausgang zurück zu „−“, in Ω.'], ['−', 'Aus Plus wird Minus: Das Signal steht auf dem Kopf.']],
      en: [['U_e, U_a', 'input and output voltage in V.'], ['R_1', 'resistor from the input to “−”, in Ω.'], ['R_2', 'resistor from the output back to “−”, in Ω.'], ['−', 'plus becomes minus: the signal is upside down.']],
    }),
    p({
      de: 'Zahlen: $R_1 = 10$ kΩ und $R_2 = 100$ kΩ geben $−100/10 = −10$. Aus 0,5 V werden −5 V. Der Strom ist $0,5/10000 = 0,00005$ A, also 50 µA.',
      en: 'Numbers: $R_1 = 10$ kΩ and $R_2 = 100$ kΩ give $−100/10 = −10$. 0.5 V becomes −5 V. The current is $0.5/10000 = 0.00005$ A, so 50 µA.',
    }),

    h({ de: 'Nicht invertierender Verstärker', en: 'Non-inverting amplifier' }),
    p({
      de: 'Jetzt geht das Signal direkt auf „+“. $R_f$ sitzt zwischen Ausgang und „−“ (f wie „feedback“, Rückführung). $R_g$ sitzt zwischen „−“ und Masse (g wie „ground“).',
      en: 'Now the signal goes straight to “+”. $R_f$ sits between output and “−” (f for feedback). $R_g$ sits between “−” and ground (g for ground).',
    }),
    steps({
      de: [
        'Regel 2: „−“ hat die gleiche Spannung wie „+“, also $U_e$.',
        'Diese Spannung liegt über $R_g$. Ohmsches Gesetz: $I = [[U_e|R_g]]$.',
        'Regel 1: In „−“ fließt nichts. Durch $R_f$ fließt also der gleiche Strom $I$.',
        'Der Ausgang speist beide in Reihe: $U_a = I·(R_f + R_g)$.',
        '$I$ einsetzen: $U_a = [[U_e|R_g]]·(R_f + R_g)$.',
        'Durch $U_e$ teilen: $[[U_a|U_e]] = [[R_f + R_g|R_g]]$.',
        'Bruch aufteilen: $[[R_f|R_g]] + [[R_g|R_g]] = [[R_f|R_g]] + 1$.',
      ],
      en: [
        'Rule 2: “−” has the same voltage as “+”, so $U_e$.',
        'This voltage lies across $R_g$. Ohm’s law: $I = [[U_e|R_g]]$.',
        'Rule 1: nothing flows into “−”. So the same current $I$ flows through $R_f$.',
        'The output feeds both in series: $U_a = I·(R_f + R_g)$.',
        'Insert $I$: $U_a = [[U_e|R_g]]·(R_f + R_g)$.',
        'Divide by $U_e$: $[[U_a|U_e]] = [[R_f + R_g|R_g]]$.',
        'Split the fraction: $[[R_f|R_g]] + [[R_g|R_g]] = [[R_f|R_g]] + 1$.',
      ],
    }),
    formula('$[[U_a|U_e]] = 1 + [[R_f|R_g]]$', {
      de: [['R_f', 'Widerstand vom Ausgang zurück zu „−“, in Ω.'], ['R_g', 'Widerstand von „−“ nach Masse, in Ω.'], ['1 + …', 'Die Verstärkung ist nie kleiner als 1, und das Vorzeichen bleibt.']],
      en: [['R_f', 'resistor from the output back to “−”, in Ω.'], ['R_g', 'resistor from “−” to ground, in Ω.'], ['1 + …', 'the gain is never below 1, and the sign stays.']],
    }),
    p({
      de: 'Zahlen: $R_f = 40$ kΩ und $R_g = 10$ kΩ geben $1 + 40/10 = 5$. Aus 0,5 V werden 2,5 V.',
      en: 'Numbers: $R_f = 40$ kΩ and $R_g = 10$ kΩ give $1 + 40/10 = 5$. 0.5 V becomes 2.5 V.',
    }),
    p({
      de: 'Sonderfall <b>Spannungsfolger</b>: Der Ausgang geht ohne Widerstand auf „−“. Dann ist $R_f = 0$ und $U_a = U_e$. Wozu? Er belastet den Sensor nicht, denn in „+“ fließt kein Strom. Am Ausgang liefert er trotzdem Strom.',
      en: 'Special case <b>voltage follower</b> (Spannungsfolger): the output goes to “−” without a resistor. Then $R_f = 0$ and $U_a = U_e$. What for? It does not load the sensor, because no current flows into “+”. Yet it can deliver current at its output.',
    }),

    h({ de: 'Instrumentenverstärker: nur der Unterschied zählt', en: 'Instrumentation amplifier: only the difference counts' }),
    p({
      de: 'Die Brücke mit Dehnungsmessstreifen von Blatt S02 hat zwei Ausgänge. Beide liegen zum Beispiel bei 2,5 V und unterscheiden sich nur um 2,5 mV. Wir wollen nur diesen Unterschied verstärken.',
      en: 'The strain-gauge bridge from sheet S02 has two outputs. Both sit at 2.5 V, for example, and differ by only 2.5 mV. We only want to amplify this difference.',
    }),
    p({
      de: 'Dafür gibt es den <b>Instrumentenverstärker</b>, meist als fertigen Baustein aus drei Operationsverstärkern. Was beide Eingänge gemeinsam haben, hebt sich weg. Die Verstärkung stellst du mit einem einzigen Widerstand $R_{gain}$ ein.',
      en: 'The <b>instrumentation amplifier</b> (Instrumentenverstärker) does this, usually a ready-made chip with three op-amps. Whatever both inputs share cancels out. You set the gain with one single resistor $R_{gain}$.',
    }),
    formula('$U_a = (1 + [[2·R|R_{gain}]])·[[R_3|R_2]]·(U_2 − U_1)$', {
      de: [['U_1, U_2', 'die beiden Eingangsspannungen, hier die Ausgänge der Brücke, in V.'], ['R', 'zwei gleiche Widerstände in der Eingangsstufe, in Ω. Fest eingebaut.'], ['R_{gain}', 'der eine Widerstand, den du aussuchst, in Ω.'], ['R_3/R_2', 'Verstärkung der zweiten Stufe. Oft sind beide gleich, dann ist sie 1.']],
      en: [['U_1, U_2', 'the two input voltages, here the outputs of the bridge, in V.'], ['R', 'two equal resistors in the input stage, in Ω. Built in.'], ['R_{gain}', 'the one resistor that you choose, in Ω.'], ['R_3/R_2', 'gain of the second stage. Often both are equal, then it is 1.']],
    }),
    example({
      title: { de: 'Verstärkung 1000 für die Messbrücke', en: 'A gain of 1000 for the bridge' },
      given: {
        de: ['aus 2,5 mV sollen 2,5 V werden', '$R = 25$ kΩ', '$R_3/R_2 = 1$'],
        en: ['2.5 mV should become 2.5 V', '$R = 25$ kΩ', '$R_3/R_2 = 1$'],
      },
      steps: {
        de: [
          'Nötige Verstärkung: $2,5/0,0025 = 1000$.',
          'Einsetzen: $1000 = 1 + [[2·25000|R_{gain}]]$.',
          'Minus 1: $999 = [[50000|R_{gain}]]$.',
          'Mal $R_{gain}$: $999·R_{gain} = 50000$.',
          'Durch 999: $R_{gain} = 50000/999 = 50,05$ Ω.',
        ],
        en: [
          'Required gain: $2.5/0.0025 = 1000$.',
          'Insert: $1000 = 1 + [[2·25000|R_{gain}]]$.',
          'Minus 1: $999 = [[50000|R_{gain}]]$.',
          'Times $R_{gain}$: $999·R_{gain} = 50000$.',
          'Divide by 999: $R_{gain} = 50000/999 = 50.05$ Ω.',
        ],
      },
      result: { de: 'Ein kleiner Widerstand gibt eine große Verstärkung. Die gemeinsamen 2,5 V stören nicht.', en: 'A small resistor gives a large gain. The shared 2.5 V do no harm.' },
    }),

    h({ de: 'Ladungsverstärker für Piezosensoren', en: 'Charge amplifier for piezo sensors' }),
    p({
      de: 'Ein Piezosensor (Blatt A13) liefert keine feste Spannung, sondern eine <b>Ladung</b> $Q$ in C (Coulomb). Im Rückweg sitzt darum ein Kondensator statt eines Widerstands.',
      en: 'A piezo sensor (sheet A13) does not deliver a fixed voltage, but a <b>charge</b> (Ladung) $Q$ in C (coulomb). So a capacitor sits in the feedback path instead of a resistor.',
    }),
    steps({
      de: [
        'Regel 1: In „−“ kann die Ladung nicht hinein. Sie landet komplett auf dem Kondensator $C_f$.',
        'Ein Kondensator mit der Ladung $Q$ hat die Spannung $[[Q|C_f]]$.',
        'Regel 2: „−“ liegt auf 0 V. Der Ausgang liegt um diese Spannung tiefer: $U_a = −[[Q|C_f]]$.',
      ],
      en: [
        'Rule 1: the charge cannot enter “−”. It ends up completely on the capacitor $C_f$.',
        'A capacitor with the charge $Q$ has the voltage $[[Q|C_f]]$.',
        'Rule 2: “−” is at 0 V. The output is lower by this voltage: $U_a = −[[Q|C_f]]$.',
      ],
    }),
    formula('$U_a = −[[Q|C_f]]$', {
      de: [['Q', 'Ladung vom Sensor in C. Typisch sind pC, also $10^{-12}$ C.'], ['C_f', 'Kapazität des Kondensators im Rückweg in F (Farad).']],
      en: [['Q', 'charge from the sensor in C. Typical values are pC, so $10^{-12}$ C.'], ['C_f', 'capacitance of the capacitor in the feedback path in F (farad).']],
    }),
    p({
      de: 'Zahlen: 100 pC auf 1 nF geben $−100·10^{-12}/10^{-9} = −0,1$ V. Die Kapazität des Kabels kommt nicht vor. Ein längeres Kabel ändert also (ideal) nichts.',
      en: 'Numbers: 100 pC on 1 nF give $−100·10^{-12}/10^{-9} = −0.1$ V. The capacitance of the cable does not appear. So a longer cable changes nothing (ideally).',
    }),

    h({ de: 'Der RC-Tiefpass', en: 'The RC low-pass' }),
    p({
      de: 'Der einfachste Filter: ein Widerstand $R$ und dahinter ein Kondensator $C$ nach Masse. Langsame Signale laden den Kondensator in Ruhe mit. Bei schnellen kommt er nicht hinterher.',
      en: 'The simplest filter: a resistor $R$ followed by a capacitor $C$ to ground. Slow signals can charge the capacitor in time. With fast ones it cannot keep up.',
    }),
    formula('$f_c = [[1|2·π·R·C]]$', {
      de: [['f_c', 'Grenzfrequenz in Hz.'], ['R', 'Widerstand in Ω.'], ['C', 'Kapazität in F.']],
      en: [['f_c', 'cut-off frequency in Hz.'], ['R', 'resistance in Ω.'], ['C', 'capacitance in F.']],
    }),
    p({
      de: 'Zahlen: 10 kΩ und 100 nF geben $R·C = 10^4·10^{-7} = 0,001$ s. Also ist $f_c = 1/(6,283·0,001) = 159$ Hz.',
      en: 'Numbers: 10 kΩ and 100 nF give $R·C = 10^4·10^{-7} = 0.001$ s. So $f_c = 1/(6.283·0.001) = 159$ Hz.',
    }),
    p({
      de: 'Wie viel kommt bei einer beliebigen Frequenz $f$ durch? Das sagt das Verhältnis von Ausgang zu Eingang:',
      en: 'How much passes at any frequency $f$? The ratio of output to input tells us:',
    }),
    formula('$[[U_a|U_e]] = [[1|√(1 + (f/f_c)^2)]]$', {
      de: [['U_a/U_e', 'Anteil, der durchkommt: 1 ist alles, 0 ist nichts.'], ['f/f_c', 'wie weit die Frequenz über der Grenze liegt, ohne Einheit.']],
      en: [['U_a/U_e', 'share that passes: 1 is everything, 0 is nothing.'], ['f/f_c', 'how far the frequency is above the cut-off, no unit.']],
    }),
    steps({
      de: [
        'Beispiel 500 Hz bei $f_c = 159$ Hz: $f/f_c = 3,14$.',
        'Quadrat: $3,14^2 = 9,87$. Plus 1 gibt 10,87.',
        'Wurzel: $√10,87 = 3,30$.',
        'Kehrwert: $1/3,30 = 0,303$. Es kommen noch 30 % durch.',
        'In Dezibel (Blatt A08): $20·lg(0,303) = −10,4$ dB.',
      ],
      en: [
        'Example 500 Hz with $f_c = 159$ Hz: $f/f_c = 3.14$.',
        'Square: $3.14^2 = 9.87$. Plus 1 gives 10.87.',
        'Square root: $√10.87 = 3.30$.',
        'Reciprocal: $1/3.30 = 0.303$. 30 % still passes.',
        'In decibels (sheet A08): $20·lg(0.303) = −10.4$ dB.',
      ],
    }),
    table({
      head: { de: ['Frequenz (bei $f_c = 159$ Hz)', 'kommt durch', 'in dB', 'Phase'], en: ['Frequency (with $f_c = 159$ Hz)', 'passes', 'in dB', 'Phase'] },
      rows: [
        [{ de: '15,9 Hz', en: '15.9 Hz' }, { de: '0,995', en: '0.995' }, { de: '0,0', en: '0.0' }, { de: '−5,7°', en: '−5.7°' }],
        [{ de: '159 Hz ($f_c$)', en: '159 Hz ($f_c$)' }, { de: '0,707', en: '0.707' }, { de: '−3,0', en: '−3.0' }, '−45°'],
        ['500 Hz', { de: '0,303', en: '0.303' }, { de: '−10,4', en: '−10.4' }, { de: '−72,3°', en: '−72.3°' }],
        [{ de: '1592 Hz', en: '1592 Hz' }, { de: '0,100', en: '0.100' }, { de: '−20,0', en: '−20.0' }, { de: '−84,3°', en: '−84.3°' }],
      ],
    }),
    p({
      de: 'Das ist genau das Bode-Diagramm von Blatt A08. Bei $f_c$ sind es −3 dB und −45°. Die <b>Phase</b> sagt, wie weit der Ausgang nachhinkt. 360° wären eine ganze Schwingung.',
      en: 'This is exactly the Bode plot from sheet A08. At $f_c$ it is −3 dB and −45°. The <b>phase</b> says how far the output lags behind. 360° would be one full oscillation.',
    }),
    p({
      de: 'In Worten: Ein RC-Glied ist eine <b>schwache Wand</b>. Selbst bei zehnfacher Grenzfrequenz kommt noch ein Zehntel durch. Für eine steile Wand schaltet man mehrere Filterstufen hintereinander.',
      en: 'In words: one RC stage is a <b>weak wall</b>. Even at ten times the cut-off frequency, one tenth still passes. For a steep wall, several filter stages are put in series.',
    }),

    h({ de: 'Abtasten: Schnappschüsse der Spannung', en: 'Sampling: snapshots of the voltage' }),
    p({
      de: 'Der Wandler schaut nicht ständig hin. Er macht Schnappschüsse, zum Beispiel 1000 pro Sekunde. Das ist die <b>Abtastrate</b> $f_s$ in Hz. Ein Schalter und ein kleiner Kondensator halten jeden Wert bis zum nächsten fest.',
      en: 'The converter does not watch all the time. It takes snapshots, for example 1000 per second. This is the <b>sampling rate</b> (Abtastrate) $f_s$ in Hz. A switch and a small capacitor hold every value until the next one.',
    }),
    p({
      de: 'Danach rundet der Wandler auf feste Stufen. Wie viele Stufen es gibt, sagt die <b>Auflösung</b> in bit. 4 bit sind $2^4 = 16$ Stufen.',
      en: 'Then the converter rounds to fixed steps. The <b>resolution</b> (Auflösung) in bits says how many steps there are. 4 bit means $2^4 = 16$ steps.',
    }),
    anim(samplingAnim),
    tryIt({
      de: [
        'Schieb $f$ langsam von 100 auf 900 Hz. Ab 500 Hz erscheint eine rote Kurve.',
        'Bleib bei 900 Hz. Die rote Kurve hat nur 100 Hz und geht durch <b>alle</b> Abtastpunkte. Der Rechner sieht nur die Punkte.',
        'Stell $f_s$ auf 2000 Hz. Die rote Kurve verschwindet.',
        'Stell die Auflösung auf 2 und dann auf 8 bit. Der Fehler unten schrumpft von höchstens 625 mV auf 9,8 mV.',
      ],
      en: [
        'Move $f$ slowly from 100 to 900 Hz. From 500 Hz on a red curve appears.',
        'Stay at 900 Hz. The red curve has only 100 Hz and passes through <b>all</b> sample points. The computer only sees the points.',
        'Set $f_s$ to 2000 Hz. The red curve disappears.',
        'Set the resolution to 2 and then to 8 bit. The error below shrinks from at most 625 mV to 9.8 mV.',
      ],
    }),

    h({ de: 'Abtasttheorem und Aliasing', en: 'Sampling theorem and aliasing' }),
    formula('$f_s > 2·f_{max}$', {
      de: [['f_s', 'Abtastrate in Hz: Schnappschüsse pro Sekunde.'], ['f_{max}', 'höchste Frequenz, die im Signal vorkommt, in Hz. Auch Rauschen zählt mit.']],
      en: [['f_s', 'sampling rate in Hz: snapshots per second.'], ['f_{max}', 'highest frequency that occurs in the signal, in Hz. Noise counts too.']],
    }),
    p({
      de: 'Das ist das <b>Abtasttheorem</b>. Jede Schwingung braucht mehr als zwei Punkte. Zahlen: Für Signale bis 400 Hz musst du öfter als 800-mal pro Sekunde messen.',
      en: 'This is the <b>sampling theorem</b> (Abtasttheorem). Every oscillation needs more than two points. Numbers: for signals up to 400 Hz you must measure more than 800 times per second.',
    }),
    p({
      de: 'Ist die Rate zu klein, entsteht ein falsches, langsames Signal. Das heißt <b>Aliasing</b>. Du kennst es aus Filmen: Räder scheinen sich rückwärts zu drehen.',
      en: 'If the rate is too low, a false, slow signal appears. This is called <b>aliasing</b>. You know it from films: wheels seem to turn backwards.',
    }),
    formula('$f_{schein} = |f − k·f_s|$', {
      de: [['f_{schein}', 'Frequenz, die der Rechner zu sehen glaubt, in Hz.'], ['f', 'wahre Frequenz in Hz.'], ['k', 'ganze Zahl (0, 1, 2 …). Nimm die, bei der $k·f_s$ am nächsten an $f$ liegt.'], ['| |', 'Betrag: Ein Minus lässt man weg.']],
      en: [['f_{schein}', 'apparent frequency that the computer believes to see, in Hz.'], ['f', 'true frequency in Hz.'], ['k', 'whole number (0, 1, 2 …). Take the one for which $k·f_s$ is closest to $f$.'], ['| |', 'absolute value: a minus is dropped.']],
    }),
    p({
      de: 'Zahlen: 900 Hz bei 1000 Hz Abtastrate. Am nächsten liegt $1·1000$. Also $|900 − 1000| = 100$ Hz.',
      en: 'Numbers: 900 Hz with a sampling rate of 1000 Hz. The closest value is $1·1000$. So $|900 − 1000| = 100$ Hz.',
    }),
    table({
      head: { de: ['Wahre Frequenz', 'nächstes $k·f_s$ (bei $f_s = 1000$ Hz)', 'sieht aus wie'], en: ['True frequency', 'closest $k·f_s$ (with $f_s = 1000$ Hz)', 'looks like'] },
      rows: [
        ['300 Hz', '0', { de: '300 Hz, richtig', en: '300 Hz, correct' }],
        ['700 Hz', '1000 Hz', { de: '300 Hz, falsch', en: '300 Hz, wrong' }],
        ['1000 Hz', '1000 Hz', { de: '0 Hz, eine Gleichspannung', en: '0 Hz, a constant voltage' }],
        ['2100 Hz', '2000 Hz', { de: '100 Hz, falsch', en: '100 Hz, wrong' }],
      ],
    }),
    p({
      de: '<b>Warum kommt der Filter vor dem Wandler?</b> Nach dem Abtasten sehen echte 300 Hz und falsche 300 Hz genau gleich aus. Kein Programm kann sie mehr trennen. Darum müssen alle Frequenzen über $f_s/2$ <b>vorher</b> weg.',
      en: '<b>Why does the filter come before the converter?</b> After sampling, real 300 Hz and false 300 Hz look exactly the same. No program can separate them any more. So all frequencies above $f_s/2$ must be removed <b>before</b>.',
    }),

    h({ de: 'Quantisieren: auf Stufen runden', en: 'Quantising: rounding to steps' }),
    formula('$U_{LSB} = [[U_{ref}|2^N]]$', {
      de: [['U_{LSB}', 'Höhe einer Stufe in V. LSB heißt „least significant bit“, das kleinste Bit.'], ['U_{ref}', 'Referenzspannung in V: der Messbereich des Wandlers.'], ['N', 'Auflösung in bit.'], ['2^N', 'Anzahl der Stufen.']],
      en: [['U_{LSB}', 'height of one step in V. LSB means least significant bit, the smallest bit.'], ['U_{ref}', 'reference voltage in V: the measuring range of the converter.'], ['N', 'resolution in bits.'], ['2^N', 'number of steps.']],
    }),
    p({
      de: 'Zahlen: 10 bit sind $2^{10} = 1024$ Stufen. Bei 5 V ist eine Stufe $5/1024 = 0,00488$ V, also 4,88 mV. Mit 12 bit sind es nur 1,22 mV. Jedes weitere Bit halbiert die Stufe.',
      en: 'Numbers: 10 bit is $2^{10} = 1024$ steps. At 5 V one step is $5/1024 = 0.00488$ V, so 4.88 mV. With 12 bit it is only 1.22 mV. Every additional bit halves the step.',
    }),
    p({
      de: 'Beim Runden liegst du höchstens eine <b>halbe Stufe</b> daneben, nach oben oder unten: ±½ LSB. Bei 10 bit und 5 V sind das ±2,44 mV.',
      en: 'When rounding, you are off by at most <b>half a step</b>, up or down: ±½ LSB. With 10 bit and 5 V that is ±2.44 mV.',
    }),
    example({
      title: { de: 'Von der Messbrücke bis zur Zahl', en: 'From the bridge to the number' },
      given: {
        de: ['Brücke liefert $U_2 − U_1 = 2,0$ mV', 'Verstärkung 1000', 'Wandler mit 10 bit und $U_{ref} = 5$ V', 'das Signal ändert sich langsam'],
        en: ['the bridge delivers $U_2 − U_1 = 2.0$ mV', 'gain 1000', 'converter with 10 bit and $U_{ref} = 5$ V', 'the signal changes slowly'],
      },
      steps: {
        de: [
          'Verstärken: $0,002·1000 = 2,0$ V.',
          'Filtern: Langsame Signale kommen fast unverändert durch. Es bleibt bei 2,0 V.',
          'Stufe: $U_{LSB} = 5/1024 = 0,0048828$ V.',
          'Wie viele Stufen passen hinein? $2,0/0,0048828 = 409,6$.',
          'Runden: Die Zahl ist <b>410</b>.',
          'Zurückrechnen: $410·0,0048828 = 2,002$ V.',
          'Durch 1000 teilen: 2,002 mV an der Brücke.',
        ],
        en: [
          'Amplify: $0.002·1000 = 2.0$ V.',
          'Filter: slow signals pass almost unchanged. It stays at 2.0 V.',
          'Step: $U_{LSB} = 5/1024 = 0.0048828$ V.',
          'How many steps fit in? $2.0/0.0048828 = 409.6$.',
          'Round: the number is <b>410</b>.',
          'Calculate back: $410·0.0048828 = 2.002$ V.',
          'Divide by 1000: 2.002 mV at the bridge.',
        ],
      },
      result: { de: 'Der Fehler ist rund 2 mV am Wandler, also weniger als die halbe Stufe von 2,44 mV.', en: 'The error is about 2 mV at the converter, so less than half a step of 2.44 mV.' },
    }),
    p({
      de: 'Ohne Verstärker wären 2,0 mV weniger als eine halbe Stufe. Der Wandler würde einfach 0 melden.',
      en: 'Without the amplifier, 2.0 mV would be less than half a step. The converter would simply report 0.',
    }),

    h({ de: 'Wie findet der Wandler die Zahl?', en: 'How does the converter find the number?' }),
    p({
      de: 'Das häufigste Verfahren arbeitet wie eine Balkenwaage. Du legst zuerst das größte Gewicht auf. Ist es zu schwer, nimmst du es weg. Dann kommt das nächste, halb so große. Das heißt <b>Wägeverfahren</b> oder sukzessive Approximation.',
      en: 'The most common method works like a balance scale. You put on the largest weight first. If it is too heavy, you take it off. Then comes the next one, half as large. This is called <b>successive approximation</b> (Wägeverfahren).',
    }),
    anim(sarAnim),
    tryIt({
      de: [
        'Lass 3,30 V durchlaufen. Das erste Gewicht ist 2,5 V. Es passt, also ist das erste Bit 1.',
        'Drück <b>Nächster Schritt</b> und rate vorher: Bleibt das Gewicht liegen oder nicht?',
        'Achte auf den hinterlegten Bereich. Er wird mit jedem Schritt halb so hoch.',
        'Stell 2,45 V ein und danach 2,50 V. Ein kleiner Schritt am Eingang ändert alle sechs Bits.',
      ],
      en: [
        'Let 3.30 V run through. The first weight is 2.5 V. It fits, so the first bit is 1.',
        'Press <b>Next step</b> and guess first: does the weight stay on or not?',
        'Watch the shaded area. With every step it becomes half as high.',
        'Set 2.45 V and then 2.50 V. A small step at the input changes all six bits.',
      ],
    }),
    p({
      de: 'Ergebnis für 3,30 V: 101010. Die Einsen stehen bei 32, 8 und 2. Also ist die Zahl $32 + 8 + 2 = 42$. Zurückgerechnet: $42·5/64 = 3,28$ V.',
      en: 'Result for 3.30 V: 101010. The ones stand at 32, 8 and 2. So the number is $32 + 8 + 2 = 42$. Calculated back: $42·5/64 = 3.28$ V.',
    }),
    p({
      de: 'Der einfache Ablauf hier rundet immer ab. Der Fehler liegt dann zwischen 0 und 1 LSB. Echte Wandler verschieben die Schwellen um eine halbe Stufe. So kommen sie auf ±½ LSB.',
      en: 'The simple procedure here always rounds down. The error is then between 0 and 1 LSB. Real converters shift the thresholds by half a step. That gives them ±½ LSB.',
    }),
    table({
      head: { de: ['Verfahren', 'So geht es', 'Tempo', 'Typisch für'], en: ['Method', 'How it works', 'Speed', 'Typical use'] },
      rows: [
        [{ de: 'Parallel (Flash)', en: 'Parallel (flash)' }, { de: 'Vergleicht mit allen Stufen gleichzeitig. 8 bit brauchen 255 Vergleicher.', en: 'Compares with all steps at once. 8 bit needs 255 comparators.' }, { de: 'am schnellsten', en: 'fastest' }, { de: 'Oszilloskop', en: 'oscilloscope' }],
        [{ de: 'Wägeverfahren', en: 'Successive approximation' }, { de: 'Ein Vergleich pro Bit. 10 bit brauchen 10 Schritte.', en: 'One comparison per bit. 10 bit needs 10 steps.' }, { de: 'mittel bis schnell', en: 'medium to fast' }, { de: 'Mikrocontroller', en: 'microcontroller' }],
        [{ de: 'Integrierend', en: 'Integrating (integrierend)' }, { de: 'Lädt einen Kondensator und zählt die Zeit. Störungen mitteln sich heraus.', en: 'Charges a capacitor and counts the time. Disturbances average out.' }, { de: 'langsam', en: 'slow' }, { de: 'Multimeter', en: 'multimeter' }],
        [{ de: 'Delta-Sigma', en: 'Delta-sigma' }, { de: 'Misst grob, aber extrem oft, und mittelt dann.', en: 'Measures coarsely but extremely often, then averages.' }, { de: 'eher langsam, sehr feine Stufen', en: 'rather slow, very fine steps' }, { de: 'Waage, Audio', en: 'scale, audio' }],
      ],
    }),
    note({
      de: [
        'Reihenfolge: Sensor, Verstärker, Tiefpass, Abtasten und Halten, Wandler. Der Filter kommt immer <b>vor</b> dem Abtasten.',
        'Operationsverstärker: kein Strom in die Eingänge, keine Spannung zwischen ihnen. Daraus folgen $−R_2/R_1$ und $1 + R_f/R_g$.',
        'Abtasten mit $f_s > 2·f_{max}$. Eine Stufe ist $U_{ref}/2^N$, der Rundungsfehler höchstens eine halbe Stufe.',
      ],
      en: [
        'Order: sensor, amplifier, low-pass, sample-and-hold, converter. The filter always comes <b>before</b> sampling.',
        'Op-amp: no current into the inputs, no voltage between them. From this follow $−R_2/R_1$ and $1 + R_f/R_g$.',
        'Sample with $f_s > 2·f_{max}$. One step is $U_{ref}/2^N$, the rounding error at most half a step.',
      ],
    }),

    quiz([
      {
        q: { de: 'Nicht invertierender Verstärker: 90 kΩ vom Ausgang zu „−“, 10 kΩ von „−“ nach Masse. Wie groß ist die Verstärkung?', en: 'Non-inverting amplifier: 90 kΩ from the output to “−”, 10 kΩ from “−” to ground. How large is the gain?' },
        answer: 10, unit: '', decimals: 0,
        why: { de: '$1 + R_f/R_g = 1 + 90/10 = 10$. Die 1 nicht vergessen!', en: '$1 + R_f/R_g = 1 + 90/10 = 10$. Do not forget the 1!' },
      },
      {
        q: { de: 'Ein Ton mit 700 Hz wird mit 800 Hz abgetastet. Welche Frequenz sieht der Rechner?', en: 'A tone of 700 Hz is sampled at 800 Hz. Which frequency does the computer see?' },
        answer: 100, unit: 'Hz', decimals: 0,
        why: { de: 'Nötig wären mehr als 1400 Hz. So entsteht $|700 − 800| = 100$ Hz.', en: 'More than 1400 Hz would be needed. So we get $|700 − 800| = 100$ Hz.' },
      },
      {
        q: { de: 'Ein Wandler hat 8 bit und 2,56 V Referenzspannung. Wie hoch ist eine Stufe?', en: 'A converter has 8 bit and a reference voltage of 2.56 V. How high is one step?' },
        answer: 10, unit: 'mV', decimals: 1,
        why: { de: '$2^8 = 256$ Stufen. $2,56/256 = 0,01$ V, also 10 mV.', en: '$2^8 = 256$ steps. $2.56/256 = 0.01$ V, so 10 mV.' },
      },
      {
        q: { de: 'Warum kann ein Programm Aliasing nicht nachträglich entfernen?', en: 'Why can a program not remove aliasing afterwards?' },
        options: {
          de: ['Weil Programme zu langsam sind.', 'Weil die Abtastpunkte zu beiden Frequenzen genau gleich passen.', 'Weil der Verstärker die Punkte löscht.'],
          en: ['Because programs are too slow.', 'Because the sample points fit both frequencies equally well.', 'Because the amplifier deletes the points.'],
        },
        correct: 1,
        why: { de: 'Die Information ist nach dem Abtasten weg. Nur ein Filter davor hilft.', en: 'After sampling the information is gone. Only a filter before it helps.' },
      },
    ]),
  ],
};
