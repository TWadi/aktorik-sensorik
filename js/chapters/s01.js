// S01 — What a sensor must deliver: characteristic curve, sensitivity, error shapes, lag, reliability.

import { h, p, anim, formula, tryIt, note, steps, example, quiz, table } from '../core/dsl.js';
import {
  TRANSMITTER, NO_ERROR, BATHTUB, idealOutput, realOutput, deviation, percentOfRange, worstDeviation,
  lagReading, failureRate, survival, lifePhase,
} from '../physics/sensorbasics.js';

const R = TRANSMITTER;

// ------------------------------------------------------------------ animation 1: characteristic curve
const DEV_SCALES = [1, 2, 4]; // V, full scale of the deviation plot (largest possible value: 3.04 V)
const SWEEP_SPEED = 25; // °C per second
const SWEEP_PATH = [100, 0, 60]; // °C, stops of the automatic run

// 760 × 440
// left   62..470:  curve plot y 44..384 (title y 36, ticks y 399, x title y 415), tick labels x 30..55
// right  546..734: deviation plot y 44..214 (title y 36, ticks y 229, x title y 245), tick labels x 515..539
// right  506..744: legend rows y 290, 316, 342, 368 (samples x 506..534, text from x 544)
function drawCharacteristic(st, x, dir, err) {
  const { D, C, t } = st;
  const m = D.map({ x: 62, y: 44, w: 408, h: 340, x0: R.x0, x1: R.x1, y0: -1.5, y1: 12.5 });
  D.axes(m, {
    xt: [0, 20, 40, 60, 80, 100], yt: [0, 2, 4, 6, 8, 10, 12],
    yl: t({ de: 'Ausgang y in V', en: 'output y in V' }), xl: t({ de: 'Temperatur x in °C', en: 'temperature x in °C' }),
  });
  D.vline(m, x, C.faint);
  D.curve(m, (v) => realOutput(v, R, err, 1), R.x0, R.x1, C.U, 2.6);
  if (err.hyst > 0) D.curve(m, (v) => realOutput(v, R, err, -1), R.x0, R.x1, C.U, 2.6);
  if (err.hyst >= 0.02) {
    const at = (v, d) => [m.X(v), m.Y(realOutput(v, R, err, d))];
    D.arrow(...at(31, 1), ...at(38, 1), C.U, 3);
    D.arrow(...at(69, -1), ...at(62, -1), C.U, 3);
  }
  D.curve(m, (v) => idealOutput(v, R), R.x0, R.x1, C.ink, 1.8, [7, 5]);
  const ideal = idealOutput(x, R), real = realOutput(x, R, err, dir);
  D.line(m.X(x), m.Y(ideal), m.X(x), m.Y(real), C.bad, 5);
  D.dot(m, x, ideal, C.ink, 4);
  D.dot(m, x, real, C.U, 5);
}

function drawDeviation(st, x, dir, err, worst) {
  const { D, C, t } = st;
  const full = DEV_SCALES.find((s) => s >= Math.abs(worst.dev) * 1.05) || DEV_SCALES[DEV_SCALES.length - 1];
  const m = D.map({ x: 546, y: 44, w: 188, h: 170, x0: R.x0, x1: R.x1, y0: -full, y1: full });
  D.axes(m, {
    xt: [0, 50, 100], yt: [-full, -full / 2, 0, full / 2, full], yf: (v) => st.num(v),
    yl: t({ de: 'Abweichung in V', en: 'deviation in V' }), xl: t({ de: 'x in °C', en: 'x in °C' }),
  });
  D.curve(m, (v) => deviation(v, R, err, 1), R.x0, R.x1, C.U, 2.2);
  if (err.hyst > 0) D.curve(m, (v) => deviation(v, R, err, -1), R.x0, R.x1, C.U, 2.2);
  D.line(m.X(x), m.Y(0), m.X(x), m.Y(deviation(x, R, err, dir)), C.bad, 5);
  if (Math.abs(worst.dev) > 1e-9) D.circle(m.X(worst.x), m.Y(worst.dev), 7, { stroke: C.bad, lw: 2 });
}

function drawCurveLegend(st) {
  const { D, C, t } = st;
  D.line(506, 286, 534, 286, C.ink, 1.8, [7, 5]);
  D.text(t({ de: 'ideale Kennlinie', en: 'ideal curve' }), 544, 290);
  D.line(506, 312, 534, 312, C.U, 3);
  D.text(t({ de: 'echter Sensor', en: 'real sensor' }), 544, 316);
  D.line(506, 338, 534, 338, C.bad, 5);
  D.text(t({ de: 'Abweichung bei deinem Wert', en: 'deviation at your value' }), 544, 342);
  D.circle(520, 364, 7, { stroke: C.bad, lw: 2 });
  D.text(t({ de: 'größte Abweichung', en: 'largest deviation' }), 544, 368);
}

const curveAnim = {
  id: 's01-kennlinie',
  title: { de: 'Ideale und echte Kennlinie', en: 'Ideal and real characteristic curve' },
  hint: {
    de: 'Ein Messumformer macht aus 0 bis 100 °C eine Spannung von 0 bis 10 V. Die Fehler sind übertrieben groß. Die Skala rechts oben passt sich an. Bei Hysterese zählt, ob der Messwert zuletzt gestiegen oder gefallen ist.',
    en: 'A transmitter turns 0 to 100 °C into a voltage of 0 to 10 V. The errors are exaggerated. The scale at the top right adapts. With hysteresis it matters whether the measured value last rose or fell.',
  },
  height: 440,
  build(st) {
    const { D, t } = st;
    let x = 60, dir = 1;
    let path = SWEEP_PATH; // remaining stops of the automatic run
    const valueS = st.slider({
      label: { de: 'Messwert $x$', en: 'Measured value $x$' }, min: 0, max: 100, step: 1, value: 60, unit: '°C',
      on: (v) => { path = []; if (v !== x) dir = v > x ? 1 : -1; x = v; },
    });
    const offsetS = st.slider({ label: { de: 'Offset (Nullpunktfehler)', en: 'Offset (zero error)' }, min: -1, max: 1, step: 0.1, value: 0.3, unit: 'V' });
    const gainS = st.slider({ label: { de: 'Steigungsfehler', en: 'Gain error' }, min: -10, max: 10, step: 1, value: 0, unit: '%' });
    const bendS = st.slider({ label: { de: 'Nichtlinearität', en: 'Non-linearity' }, min: -10, max: 10, step: 1, value: 0, unit: '%' });
    const hystS = st.slider({ label: { de: 'Hysterese', en: 'Hysteresis' }, min: 0, max: 10, step: 1, value: 6, unit: '%' });
    st.button({ de: 'Messbereich durchfahren', en: 'Run through the range' }, () => { path = SWEEP_PATH; st.play(); }, 'primary');
    st.button({ de: 'Ideal', en: 'Ideal' }, () => { [offsetS, gainS, bendS, hystS].forEach((s) => s.set(0)); });

    const sweep = (dt) => {
      if (!path.length || dt <= 0) return;
      const step = SWEEP_SPEED * dt;
      const left = path[0] - x;
      if (Math.abs(left) <= step) { x = path[0]; path = path.slice(1); }
      else { dir = left > 0 ? 1 : -1; x += dir * step; }
      valueS.set(Math.round(x));
    };

    st.loop((dt) => {
      sweep(dt);
      const err = { ...NO_ERROR, offset: offsetS.value, gain: gainS.value / 100, nonlin: bendS.value / 100, hyst: hystS.value / 100 };
      const worst = worstDeviation(R, err);
      D.clear();
      drawCharacteristic(st, x, dir, err);
      drawDeviation(st, x, dir, err, worst);
      drawCurveLegend(st);

      const dev = deviation(x, R, err, dir);
      const branch = err.hyst > 0 ? ` (${dir > 0 ? t({ de: 'Hinweg', en: 'way up' }) : t({ de: 'Rückweg', en: 'way down' })})` : '';
      st.readout(`${t({ de: 'ideal', en: 'ideal' })}: ${st.fix(idealOutput(x, R), 2)} V &nbsp;·&nbsp; ${t({ de: 'echt', en: 'real' })}${branch}: <span class="U"><b>${st.fix(realOutput(x, R, err, dir), 2)} V</b></span> &nbsp;·&nbsp; ${t({ de: 'Abweichung', en: 'deviation' })}: <b>${st.fix(dev, 2)} V</b> = <b>${st.fix(percentOfRange(dev, R), 1)} %</b> ${t({ de: 'vom Bereich', en: 'of the range' })} &nbsp;·&nbsp; ${t({ de: 'größte Abweichung', en: 'largest deviation' })}: ${st.fix(worst.dev, 2)} V (${st.fix(percentOfRange(worst.dev, R), 1)} %) ${t({ de: 'bei', en: 'at' })} ${st.fix(worst.x, 0)} °C`);
    });
  },
};

// ------------------------------------------------------------------ animation 2: first-order lag
const AIR = 20, WATER = 80; // °C
const LAG_SPAN = 16; // s shown after the jump
const FIRST_DIP = 1; // s, dips by itself

// 760 × 400
// left  24..250: display box x 40..240, y 32..76 · cable x 140 · probe 90 long, tip y 186 (air) or 316 (water)
//                beaker x 70..210, y 214..340, water from y 232 · "air" text x 24, y 150 · "water" text y 364
// right 340..736: plot y 44..284 (title and legend y 36, ticks y 299, x title y 315) · marker rows y 346, 370
function drawProbe(st, depth, reading, inWater) {
  const { D, C, t } = st;
  const tip = 186 + 130 * depth;
  D.rect(72, 232, 136, 106, { fill: C.hi });
  D.line(72, 232, 208, 232, C.dim, 1.5);
  D.poly([[70, 214], [70, 340], [210, 340], [210, 214]], C.ink, 3);
  D.line(140, 76, 140, tip - 90, C.dim, 2.5);
  D.rect(134, tip - 90, 12, 90, { fill: C.fe, stroke: C.ink, r: 6 });
  D.circle(140, tip - 8, 4, { fill: C.U });
  D.rect(40, 32, 200, 44, { fill: C.panel, stroke: C.ink, lw: 2, r: 6 });
  D.text(t({ de: 'Anzeige', en: 'reading' }), 52, 54, { size: 13, col: C.dim, base: 'middle' });
  D.text(`${st.fix(reading, 1)} °C`, 228, 54, { size: 21, bold: true, align: 'right', base: 'middle', col: C.U });
  D.text(t({ de: 'Luft 20 °C', en: 'air 20 °C' }), 24, 150, { bold: !inWater });
  D.text(t({ de: 'Wasser 80 °C', en: 'water 80 °C' }), 140, 364, { align: 'center', bold: inWater });
}

function drawLagPlot(st, now, move, T) {
  const { D, C, t } = st;
  const m = D.map({ x: 340, y: 44, w: 396, h: 240, x0: -1, x1: LAG_SPAN, y0: 10, y1: 90 });
  D.axes(m, { xt: [0, 4, 8, 12, 16], yt: [20, 40, 60, 80], yl: t({ de: 'Temperatur in °C', en: 'temperature in °C' }), xl: t({ de: 'Zeit seit dem Sprung in s', en: 'time since the jump in s' }) });
  D.legend([[t({ de: 'wahrer Wert', en: 'true value' }), C.ink], [t({ de: 'Anzeige', en: 'reading' }), C.U]], 540, 36);
  const end = Math.min(now, LAG_SPAN);
  const at = (time) => lagReading(move.start, move.target, T, time);
  const truth = [[-1, move.before], [Math.min(0, end), move.before]];
  D.series(m, end > 0 ? [...truth, [0, move.target], [end, move.target]] : truth, C.ink, 2, [7, 5]);
  D.curve(m, at, -1, Math.min(0, end), C.U, 2.8);
  if (end > 0) D.curve(m, at, 0, end, C.U, 2.8);
  [[T, true], [3 * T, false]].forEach(([time, solid]) => {
    if (now < time) return;
    const px = m.X(time), py = m.Y(at(time));
    D.line(px, py, px, m.y + m.h, C.dim, 1.2, [4, 4]);
    if (solid) D.line(m.x, py, px, py, C.dim, 1.2, [4, 4]);
    D.circle(px, py, 6, { fill: solid ? C.bad : C.panel, stroke: C.bad, lw: 2.5 });
  });
  D.circle(348, 342, 6, { fill: C.bad, stroke: C.bad, lw: 2.5 });
  D.text(t({ de: `63 % des Sprungs nach T = ${st.fix(T, 1)} s`, en: `63 % of the jump after T = ${st.fix(T, 1)} s` }), 364, 346);
  D.circle(348, 366, 6, { fill: C.panel, stroke: C.bad, lw: 2.5 });
  D.text(t({ de: `95 % des Sprungs nach 3·T = ${st.fix(3 * T, 1)} s`, en: `95 % of the jump after 3·T = ${st.fix(3 * T, 1)} s` }), 364, 370);
}

const lagAnim = {
  id: 's01-lag',
  title: { de: 'Der Fühler hinkt hinterher', en: 'The probe lags behind' },
  hint: {
    de: 'Echtzeit. Der Fühler taucht von 20 °C Luft in 80 °C warmes Wasser. Vereinfacht: Er ist in Luft gleich schnell wie in Wasser. Ein neues $T$ startet den Versuch noch einmal.',
    en: 'Real time. The probe dips from air at 20 °C into water at 80 °C. Simplified: it is as fast in air as in water. A new $T$ starts the experiment again.',
  },
  height: 400,
  build(st) {
    const { D, t } = st;
    const DIP = { before: AIR, start: AIR, target: WATER };
    const PULL = { before: WATER, start: WATER, target: AIR };
    let move = DIP, now = -FIRST_DIP, depth = 0;
    const tS = st.slider({
      label: { de: 'Zeitkonstante $T$', en: 'Time constant $T$' }, min: 0.2, max: 5, step: 0.1, value: 2, unit: 's',
      on: () => { move = move.target === WATER ? DIP : PULL; now = 0; },
    });
    const go = (next) => {
      st.play();
      if (now >= 0 && next.target === move.target) return; // already there
      const reading = lagReading(move.start, move.target, tS.value, now);
      move = { ...next, start: now < 0 ? next.start : reading };
      now = 0;
    };
    st.button({ de: 'Eintauchen', en: 'Dip' }, () => go(DIP), 'primary');
    st.button({ de: 'Herausziehen', en: 'Pull out' }, () => { if (now >= 0) go(PULL); });

    st.loop((dt) => {
      const T = tS.value;
      now += dt;
      const inWater = now >= 0 ? move.target === WATER : move.before === WATER;
      depth += ((inWater ? 1 : 0) - depth) * Math.min(1, dt * 14);
      const truth = now >= 0 ? move.target : move.before;
      const reading = lagReading(move.start, move.target, T, now);
      D.clear();
      drawProbe(st, depth, reading, inWater);
      drawLagPlot(st, now, move, T);
      st.readout(`${t({ de: 'wahrer Wert', en: 'true value' })}: <b>${st.fix(truth, 0)} °C</b> &nbsp;·&nbsp; ${t({ de: 'Anzeige', en: 'reading' })}: <span class="U"><b>${st.fix(reading, 1)} °C</b></span> &nbsp;·&nbsp; ${t({ de: 'fehlt noch', en: 'still missing' })}: <b>${st.fix(Math.abs(truth - reading), 1)} °C</b> &nbsp;·&nbsp; ${t({ de: 'Zeit seit dem Sprung', en: 'time since the jump' })}: ${st.fix(Math.max(0, now), 1)} s`);
    });
  },
};

// ------------------------------------------------------------------ animation 3: bathtub curve
const YEARS_PER_SECOND = 1.5;
const END_PAUSE = 3; // s before the run starts again
const PHASES = {
  early: { de: 'Frühausfälle: Fertigungsfehler zeigen sich.', en: 'Early failures: production faults show up.' },
  constant: { de: 'Konstante Rate: nur seltene Zufallsausfälle.', en: 'Constant rate: only rare random failures.' },
  wear: { de: 'Verschleiß: Das Material ermüdet.', en: 'Wear-out: the material gets tired.' },
};

// 760 × 380
// left  32..244:  header y 36 · 10 × 10 sensors, pitch 22, size 14, y 60..272 · legend y 306, 330
// right 330..736: plot y 44..294 (title y 36, zone names y 62, ticks y 309, x title y 325) · sentence y 356
function drawFleet(st, alive) {
  const { D, C, t } = st;
  D.text(t({ de: `noch in Betrieb: ${alive} von 100`, en: `still working: ${alive} of 100` }), 32, 36, { size: 14, bold: true });
  for (let k = 0; k < 100; k++) {
    const x = 32 + 22 * (k % 10), y = 60 + 22 * Math.floor(k / 10);
    const works = (k * 37 + 11) % 100 < alive; // fixed shuffled order
    if (works) D.rect(x, y, 14, 14, { fill: C.ok, r: 3 });
    else { D.line(x + 2, y + 2, x + 12, y + 12, C.faint, 1.8); D.line(x + 2, y + 12, x + 12, y + 2, C.faint, 1.8); }
  }
  D.rect(32, 295, 14, 14, { fill: C.ok, r: 3 });
  D.text(t({ de: 'Sensor arbeitet', en: 'sensor works' }), 54, 306);
  D.line(34, 321, 44, 331, C.faint, 1.8); D.line(34, 331, 44, 321, C.faint, 1.8);
  D.text(t({ de: 'Sensor ausgefallen', en: 'sensor has failed' }), 54, 331);
}

const bathtubAnim = {
  id: 's01-badewanne',
  title: { de: 'Die Badewannenkurve', en: 'The bathtub curve' },
  hint: {
    de: 'Erfundene Zahlen für 100 gleiche Sensoren. 20 Jahre laufen im Zeitraffer ab. Sobald du den Regler bewegst, hält der Zeitraffer an.',
    en: 'Invented numbers for 100 equal sensors. 20 years pass in fast motion. As soon as you move the slider, the fast motion stops.',
  },
  height: 380,
  build(st) {
    const { D, C, t } = st;
    let age = 0, running = true, rest = 0;
    const ageS = st.slider({ label: { de: 'Alter', en: 'Age' }, min: 0, max: 20, step: 0.1, value: 0, unit: t({ de: 'Jahre', en: 'years' }), on: (v) => { age = v; running = false; } });
    st.button({ de: 'Von vorn', en: 'From the start' }, () => { age = 0; rest = 0; running = true; st.play(); }, 'primary');

    st.loop((dt) => {
      if (running && dt > 0) {
        if (age < 20) age = Math.min(20, age + YEARS_PER_SECOND * dt);
        else if (rest < END_PAUSE) rest += dt;
        else { age = 0; rest = 0; }
        ageS.set(Number(age.toFixed(1)));
      }
      const alive = Math.round(100 * survival(age));
      D.clear();
      drawFleet(st, alive);
      const m = D.map({ x: 330, y: 44, w: 406, h: 250, x0: 0, x1: 20, y0: 0, y1: 24 });
      D.axes(m, { xt: [0, 5, 10, 15, 20], yt: [0, 5, 10, 15, 20], yl: t({ de: 'Ausfallrate in % pro Jahr', en: 'failure rate in % per year' }), xl: t({ de: 'Alter in Jahren', en: 'age in years' }) });
      D.vline(m, BATHTUB.earlyEnd, C.dim);
      D.vline(m, BATHTUB.wearStart, C.dim);
      const zone = (year, text) => D.text(text, m.X(year) + 7, 62, { size: 12.5, bold: true });
      zone(0, t({ de: 'früh', en: 'early' }));
      zone(BATHTUB.earlyEnd, t({ de: 'konstant', en: 'constant' }));
      zone(BATHTUB.wearStart, t({ de: 'Verschleiß', en: 'wear-out' }));
      D.curve(m, (v) => 100 * failureRate(v), 0, 20, C.ink, 2.8);
      D.dot(m, age, 100 * failureRate(age), C.bad, 6);
      D.text(t(PHASES[lifePhase(age)]), 330, 356, { size: 14, bold: true });
      st.readout(`${t({ de: 'Alter', en: 'age' })}: <b>${st.fix(age, 1)} ${t({ de: 'Jahre', en: 'years' })}</b> &nbsp;·&nbsp; ${t({ de: 'Ausfallrate', en: 'failure rate' })}: <b>${st.fix(100 * failureRate(age), 1)} %</b> ${t({ de: 'pro Jahr', en: 'per year' })} &nbsp;·&nbsp; ${t({ de: 'noch in Betrieb', en: 'still working' })}: <b>${alive}</b> ${t({ de: 'von', en: 'of' })} 100`);
    });
  },
};

// ------------------------------------------------------------------ the sheet
export default {
  id: 's01',
  blocks: [
    h({ de: 'Der perfekte Sensor', en: 'The perfect sensor' }),
    p({
      de: 'Ein <b>Sensor</b> macht aus einer Messgröße ein elektrisches Signal. Aus einer Temperatur wird zum Beispiel eine Spannung. Der perfekte Sensor könnte vier Dinge:',
      en: 'A <b>sensor</b> turns a measured quantity into an electrical signal. A temperature becomes a voltage, for example. The perfect sensor could do four things:',
    }),
    steps({
      de: [
        '<b>Genau:</b> Er zeigt den wahren Wert.',
        '<b>Sofort:</b> Er zeigt ihn ohne Verspätung.',
        '<b>Ohne zu stören:</b> Er verändert die Messgröße nicht. Ein kalter Fühler kühlt aber zum Beispiel eine kleine Tasse Tee ab.',
        '<b>Linear:</b> Doppelte Änderung am Eingang gibt doppelte Änderung am Ausgang, im ganzen Messbereich.',
      ],
      en: [
        '<b>Exact:</b> it shows the true value.',
        '<b>At once:</b> it shows it without delay.',
        '<b>Without disturbing:</b> it does not change the measured quantity. But a cold probe cools a small cup of tea, for example.',
        '<b>Linear:</b> twice the change at the input gives twice the change at the output, over the whole range.',
      ],
    }),
    p({
      de: 'Echte Sensoren verfehlen jeden Punkt ein wenig. <b>Kennwerte</b> sagen, um wie viel.',
      en: 'Real sensors miss each point a little. <b>Characteristic numbers</b> (Kennwerte) say by how much.',
    }),
    p({
      de: 'Das wichtigste Bild ist die <b>Kennlinie</b>. Unten steht die Messgröße $x$, hier in °C. Nach oben steht der Ausgang $y$, hier in V.',
      en: 'The most important picture is the <b>characteristic curve</b> (Kennlinie). The measured quantity $x$ is at the bottom, here in °C. The output $y$ goes upwards, here in V.',
    }),
    anim(curveAnim),
    tryIt({
      de: [
        'Drück <b>Ideal</b>. Beide Linien liegen aufeinander.',
        'Stell nur den <b>Offset</b> auf 0,5 V. Die Abweichung ist überall gleich: 5 % vom Bereich.',
        'Drück <b>Ideal</b>, dann <b>Steigungsfehler</b> auf 10 %. Bei 0 °C stimmt alles, bei 100 °C ist es 1 V zu viel.',
        'Nur <b>Nichtlinearität</b> auf 10 %: Jetzt ist die Abweichung in der Mitte am größten.',
        'Nur <b>Hysterese</b> auf 10 %: Fahr von unten auf 50 °C, dann von oben. Einmal sind es 4,5 V, einmal 5,5 V.',
      ],
      en: [
        'Press <b>Ideal</b>. Both lines lie on top of each other.',
        'Set only the <b>offset</b> to 0.5 V. The deviation is the same everywhere: 5 % of the range.',
        'Press <b>Ideal</b>, then set the <b>gain error</b> to 10 %. At 0 °C all is well, at 100 °C it is 1 V too much.',
        'Only <b>non-linearity</b> at 10 %: now the deviation is largest in the middle.',
        'Only <b>hysteresis</b> at 10 %: go to 50 °C from below, then from above. Once you get 4.5 V, once 5.5 V.',
      ],
    }),

    h({ de: 'Messbereich und Empfindlichkeit', en: 'Measuring range and sensitivity' }),
    p({
      de: 'Der <b>Messbereich</b> geht von $x_0$ bis $x_1$. Nur dort gelten die Angaben des Herstellers. In der Animation ist $x_0 = 0$ °C und $x_1 = 100$ °C.',
      en: 'The <b>measuring range</b> (Messbereich) goes from $x_0$ to $x_1$. The data of the manufacturer only holds there. In the animation $x_0 = 0$ °C and $x_1 = 100$ °C.',
    }),
    p({
      de: 'Die <b>Empfindlichkeit</b> sagt, wie stark der Ausgang auf die Messgröße reagiert. Sie ist die Steigung der Kennlinie.',
      en: 'The <b>sensitivity</b> (Empfindlichkeit) says how strongly the output reacts to the measured quantity. It is the slope of the curve.',
    }),
    formula('$ε = [[Δy|Δx]]$', {
      de: [['ε', 'Empfindlichkeit („epsilon“). Einheit: Ausgang pro Eingang, hier V/°C.'], ['Δ', '„Delta“ heißt Unterschied: zweiter Wert minus erster Wert.'], ['Δy', 'Änderung des Ausgangs, hier in V.'], ['Δx', 'Änderung der Messgröße, hier in °C.']],
      en: [['ε', 'sensitivity (“epsilon”). Unit: output per input, here V/°C.'], ['Δ', '“delta” means difference: second value minus first value.'], ['Δy', 'change of the output, here in V.'], ['Δx', 'change of the measured quantity, here in °C.']],
    }),
    p({
      de: 'Zahlen: $ε = (10 − 0)/(100 − 0) = 0,1$ V/°C. In Worten: Jedes Grad mehr gibt 0,1 V mehr.',
      en: 'Numbers: $ε = (10 − 0)/(100 − 0) = 0.1$ V/°C. In words: each extra degree gives 0.1 V more.',
    }),
    p({
      de: 'Ist die Kennlinie gerade, dann ist $ε$ überall gleich. Ist sie krumm, ändert sich $ε$ von Punkt zu Punkt.',
      en: 'If the curve is straight, $ε$ is the same everywhere. If it is bent, $ε$ changes from point to point.',
    }),
    p({
      de: 'Die <b>Auflösung</b> ist die kleinste Änderung, die man noch erkennt. Zeigt das Messgerät Schritte von 0,01 V, dann sind das $0,01/0,1 = 0,1$ °C. Fein aufgelöst heißt aber nicht genau!',
      en: 'The <b>resolution</b> (Auflösung) is the smallest change that you can still detect. If the meter shows steps of 0.01 V, that is $0.01/0.1 = 0.1$ °C. But a fine resolution does not mean exact!',
    }),

    h({ de: 'Die Messabweichung', en: 'The measurement error' }),
    p({
      de: 'Die <b>Messabweichung</b> ist der Unterschied zwischen dem echten und dem idealen Ausgang. Oft gibt man sie in Prozent vom Bereich an.',
      en: 'The <b>measurement error</b> (Messabweichung) is the difference between the real and the ideal output. It is often given in percent of the range.',
    }),
    formula('$e = y_{ist} − y_{soll}$ &emsp;&emsp; $e_{%} = [[e|y_1 − y_0]]·100 %$', {
      de: [['e', 'Messabweichung in der Einheit des Ausgangs, hier V. Plus heißt: Er zeigt zu viel.'], ['y_{ist}', 'was der echte Sensor ausgibt, in V.'], ['y_{soll}', 'was die ideale Kennlinie sagt, in V.'], ['e_{%}', 'dieselbe Abweichung in Prozent vom Bereich.'], ['y_1 − y_0', 'Spanne des Ausgangs vom Anfang bis zum Ende des Bereichs, hier 10 V.']],
      en: [['e', 'measurement error in the unit of the output, here V. Plus means: it shows too much.'], ['y_{ist}', 'what the real sensor puts out (actual), in V.'], ['y_{soll}', 'what the ideal curve says (target), in V.'], ['e_{%}', 'the same error in percent of the range.'], ['y_1 − y_0', 'span of the output from the start to the end of the range, here 10 V.']],
    }),
    p({
      de: 'Zahlen: Soll sind 6,0 V, der Sensor gibt 6,3 V. Dann ist $e = 6,3 − 6,0 = 0,3$ V. In Prozent: $0,3/10·100 % = 3 %$.',
      en: 'Numbers: the target is 6.0 V, the sensor gives 6.3 V. Then $e = 6.3 − 6.0 = 0.3$ V. In percent: $0.3/10·100 % = 3 %$.',
    }),
    table({
      head: { de: ['Form', 'So sieht es aus', 'Was hilft'], en: ['Shape', 'What it looks like', 'What helps'] },
      rows: [
        [{ de: 'Offset (Nullpunktfehler)', en: 'Offset (Nullpunktfehler)' }, { de: 'Kurve ist überall gleich weit verschoben', en: 'curve is shifted by the same amount everywhere' }, { de: 'Nullpunkt abgleichen', en: 'adjust the zero point' }],
        [{ de: 'Steigungsfehler', en: 'Gain error (Steigungsfehler)' }, { de: 'Kurve ist zu steil oder zu flach', en: 'curve is too steep or too flat' }, { de: 'an einem zweiten Punkt abgleichen', en: 'adjust at a second point' }],
        [{ de: 'Nichtlinearität', en: 'Non-linearity (Nichtlinearität)' }, { de: 'Kurve ist krumm', en: 'curve is bent' }, { de: 'mit einer Tabelle zurückrechnen', en: 'correct it with a table' }],
        [{ de: 'Hysterese', en: 'Hysteresis (Hysterese)' }, { de: 'Hinweg und Rückweg sind verschieden', en: 'way up and way down differ' }, { de: 'besseres Material, weniger Reibung', en: 'better material, less friction' }],
        [{ de: 'Rauschen', en: 'Noise (Rauschen)' }, { de: 'Anzeige zittert bei festem Messwert', en: 'reading trembles at a fixed value' }, { de: 'Mittelwert bilden, filtern (Blatt S10)', en: 'average, filter (sheet S10)' }],
      ],
    }),
    p({
      de: 'Es gibt noch die <b>Drift</b>. Dabei wandert die Kennlinie langsam, über Tage oder mit der Umgebungstemperatur. Dagegen hilft regelmäßiges Nachstellen.',
      en: 'There is also <b>drift</b> (Drift). The curve then moves slowly, over days or with the ambient temperature. Regular readjustment helps against it.',
    }),
    example({
      title: { de: 'Ein Platin-Widerstand als Thermometer', en: 'A platinum resistor as a thermometer' },
      given: {
        de: ['bei 0 °C: 100 Ω', 'bei 100 °C: 138,51 Ω', 'gemessen bei 50 °C: 119,40 Ω'],
        en: ['at 0 °C: 100 Ω', 'at 100 °C: 138.51 Ω', 'measured at 50 °C: 119.40 Ω'],
      },
      steps: {
        de: [
          'Änderung am Ausgang: $Δy = 138,51 − 100 = 38,51$ Ω.',
          'Änderung am Eingang: $Δx = 100 − 0 = 100$ K. Ein Unterschied von 1 K ist so groß wie einer von 1 °C.',
          'Empfindlichkeit: $ε = 38,51/100 = 0,3851$ Ω/K, gerundet 0,385 Ω/K.',
          'Gerade Kennlinie bei 50 °C: $100 + 0,3851·50 = 119,255$ Ω.',
          'Abweichung: $e = 119,40 − 119,255 = 0,145$ Ω.',
          'In Prozent vom Bereich: $0,145/38,51·100 % = 0,38 %$.',
        ],
        en: [
          'Change at the output: $Δy = 138.51 − 100 = 38.51$ Ω.',
          'Change at the input: $Δx = 100 − 0 = 100$ K. A difference of 1 K is as large as one of 1 °C.',
          'Sensitivity: $ε = 38.51/100 = 0.3851$ Ω/K, rounded 0.385 Ω/K.',
          'Straight curve at 50 °C: $100 + 0.3851·50 = 119.255$ Ω.',
          'Deviation: $e = 119.40 − 119.255 = 0.145$ Ω.',
          'In percent of the range: $0.145/38.51·100 % = 0.38 %$.',
        ],
      },
      result: { de: 'Der Widerstand ist fast linear. In der Mitte zeigt er rund 0,4 °C zu viel.', en: 'The resistor is almost linear. In the middle it shows about 0.4 °C too much.' },
    }),

    h({ de: 'Zu spät ist auch falsch', en: 'Late is wrong, too' }),
    p({
      de: 'Ein Fühler muss selbst erst warm werden. Darum folgt die Anzeige einem Sprung nur langsam. Dieses Verhalten nennt man <b>Dynamik</b>.',
      en: 'A probe first has to get warm itself. So the reading follows a jump only slowly. This behaviour is called <b>dynamics</b> (Dynamik).',
    }),
    anim(lagAnim),
    tryIt({
      de: [
        'Warte, bis der volle rote Punkt erscheint. Nach $T = 2$ s zeigt der Fühler 57,9 °C statt 80 °C.',
        'Beim hohlen Punkt nach 6 s sind es 77,0 °C. Fast da, aber noch nicht ganz.',
        'Stell $T$ auf 0,2 s, dann auf 5 s. Wie spät erreicht die Anzeige 95 %?',
        'Zieh den Fühler schon nach einer Sekunde heraus. Den wahren Wert hat er nie gezeigt.',
      ],
      en: [
        'Wait until the solid red dot appears. After $T = 2$ s the probe shows 57.9 °C instead of 80 °C.',
        'At the hollow dot after 6 s it is 77.0 °C. Almost there, but not quite.',
        'Set $T$ to 0.2 s, then to 5 s. How late does the reading reach 95 %?',
        'Pull the probe out after only one second. It never showed the true value.',
      ],
    }),
    formula('$x_a = x_{vor} + Δx·(1 − e^{−t/T})$', {
      de: [['x_a', 'was der Sensor anzeigt, hier in °C.'], ['x_{vor}', 'Wert vor dem Sprung, hier 20 °C.'], ['Δx', 'Höhe des Sprungs, hier $80 − 20 = 60$ °C.'], ['t', 'Zeit seit dem Sprung in s.'], ['T', 'Zeitkonstante in s: So träge ist der Sensor.'], ['e', 'die feste Zahl 2,718. Hier ist sie nicht die Messabweichung.']],
      en: [['x_a', 'what the sensor shows, here in °C.'], ['x_{vor}', 'value before the jump, here 20 °C.'], ['Δx', 'height of the jump, here $80 − 20 = 60$ °C.'], ['t', 'time since the jump in s.'], ['T', 'time constant (Zeitkonstante) in s: how sluggish the sensor is.'], ['e', 'the fixed number 2.718. Here it is not the measurement error.']],
    }),
    p({
      de: 'Zahlen für $t = T$: $e^{−1} = 0,368$, also $1 − 0,368 = 0,632$. Die Anzeige ist $20 + 60·0,632 = 57,9$ °C.',
      en: 'Numbers for $t = T$: $e^{−1} = 0.368$, so $1 − 0.368 = 0.632$. The reading is $20 + 60·0.632 = 57.9$ °C.',
    }),
    table({
      head: { de: ['Zeit nach dem Sprung', 'Anteil vom Sprung'], en: ['Time after the jump', 'Share of the jump'] },
      rows: [
        ['$T$', '63 %'],
        ['$2·T$', '86 %'],
        ['$3·T$', '95 %'],
        ['$5·T$', '99 %'],
      ],
    }),

    h({ de: 'Wie lange hält er?', en: 'How long does it last?' }),
    p({
      de: 'Auch <b>Zuverlässigkeit</b> ist ein Kennwert. Die <b>Ausfallrate</b> sagt, welcher Anteil der Sensoren pro Jahr kaputtgeht. Über das Alter hat sie die Form einer Badewanne.',
      en: '<b>Reliability</b> (Zuverlässigkeit) is a characteristic number, too. The <b>failure rate</b> (Ausfallrate) says which share of the sensors breaks per year. Over the age it has the shape of a bathtub.',
    }),
    anim(bathtubAnim),
    tryIt({
      de: [
        'Lass die 20 Jahre laufen. Wann verschwinden viele Sensoren, wann fast keine?',
        'Stell das Alter auf 3 Jahre. 8 von 100 Sensoren sind schon ausgefallen.',
        'Geh weiter auf 12 Jahre. In diesen 9 Jahren kommen nur 5 dazu.',
      ],
      en: [
        'Let the 20 years run. When do many sensors disappear, and when almost none?',
        'Set the age to 3 years. 8 of 100 sensors have already failed.',
        'Go on to 12 years. In these 9 years only 5 more fail.',
      ],
    }),
    p({
      de: 'Frühausfälle fängt der Hersteller mit einem Probelauf ab. Vor dem Verschleiß tauscht man den Sensor aus. Benutzt wird also der flache Boden der Wanne.',
      en: 'The manufacturer catches early failures with a test run. Before wear-out you replace the sensor. So the flat bottom of the tub is the part you use.',
    }),

    h({ de: 'Welcher Effekt misst was?', en: 'Which effect measures what?' }),
    p({
      de: 'Jeder Sensor nutzt einen physikalischen Effekt. Die nächsten Blätter zeigen die wichtigsten.',
      en: 'Every sensor uses a physical effect. The next sheets show the most important ones.',
    }),
    table({
      head: { de: ['Messgröße', 'Effekt', 'Blatt'], en: ['Quantity', 'Physical effect', 'Sheet'] },
      rows: [
        [{ de: 'Kraft, Druck', en: 'Force, pressure' }, { de: 'Dehnung ändert den Widerstand', en: 'strain changes the resistance' }, 'S02'],
        [{ de: 'schnelle Kraft, schneller Druck', en: 'Fast force, fast pressure' }, { de: 'Kristall gibt unter Druck Ladung ab (piezoelektrisch)', en: 'crystal releases charge under pressure (piezoelectric)' }, 'A13'],
        [{ de: 'Weg', en: 'Position' }, { de: 'Schleifer teilt einen Widerstand, Eisenkern koppelt Spulen', en: 'wiper divides a resistor, iron core couples coils' }, 'S03'],
        [{ de: 'Winkel, Drehzahl', en: 'Angle, speed' }, { de: 'Striche unterbrechen Licht', en: 'lines interrupt light' }, 'S04'],
        [{ de: 'Beschleunigung, Drehrate', en: 'Acceleration, angular rate' }, { de: 'träge Masse lenkt eine Feder aus', en: 'inert mass deflects a spring' }, 'S05'],
        [{ de: 'Temperatur', en: 'Temperature' }, { de: 'Wärme ändert den Widerstand oder erzeugt Thermospannung', en: 'heat changes the resistance or creates a thermoelectric voltage' }, 'S06'],
        [{ de: 'Magnetfeld', en: 'Magnetic field' }, { de: 'Feld schiebt Ladungen zur Seite (Hall-Effekt)', en: 'field pushes charges sideways (Hall effect)' }, 'S07'],
        [{ de: 'Licht', en: 'Light' }, { de: 'Licht setzt Ladungen frei (Photoeffekt)', en: 'light releases charges (photoelectric effect)' }, 'S08'],
        [{ de: 'Durchfluss', en: 'Flow' }, { de: 'Druckunterschied oder Laufzeit von Schall', en: 'pressure difference or transit time of sound' }, 'S09'],
        [{ de: 'Feuchte', en: 'Humidity' }, { de: 'Wasser in einer Schicht ändert die Kapazität', en: 'water in a layer changes the capacitance' }, 'S06'],
      ],
    }),

    note({
      de: [
        'Empfindlichkeit ist die Steigung der Kennlinie: $ε = [[Δy|Δx]]$. Die Einheit gehört dazu.',
        'Messabweichung in Prozent: $[[y_{ist} − y_{soll}|y_1 − y_0]]·100 %$. Formen sind Offset, Steigungsfehler, Nichtlinearität, Hysterese und Rauschen.',
        'Ein träger Sensor zeigt nach $T$ erst 63 % eines Sprungs und nach $3·T$ 95 %.',
      ],
      en: [
        'Sensitivity is the slope of the characteristic curve: $ε = [[Δy|Δx]]$. The unit belongs to it.',
        'Measurement error in percent: $[[y_{ist} − y_{soll}|y_1 − y_0]]·100 %$. Shapes are offset, gain error, non-linearity, hysteresis and noise.',
        'A sluggish sensor shows only 63 % of a jump after $T$ and 95 % after $3·T$.',
      ],
    }),

    quiz([
      {
        q: { de: 'Ein Drucksensor gibt bei 0 bar 0,5 V und bei 10 bar 4,5 V aus. Wie groß ist die Empfindlichkeit?', en: 'A pressure sensor puts out 0.5 V at 0 bar and 4.5 V at 10 bar. How large is the sensitivity?' },
        answer: 0.4, unit: 'V/bar', decimals: 2,
        why: { de: '$Δy = 4,5 − 0,5 = 4$ V und $Δx = 10$ bar. Also $ε = 4/10 = 0,4$ V/bar.', en: '$Δy = 4.5 − 0.5 = 4$ V and $Δx = 10$ bar. So $ε = 4/10 = 0.4$ V/bar.' },
      },
      {
        q: { de: 'Ein Sensor mit Ausgang 0 bis 10 V zeigt 5,15 V. Ideal wären 5,00 V. Wie groß ist die Abweichung in Prozent vom Bereich?', en: 'A sensor with an output of 0 to 10 V shows 5.15 V. Ideal would be 5.00 V. How large is the error in percent of the range?' },
        answer: 1.5, unit: '%', decimals: 1,
        why: { de: '$5,15 − 5,00 = 0,15$ V. Geteilt durch 10 V sind das 0,015, also 1,5 %.', en: '$5.15 − 5.00 = 0.15$ V. Divided by 10 V that is 0.015, so 1.5 %.' },
      },
      {
        q: { de: 'Bei 50 °C zeigt ein Sensor beim Aufheizen weniger an als beim Abkühlen. Wie heißt dieser Fehler?', en: 'At 50 °C a sensor shows less while heating up than while cooling down. What is this error called?' },
        options: { de: ['Offset', 'Hysterese', 'Rauschen', 'Steigungsfehler'], en: ['Offset', 'Hysteresis', 'Noise', 'Gain error'] },
        correct: 1,
        why: { de: 'Hinweg und Rückweg sind verschieden. Genau das ist Hysterese.', en: 'The way up and the way down differ. That is exactly hysteresis.' },
      },
      {
        q: { de: 'Ein Fühler hat $T = 0,8$ s. Nach welcher Zeit zeigt er 95 % eines Sprungs?', en: 'A probe has $T = 0.8$ s. After which time does it show 95 % of a jump?' },
        answer: 2.4, unit: 's', decimals: 1,
        why: { de: '95 % sind nach $3·T$ erreicht: $3·0,8 = 2,4$ s.', en: '95 % is reached after $3·T$: $3·0.8 = 2.4$ s.' },
      },
    ]),
  ],
};
