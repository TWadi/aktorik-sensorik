// A08 — Transfer function and poles: s-plane, step response, first-order lag, Bode plot.

import { h, p, anim, formula, tryIt, note, steps, example, quiz, table } from '../core/dsl.js';
import { clamp, niceTicks } from '../core/draw.js';
import { EXAMPLE_MOTOR, poles, timeConstants, speedGain, inductanceNegligible } from '../physics/dcmotor.js';
import { pt1Step } from '../physics/lti.js';
import { lagFraction, lagResponse, motorStep } from '../physics/design.js';

// local helpers (drawing only): a slider that carries an exponent, and a symmetric-log axis
const two = (x) => Number((10 ** x).toPrecision(2));
const slog = (v) => Math.sign(v) * Math.log10(1 + Math.abs(v));

const RE_TICKS = [[-1e6, '−10^{6}'], [-1e5, '−10^{5}'], [-1e4, '−10^{4}'], [-1000, '−1000'], [-100, '−100'], [-10, '−10'], [0, '0']];
const IM_TICKS = [[-1000, '−1000'], [-100, '−100'], [-10, '−10'], [0, '0'], [10, '10'], [100, '100'], [1000, '1000']];
const RE_U = RE_TICKS.map(([v]) => slog(v));
const IM_U = IM_TICKS.map(([v]) => slog(v));

const polesAnim = {
  id: 'a08-poles',
  title: { de: 'Pole in der s-Ebene und die Sprungantwort', en: 'Poles in the s-plane and the step response' },
  hint: {
    de: 'Die Achsen der s-Ebene sind logarithmisch geteilt. Der Punkt läuft in Zeitlupe über die Sprungantwort.',
    en: 'The axes of the s-plane have a logarithmic scale. The dot runs along the step response in slow motion.',
  },
  height: 430,
  build(st) {
    const { D, C, t } = st;
    let sweep = 0;
    const lS = st.slider({ label: { de: 'Induktivität $L$', en: 'Inductance $L$' }, min: -2, max: 2, step: 0.05, value: -0.4, fmt: (x) => `${st.num(two(x), 2)} mH` });
    const jS = st.slider({ label: { de: 'Trägheit $J$', en: 'Inertia $J$' }, min: -0.7, max: 0.7, step: 0.05, value: 0, fmt: (x) => `× ${st.num(two(x), 2)}` });
    const rS = st.slider({ label: { de: 'Widerstand $R$', en: 'Resistance $R$' }, min: 2, max: 10, step: 0.5, value: 5, unit: 'Ω' });

    const cross = (x, y, col) => {
      D.line(x - 6, y - 6, x + 6, y + 6, col, 2.6);
      D.line(x - 6, y + 6, x + 6, y - 6, col, 2.6);
    };
    const fmtPole = (v) => (Math.abs(v) >= 1000 ? st.fix(v, 0) : st.num(v, 3));

    // left 62..332: s-plane (y 56..326), key at y 396 · right 420..736: step response (y 56..326), key at y 396
    st.loop((dt) => {
      const P = { ...EXAMPLE_MOTOR, L: two(lS.value) * 1e-3, J: EXAMPLE_MOTOR.J * two(jS.value), R: rS.value };
      const [pa, pb] = poles(P);
      const complex = pa[1] !== 0;
      const { tau } = timeConstants(P);
      const K = speedGain(P);
      const tEnd = 6 * Math.max(tau, -1 / Math.max(pa[0], pb[0]));
      sweep = (sweep + dt / 6) % 1;
      const tNow = Math.min(1, sweep * 1.2) * tEnd;

      D.clear();
      // --- s-plane
      const ms = D.map({ x: 62, y: 56, w: 270, h: 270, x0: -6.3, x1: 0.7, y0: -3.6, y1: 3.6 });
      D.axes(ms, {
        xt: RE_U, xf: (u) => RE_TICKS[RE_U.indexOf(u)][1],
        yt: IM_U, yf: (u) => IM_TICKS[IM_U.indexOf(u)][1],
        xl: t({ de: 'Realteil in rad/s (log. Skala)', en: 'real part in rad/s (log scale)' }),
        yl: t({ de: 'Imaginärteil in rad/s (log. Skala)', en: 'imaginary part in rad/s (log scale)' }),
      });
      const xAxis = ms.Y(0), yAxis = ms.X(0);
      D.rect(yAxis, ms.y, ms.x + ms.w - yAxis, ms.h, { fill: C.shade });
      D.hatch(yAxis, ms.y, ms.x + ms.w - yAxis, ms.h, { col: C.faint });
      D.line(yAxis, ms.y, yAxis, ms.y + ms.h, C.ink, 1.5);
      D.text(t({ de: 'links der Achse: stabil', en: 'left of the axis: stable' }), ms.x + 8, ms.y + 16, { size: 12, col: C.dim });
      D.text(complex
        ? t({ de: 'komplexes Polpaar: es schwingt', en: 'complex pole pair: it oscillates' })
        : t({ de: 'zwei reelle Pole: kein Schwingen', en: 'two real poles: no oscillation' }), ms.x + 8, ms.y + ms.h - 8, { size: 12, bold: true });
      D.circle(ms.X(slog(-1 / tau)), xAxis, 9, { stroke: C.dim, lw: 1.5, dash: [3, 3] });
      if (complex) {
        cross(ms.X(slog(pa[0])), ms.Y(slog(pa[1])), C.ink);
        cross(ms.X(slog(pb[0])), ms.Y(slog(pb[1])), C.ink);
      } else {
        const xFast = ms.X(slog(pa[0])), xSlow = ms.X(slog(pb[0]));
        cross(xFast, xAxis, C.i);
        cross(xSlow, xAxis, C.w);
        D.text(t({ de: 'schnell (elektrisch)', en: 'fast (electrical)' }), clamp(xFast, ms.x + 62, yAxis - 62), xAxis - 14, { size: 12, align: 'center' });
        D.text(t({ de: 'langsam (mechanisch)', en: 'slow (mechanical)' }), clamp(xSlow, ms.x + 68, yAxis - 68), xAxis + 28, { size: 12, align: 'center' });
      }
      cross(72, 392, C.ink);
      D.text(t({ de: 'Pol mit L', en: 'pole with L' }), 86, 396, { size: 12 });
      D.circle(190, 392, 9, { stroke: C.dim, lw: 1.5, dash: [3, 3] });
      D.text(t({ de: 'Pol ohne L', en: 'pole without L' }), 206, 396, { size: 12 });

      // --- unit step response
      const mr = D.map({ x: 420, y: 56, w: 316, h: 270, x0: 0, x1: tEnd, y0: 0, y1: 80 });
      D.axes(mr, {
        xt: niceTicks(0, tEnd * 1000, 5).map((v) => v / 1000), xf: (v) => st.num(v * 1000, 3),
        yt: [0, 20, 40, 60, 80], yl: t({ de: 'ω/U in rad/(V·s)', en: 'ω/U in rad/(V·s)' }), xl: 't in ms',
      });
      D.line(mr.X(0), mr.Y(0), mr.X(tau), mr.Y(K), C.faint, 1.2);
      D.hline(mr, K, C.dim, t({ de: 'Endwert K', en: 'final value K' }));
      D.hline(mr, lagFraction(1) * K, C.dim, '63 %');
      D.vline(mr, tau, C.dim, 'τ');
      D.curve(mr, (x) => motorStep(P, x), 0, tEnd, C.w, 3);
      D.curve(mr, (x) => pt1Step(K, tau, x), 0, tEnd, C.ink, 1.6, [6, 4]);
      D.dot(mr, tau, lagFraction(1) * K, C.ink, 3.5);
      D.dot(mr, tNow, motorStep(P, tNow), C.w, 5);
      D.line(420, 392, 436, 392, C.w, 3);
      D.text(t({ de: 'mit L', en: 'with L' }), 442, 396, { size: 12 });
      D.line(510, 392, 526, 392, C.ink, 1.6, [6, 4]);
      D.text(t({ de: 'ohne L', en: 'without L' }), 532, 396, { size: 12 });

      const poleText = complex
        ? `${fmtPole(pa[0])} ± j·${fmtPole(Math.abs(pa[1]))}`
        : `${fmtPole(pa[0])} ${t({ de: 'und', en: 'and' })} ${fmtPole(pb[0])}`;
      const verdict = inductanceNegligible(P)
        ? t({ de: 'Faustregel erfüllt', en: 'rule of thumb met' })
        : t({ de: 'Faustregel nicht erfüllt', en: 'rule of thumb not met' });
      st.readout(`${t({ de: 'Pole', en: 'Poles' })}: <b>${poleText} rad/s</b> &nbsp;·&nbsp; <span class="w">$τ$ = <b>${st.si(tau, 's')}</b></span> &nbsp;·&nbsp; $R/L$ = ${st.num(P.R / P.L, 3)} s⁻¹, $100·C_r/J$ = ${st.num((100 * P.Cr) / P.J, 3)} s⁻¹: <b>${verdict}</b>`);
    });
  },
};

const bodeAnim = {
  id: 'a08-bode',
  title: { de: 'Ein Sinus am Verzögerungsglied: der Frequenzgang', en: 'A sine at the first-order lag: the frequency response' },
  hint: {
    de: 'Die Zeit ist gedehnt: Eine Periode dauert im Bild immer gleich lang. Der schwarze Balken unten zeigt den Verzug zwischen den Scheiteln.',
    en: 'Time is stretched: one period always takes the same time on screen. The black bar at the bottom shows the delay between the peaks.',
  },
  height: 440,
  build(st) {
    const { D, C, t } = st;
    let ph = 0; // phase of the input, in periods
    const fS = st.slider({ label: { de: 'Kreisfrequenz $ω$', en: 'Angular frequency $ω$' }, min: -2, max: 2, step: 0.05, value: 0, fmt: (x) => `${st.num(two(x), 2)} × 1/τ` });
    const tS = st.slider({ label: { de: 'Zeitkonstante $τ$', en: 'Time constant $τ$' }, min: 10, max: 100, step: 0.2, value: 25.4, unit: 'ms' });

    const row = (y, label, frac, col, text) => {
      D.text(label, 56, y + 10, { size: 12.5 });
      D.bar(130, y, 170, 12, frac, col);
      D.text(text, 366, y + 10, { size: 12.5, align: 'right', bold: true });
    };
    const xt = [-1, 0, 1, 2, 3, 4];
    const xf = (v) => (v >= 3 ? `10^{${v}}` : st.num(10 ** v, 1));
    const yf = (v) => st.num(v, 3);

    // left 56..366: sines over time (y 60..330), two bars (y 384..418)
    // right 470..736: magnitude (y 46..176) and phase (y 246..376) over log10(ω)
    st.loop((dt) => {
      const tau = tS.value / 1000;
      const wE = 1 / tau, w = two(fS.value) * wE;
      const g = lagResponse(tau, w);
      const lag = -g.deg / 360; // the output peak comes this share of a period later
      ph = (ph + dt * 0.4) % 1;
      const uIn = (x) => Math.sin(2 * Math.PI * (x + ph));
      const yOut = (x) => g.ratio * Math.sin(2 * Math.PI * (x + ph - lag));

      D.clear();
      // --- time plot, x in periods before "now"
      const m1 = D.map({ x: 56, y: 60, w: 310, h: 270, x0: -2.5, x1: 0, y0: -1.4, y1: 1.4 });
      D.legend([[t({ de: 'Eingang', en: 'input' }), C.U], [t({ de: 'Ausgang', en: 'output' }), C.w]], 56, 30);
      D.axes(m1, {
        xt: [], yt: [-1, 0, 1], yf,
        yl: t({ de: 'Amplitude (Eingang = 1)', en: 'amplitude (input = 1)' }),
        xl: `${t({ de: 'Zeit →   Periode', en: 'time →   period' })} ${st.si((2 * Math.PI) / w, 's')}`,
      });
      D.hline(m1, g.ratio, C.w);
      D.hline(m1, -g.ratio, C.w);
      D.curve(m1, uIn, -2.5, 0, C.U, 2.5);
      D.curve(m1, yOut, -2.5, 0, C.w, 2.5);
      // latest pair of peaks that is fully visible, and the delay between them
      const xi = 0.25 - ph + Math.floor(ph - 0.29 - lag), xo = xi + lag;
      const yb = m1.Y(-1.2);
      D.line(m1.X(xi), m1.Y(1), m1.X(xi), yb, C.U, 1.2, [3, 3]);
      D.line(m1.X(xo), m1.Y(g.ratio), m1.X(xo), yb, C.w, 1.2, [3, 3]);
      D.line(m1.X(xi), yb, m1.X(xo), yb, C.ink, 3);
      D.line(m1.X(xi), yb - 5, m1.X(xi), yb + 5, C.ink, 2);
      D.line(m1.X(xo), yb - 5, m1.X(xo), yb + 5, C.ink, 2);
      D.dot(m1, 0, uIn(0), C.U, 4.5);
      D.dot(m1, 0, yOut(0), C.w, 4.5);
      D.text(`${t({ de: 'Amplitude', en: 'amplitude' })} × ${st.num(g.ratio, 3)}`, m1.x + 8, m1.y + 18, { size: 12.5, bold: true });
      D.text(`${t({ de: 'Phase', en: 'phase' })} ${st.fix(g.deg, 1)}°`, m1.x + m1.w - 8, m1.y + 18, { size: 12.5, bold: true, align: 'right' });
      row(384, t({ de: 'Eingang', en: 'Input' }), 1, C.U, '100 %');
      row(406, t({ de: 'Ausgang', en: 'Output' }), g.ratio, C.w, `${st.num(g.ratio * 100, 3)} %`);

      // --- Bode plot
      const lx = Math.log10(w), lE = Math.log10(wE);
      const mm = D.map({ x: 470, y: 46, w: 266, h: 130, x0: -1, x1: 4, y0: -60, y1: 20 });
      const mp = D.map({ x: 470, y: 246, w: 266, h: 130, x0: -1, x1: 4, y0: -100, y1: 10 });
      D.axes(mm, { xt, xf, yt: [-60, -40, -20, 0, 20], yf, yl: t({ de: 'Betrag in dB · Abfall −20 dB/Dekade', en: 'magnitude in dB · slope −20 dB/decade' }), xl: 'ω in rad/s' });
      D.axes(mp, { xt, xf, yt: [-90, -45, 0], yf, yl: t({ de: 'Phase in ° · −45° bei 1/τ', en: 'phase in ° · −45° at 1/τ' }), xl: 'ω in rad/s' });
      D.curve(mm, (x) => (x < lE ? 0 : -20 * (x - lE)), -1, 4, C.faint, 1.4, [4, 4]);
      D.vline(mm, lE, C.dim, '1/τ');
      D.vline(mp, lE, C.dim);
      D.curve(mm, (x) => lagResponse(tau, 10 ** x).db, -1, 4, C.ink, 2.5);
      D.curve(mp, (x) => lagResponse(tau, 10 ** x).deg, -1, 4, C.ink, 2.5);
      D.dot(mm, lx, g.db, C.w, 5);
      D.dot(mp, lx, g.deg, C.w, 5);

      st.readout(`$ω$ = <b>${st.num(w, 3)} rad/s</b> &nbsp;·&nbsp; ${t({ de: 'Eckfrequenz', en: 'corner frequency' })} $1/τ$ = <b>${st.num(wE, 3)} rad/s</b> &nbsp;·&nbsp; ${t({ de: 'Amplitudenverhältnis', en: 'amplitude ratio' })} <b>${st.num(g.ratio, 3)}</b> = <b>${st.fix(g.db, 1)} dB</b> &nbsp;·&nbsp; ${t({ de: 'Phase', en: 'phase' })} <b>${st.fix(g.deg, 1)}°</b>`);
    });
  },
};

/** Table cell or value that differs only in the decimal sign. */
const dec = (de) => ({ de, en: de.replace(/,/g, '.') });

export default {
  id: 'a08',
  blocks: [
    h({ de: 'Übertragungsfunktion und Pol: die zwei Begriffe', en: 'Transfer function and pole: the two terms' }),
    p({
      de: 'Eine <b>Übertragungsfunktion</b> ist ein Bruch: Ausgang geteilt durch Eingang. Beide Signale sind Laplace-transformiert, darum die großen Buchstaben. Beim Motor geht die Spannung $U$ hinein. Heraus kommt die Drehzahl $Ω$.',
      en: 'A <b>transfer function</b> (Übertragungsfunktion) is a fraction: output divided by input. Both signals are Laplace-transformed, therefore the capital letters. For the motor, the voltage $U$ goes in. The speed $Ω$ comes out.',
    }),
    formula('$G(s) = [[Ω(s)|U(s)]]$', {
      de: [['G(s)', 'Name der Übertragungsfunktion; hier in rad/(V·s), also Drehzahl pro Volt.'], ['Ω(s)', 'Drehzahl nach der Laplace-Transformation, der Ausgang.'], ['U(s)', 'Klemmenspannung nach der Laplace-Transformation, der Eingang.'], ['s', 'Laplace-Variable; Einheit: 1 pro Sekunde. In Blatt A07 hieß sie „ableiten“. Hier setzen wir auch Zahlen für $s$ ein.']],
      en: [['G(s)', 'name of the transfer function; here in rad/(V·s), so speed per volt.'], ['Ω(s)', 'speed after the Laplace transform, the output.'], ['U(s)', 'terminal voltage after the Laplace transform, the input.'], ['s', 'Laplace variable; unit: 1 per second. In sheet A07 it meant “take the derivative”. Here we also insert numbers for $s$.']],
    }),
    p({
      de: 'Ein <b>Pol</b> ist ein Wert von $s$, bei dem der Nenner null wird. Beispiel: $[[10|s + 4]]$. Für $s = −4$ steht unten $−4 + 4 = 0$. Also liegt der Pol bei $−4$.',
      en: 'A <b>pole</b> (Polstelle) is a value of $s$ that makes the denominator zero. Example: $[[10|s + 4]]$. For $s = −4$ the bottom is $−4 + 4 = 0$. So the pole lies at $−4$.',
    }),
    p({
      de: 'Unser Motor hat <b>zwei</b> Pole. Im linken Bild ist jedes Kreuz ein Pol. Das rechte Bild zeigt die Drehzahl nach dem Einschalten, geteilt durch die Spannung.',
      en: 'Our motor has <b>two</b> poles. In the left picture every cross is a pole. The right picture shows the speed after switching on, divided by the voltage.',
    }),
    anim(polesAnim),
    tryIt({
      de: [
        'Lies zuerst die Startwerte ab. Ein Pol liegt bei −12 461 rad/s, der andere bei −39,5 rad/s.',
        'Schieb $L$ ganz nach links. Der schnelle Pol wandert weit nach links. Beide Kurven liegen aufeinander.',
        'Schieb $L$ langsam nach rechts. Bei etwa 32 mH treffen sich die Pole. Danach liegt einer oben und einer unten.',
        'Schieb $L$ ganz nach rechts auf 100 mH. Die Drehzahl schießt etwa 11 % über den Endwert hinaus.',
        'Stell $L$ zurück auf 0,4 mH und verändere $J$. Fast nur der langsame Pol bewegt sich. Mehr Trägheit macht den Hochlauf langsamer.',
      ],
      en: [
        'First read the starting values. One pole is at −12 461 rad/s, the other at −39.5 rad/s.',
        'Move $L$ all the way to the left. The fast pole runs far to the left. Both curves lie on top of each other.',
        'Move $L$ slowly to the right. At about 32 mH the poles meet. After that one lies above and one below.',
        'Move $L$ all the way to the right, to 100 mH. The speed overshoots its final value by about 11 %.',
        'Set $L$ back to 0.4 mH and change $J$. Almost only the slow pole moves. More inertia makes the run-up slower.',
      ],
    }),

    h({ de: 'Was ein Pol über die Zeit verrät', en: 'What a pole tells you about time' }),
    p({
      de: 'Jeder Pol erzeugt einen eigenen Anteil in der Antwort. Ein Pol bei $s = −a$ erzeugt den Anteil $e^{−a·t}$. Dieser Anteil wird mit der Zeit immer kleiner.',
      en: 'Every pole creates its own part of the response. A pole at $s = −a$ creates the part $e^{−a·t}$. This part gets smaller and smaller with time.',
    }),
    formula('$e^{−a·t} = e^{−t/τ} ,   τ = [[1|a]]$', {
      de: [['e', 'feste Zahl, etwa 2,718; die Basis der e-Funktion.'], ['a', 'Abstand des Pols von null, in 1/s.'], ['t', 'Zeit seit dem Einschalten, in s.'], ['τ', 'Zeitkonstante in s (griechisch „tau“): 1 geteilt durch $a$.']],
      en: [['e', 'fixed number, about 2.718; the base of the exponential function.'], ['a', 'distance of the pole from zero, in 1/s.'], ['t', 'time since switching on, in s.'], ['τ', 'time constant (Zeitkonstante) in s, Greek “tau”: 1 divided by $a$.']],
    }),
    p({
      de: 'Mit Zahlen: Ein Pol bei $−4$ hat $a = 4$ pro Sekunde. Also ist $τ = 1/4 = 0,25$ s.',
      en: 'With numbers: a pole at $−4$ has $a = 4$ per second. So $τ = 1/4 = 0.25$ s.',
    }),
    table({
      head: { de: ['Zeit', 'Rechnung', 'So viel ist noch übrig'], en: ['Time', 'Calculation', 'This much is left'] },
      rows: [
        ['$t = 0$', '$e^0 = 1$', '100 %'],
        ['$t = τ$', dec('$e^{−1} = 0,368$'), '37 %'],
        ['$t = 3·τ$', dec('$e^{−3} = 0,050$'), '5 %'],
        ['$t = 5·τ$', dec('$e^{−5} = 0,007$'), dec('0,7 %')],
      ],
    }),
    p({
      de: 'In Worten: Nach $5·τ$ ist der Anteil praktisch verschwunden. Ein Pol weit links hat ein großes $a$ und ein kleines $τ$. Er ist also schnell vorbei.',
      en: 'In words: after $5·τ$ the part has practically vanished. A pole far to the left has a large $a$ and a small $τ$. So it is over quickly.',
    }),
    p({
      de: 'Pole zeichnet man in die <b>s-Ebene</b>. Nach rechts zählt der Realteil, nach oben der Imaginärteil. Ein Imaginärteil entsteht, wenn unter einer Wurzel eine negative Zahl steht. Man schreibt ihn mit $j$, und es gilt $j^2 = −1$.',
      en: 'Poles are drawn in the <b>s-plane</b> (s-Ebene). The real part counts to the right, the imaginary part upwards. An imaginary part appears when there is a negative number under a square root. It is written with $j$, where $j^2 = −1$.',
    }),
    table({
      head: { de: ['Lage', 'Beispiel', 'Anteil', 'Bedeutung'], en: ['Position', 'Example', 'Part', 'Meaning'] },
      rows: [
        [{ de: 'linke Halbebene', en: 'left half plane' }, '$s = −4$', '$e^{−4·t}$', { de: 'Klingt ab: nach 1 s sind 1,8 % übrig. <b>Stabil.</b>', en: 'Decays: after 1 s 1.8 % is left. <b>Stable.</b>' }],
        [{ de: 'rechte Halbebene', en: 'right half plane' }, '$s = +4$', '$e^{+4·t}$', { de: 'Wächst: nach 1 s schon 55-mal so groß. <b>Instabil.</b>', en: 'Grows: after 1 s already 55 times as large. <b>Unstable.</b>' }],
        [{ de: 'komplexes Paar', en: 'complex pair' }, '$s = −4 ± j·30$', { de: '$e^{−4·t}$ mal Sinus', en: '$e^{−4·t}$ times a sine' }, { de: '<b>Schwingt</b> mit 30 rad/s. Der Realteil −4 lässt die Schwingung abklingen.', en: '<b>Oscillates</b> at 30 rad/s. The real part −4 makes the oscillation die out.' }],
      ],
    }),
    p({
      de: 'Ein System ist nur stabil, wenn <b>alle</b> Pole links liegen. Ein einziger Pol rechts genügt, und die Antwort wächst ohne Grenze.',
      en: 'A system is stable only if <b>all</b> poles lie on the left. A single pole on the right is enough to make the response grow without limit.',
    }),

    h({ de: 'Den Bruch auf Standardform bringen', en: 'Bringing the fraction into standard form' }),
    p({
      de: 'Blatt A07 endet mit diesem Bruch. Er beschreibt den Motor ohne Lastmoment:',
      en: 'Sheet A07 ends with this fraction. It describes the motor without load torque:',
    }),
    formula('$[[Ω(s)|U(s)]] = [[k_m|(s·L + R)·(s·J + C_r) + k_e·k_m]]$'),
    table({
      head: { de: ['Zeichen', 'Bedeutung', 'Beispielmotor'], en: ['Symbol', 'Meaning', 'Example motor'] },
      rows: [
        ['$R$', { de: 'Widerstand der Wicklung', en: 'resistance of the winding' }, '5 Ω'],
        ['$L$', { de: 'Induktivität der Wicklung: bremst Änderungen des Stroms', en: 'inductance of the winding: slows down changes of the current' }, dec('0,4 mH = 0,0004 H')],
        ['$k_e$', { de: 'Generatorkonstante: Gegenspannung pro Drehzahl', en: 'generator constant: back-EMF per speed' }, dec('0,024 V·s')],
        ['$k_m$', { de: 'Drehmomentkonstante: Moment pro Strom', en: 'torque constant: torque per current' }, dec('0,024 N·m/A')],
        ['$J$', { de: 'Trägheitsmoment: bremst Änderungen der Drehzahl', en: 'moment of inertia: slows down changes of the speed' }, '$3·10^{-6}$ kg·m²'],
        ['$C_r$', { de: 'Reibkonstante: Reibmoment pro Drehzahl', en: 'friction constant: friction torque per speed' }, '$3·10^{-6}$ N·m·s'],
      ],
    }),
    p({
      de: 'Ziel: Der Nenner soll keine Klammerprodukte mehr haben, und $s^2$ soll allein stehen. Dann kann man die Pole direkt ausrechnen. Wir beginnen nur mit dem Nenner.',
      en: 'Goal: the denominator should have no more products of brackets, and $s^2$ should stand alone. Then the poles can be calculated directly. We begin with the denominator only.',
    }),
    steps({
      de: [
        'Start, nur der Nenner: $(s·L + R)·(s·J + C_r) + k_e·k_m$.',
        'Erst $s·L$ mal die zweite Klammer: $s·L·s·J + s·L·C_r$.',
        '$s$ mal $s$ ist $s^2$. Also: $s^2·J·L + s·L·C_r$.',
        'Dann $R$ mal die zweite Klammer: $s·R·J + C_r·R$.',
        'Alles zusammen: $s^2·J·L + s·L·C_r + s·R·J + C_r·R + k_e·k_m$.',
        'In den zwei mittleren Teilen $s$ ausklammern: $s·(R·J + L·C_r)$.',
        'Nach Potenzen sortiert: $s^2·J·L + s·(R·J + L·C_r) + (k_e·k_m + C_r·R)$.',
      ],
      en: [
        'Start, only the denominator: $(s·L + R)·(s·J + C_r) + k_e·k_m$.',
        'First $s·L$ times the second bracket: $s·L·s·J + s·L·C_r$.',
        '$s$ times $s$ is $s^2$. So: $s^2·J·L + s·L·C_r$.',
        'Then $R$ times the second bracket: $s·R·J + C_r·R$.',
        'All together: $s^2·J·L + s·L·C_r + s·R·J + C_r·R + k_e·k_m$.',
        'Factor out $s$ in the two middle parts: $s·(R·J + L·C_r)$.',
        'Sorted by powers: $s^2·J·L + s·(R·J + L·C_r) + (k_e·k_m + C_r·R)$.',
      ],
    }),
    p({
      de: 'Vor $s^2$ steht noch $J·L$. Das soll weg. Darum teilen wir Zähler <b>und</b> Nenner durch $J·L$. Der Wert des Bruchs bleibt dabei gleich.',
      en: 'There is still $J·L$ in front of $s^2$. It has to go. So we divide numerator <b>and</b> denominator by $J·L$. The value of the fraction stays the same.',
    }),
    steps({
      de: [
        'Zähler: aus $k_m$ wird $[[k_m|J·L]]$.',
        'Teil mit $s^2$: $[[s^2·J·L|J·L]] = s^2$.',
        'Teil mit $s$, erste Hälfte: $[[R·J|J·L]] = [[R|L]]$, denn $J$ kürzt sich.',
        'Teil mit $s$, zweite Hälfte: $[[L·C_r|J·L]] = [[C_r|J]]$, denn $L$ kürzt sich.',
        'Teil ohne $s$: $[[k_e·k_m + C_r·R|J·L]]$. Hier kürzt sich nichts.',
      ],
      en: [
        'Numerator: $k_m$ becomes $[[k_m|J·L]]$.',
        'Part with $s^2$: $[[s^2·J·L|J·L]] = s^2$.',
        'Part with $s$, first half: $[[R·J|J·L]] = [[R|L]]$, because $J$ cancels.',
        'Part with $s$, second half: $[[L·C_r|J·L]] = [[C_r|J]]$, because $L$ cancels.',
        'Part without $s$: $[[k_e·k_m + C_r·R|J·L]]$. Nothing cancels here.',
      ],
    }),
    formula('$[[Ω(s)|U(s)]] = [[k_m/(J·L)|s^2 + s·(R/L + C_r/J) + (k_e·k_m + C_r·R)/(J·L)]]$', {
      de: [['k_m/(J·L)', 'Zähler, eine feste Zahl ohne $s$.'], ['s²', 'steht jetzt allein; die höchste Potenz 2 heißt: zweite Ordnung, also zwei Pole.'], ['R/L', 'wie schnell der elektrische Teil reagiert, in 1/s.'], ['C_r/J', 'wie schnell allein die Reibung den Rotor bremst, in 1/s.'], ['k_e·k_m + C_r·R', 'Gegenspannung und Reibung zusammen, in V²·s²; dieser Ausdruck kommt noch oft vor.']],
      en: [['k_m/(J·L)', 'numerator, a fixed number without $s$.'], ['s²', 'now stands alone; the highest power 2 means: second order, so two poles.'], ['R/L', 'how fast the electrical part reacts, in 1/s.'], ['C_r/J', 'how fast friction alone brakes the rotor, in 1/s.'], ['k_e·k_m + C_r·R', 'back-EMF and friction together, in V²·s²; this expression will come up often.']],
    }),
    p({
      de: 'Mit Zahlen: $[[Ω(s)|U(s)]] = [[20 000 000|s^2 + 12 501·s + 492 500]]$. Das Beispiel weiter unten rechnet den Nenner vor.',
      en: 'With numbers: $[[Ω(s)|U(s)]] = [[20 000 000|s^2 + 12 501·s + 492 500]]$. The example below works out the denominator.',
    }),

    h({ de: 'Die Pole mit der p-q-Formel', en: 'The poles with the p-q formula' }),
    p({
      de: 'Pole machen den Nenner null. Wir lösen also $s^2 + p·s + q = 0$. Dabei ist $p$ die Zahl vor $s$ und $q$ die Zahl ohne $s$.',
      en: 'Poles make the denominator zero. So we solve $s^2 + p·s + q = 0$. Here $p$ is the number in front of $s$, and $q$ is the number without $s$.',
    }),
    formula('$s_{1,2} = −[[p|2]] ± √(([[p|2]])^2 − q)$', {
      de: [['s_{1,2}', 'die zwei Pole, in 1/s oder rad/s; das ist dieselbe Einheit, denn rad zählt als 1.'], ['p', 'beim Motor $R/L + C_r/J$, in 1/s.'], ['q', 'beim Motor $(k_e·k_m + C_r·R)/(J·L)$, in 1/s².'], ['±', 'einmal plus rechnen, einmal minus; das ergibt die zwei Pole.']],
      en: [['s_{1,2}', 'the two poles, in 1/s or rad/s; that is the same unit, because rad counts as 1.'], ['p', 'for the motor $R/L + C_r/J$, in 1/s.'], ['q', 'for the motor $(k_e·k_m + C_r·R)/(J·L)$, in 1/s².'], ['±', 'calculate once with plus, once with minus; this gives the two poles.']],
    }),
    p({
      de: 'Klein geübt: $s^2 + 5·s + 4 = 0$. Dann ist $p/2 = 2,5$ und die Wurzel $√(6,25 − 4) = 1,5$. Die Pole sind $−2,5 + 1,5 = −1$ und $−2,5 − 1,5 = −4$.',
      en: 'A small exercise: $s^2 + 5·s + 4 = 0$. Then $p/2 = 2.5$ and the root is $√(6.25 − 4) = 1.5$. The poles are $−2.5 + 1.5 = −1$ and $−2.5 − 1.5 = −4$.',
    }),
    example({
      title: { de: 'Die zwei Pole des Beispielmotors', en: 'The two poles of the example motor' },
      given: {
        de: ['$R = 5 Ω$', '$L = 0,0004$ H', '$k_e = k_m = 0,024$', '$J = 3·10^{-6}$ kg·m²', '$C_r = 3·10^{-6}$ N·m·s'],
        en: ['$R = 5 Ω$', '$L = 0.0004$ H', '$k_e = k_m = 0.024$', '$J = 3·10^{-6}$ kg·m²', '$C_r = 3·10^{-6}$ N·m·s'],
      },
      steps: {
        de: [
          'Elektrischer Teil: $R/L = 5/0,0004 = 12 500$ 1/s.',
          'Reibungsteil: $C_r/J = 3·10^{-6}/(3·10^{-6}) = 1$ 1/s.',
          'Addieren: $p = 12 500 + 1 = 12 501$ 1/s.',
          'Oberer Teil von $q$: $k_e·k_m + C_r·R = 0,000576 + 0,000015 = 0,000591$.',
          'Unterer Teil von $q$: $J·L = 3·10^{-6}·0,0004 = 1,2·10^{-9}$.',
          'Teilen: $q = 0,000591/(1,2·10^{-9}) = 492 500$ 1/s².',
          'Hälfte von $p$: $p/2 = 6250,5$.',
          'Quadrieren: $6250,5^2 = 39 068 750,25$.',
          '$q$ abziehen: $39 068 750,25 − 492 500 = 38 576 250,25$.',
          'Wurzel ziehen: $√(38 576 250,25) = 6210,978$.',
          'Mit Plus: $s_1 = −6250,5 + 6210,978 = −39,522$ rad/s.',
          'Mit Minus: $s_2 = −6250,5 − 6210,978 = −12 461,478$ rad/s.',
          'Probe: $s_1 + s_2$ muss $−p$ ergeben. $−39,522 − 12 461,478 = −12 501$. Passt.',
        ],
        en: [
          'Electrical part: $R/L = 5/0.0004 = 12 500$ 1/s.',
          'Friction part: $C_r/J = 3·10^{-6}/(3·10^{-6}) = 1$ 1/s.',
          'Add: $p = 12 500 + 1 = 12 501$ 1/s.',
          'Upper part of $q$: $k_e·k_m + C_r·R = 0.000576 + 0.000015 = 0.000591$.',
          'Lower part of $q$: $J·L = 3·10^{-6}·0.0004 = 1.2·10^{-9}$.',
          'Divide: $q = 0.000591/(1.2·10^{-9}) = 492 500$ 1/s².',
          'Half of $p$: $p/2 = 6250.5$.',
          'Square it: $6250.5^2 = 39 068 750.25$.',
          'Subtract $q$: $39 068 750.25 − 492 500 = 38 576 250.25$.',
          'Take the root: $√(38 576 250.25) = 6210.978$.',
          'With plus: $s_1 = −6250.5 + 6210.978 = −39.522$ rad/s.',
          'With minus: $s_2 = −6250.5 − 6210.978 = −12 461.478$ rad/s.',
          'Check: $s_1 + s_2$ must give $−p$. $−39.522 − 12 461.478 = −12 501$. It fits.',
        ],
      },
      result: {
        de: 'Pole bei −39,5 rad/s und −12 461 rad/s. Beide sind negativ und reell: Der Motor ist stabil und schwingt nicht.',
        en: 'Poles at −39.5 rad/s and −12 461 rad/s. Both are negative and real: the motor is stable and does not oscillate.',
      },
    }),
    p({
      de: '<b>Vorsicht beim Runden:</b> Bei $s_1$ ziehst du zwei fast gleiche Zahlen voneinander ab. Mit der gerundeten Wurzel 6200 käme −50,5 heraus statt −39,5. Lass also alle Stellen im Taschenrechner stehen.',
      en: '<b>Careful with rounding:</b> for $s_1$ you subtract two almost equal numbers. With the root rounded to 6200 you would get −50.5 instead of −39.5. So keep all digits in the calculator.',
    }),
    p({
      de: 'Jetzt wird aus jedem Pol eine Zeitkonstante: 1 geteilt durch den Pol ohne Minuszeichen. $1/39,522 = 0,0253$ s und $1/12 461 = 0,0000802$ s.',
      en: 'Now every pole becomes a time constant: 1 divided by the pole without its minus sign. $1/39.522 = 0.0253$ s and $1/12 461 = 0.0000802$ s.',
    }),
    table({
      head: { de: ['Pol', 'Zeitkonstante', 'Vorbei nach 5 Zeitkonstanten', 'Was dort passiert'], en: ['Pole', 'Time constant', 'Over after 5 time constants', 'What happens there'] },
      rows: [
        ['−12 461 rad/s', '80 µs', dec('0,4 ms'), { de: 'Elektrisch, schnell: Der Strom baut sich auf.', en: 'Electrical, fast: the current builds up.' }],
        [dec('−39,5 rad/s'), dec('25,3 ms'), '127 ms', { de: 'Mechanisch, langsam: Der Rotor läuft hoch.', en: 'Mechanical, slow: the rotor runs up.' }],
      ],
    }),
    p({
      de: 'Der langsame Vorgang dauert rund 315-mal so lang wie der schnelle. Darum siehst du beim Hochlauf fast nur den langsamen Pol.',
      en: 'The slow process takes about 315 times as long as the fast one. That is why you see almost only the slow pole during run-up.',
    }),

    h({ de: 'Ohne $L$: nur noch ein Pol', en: 'Without $L$: only one pole left' }),
    p({
      de: 'Der schnelle Pol ist nach 0,4 ms vorbei. Für die Drehzahl spielt er kaum eine Rolle. Also setzen wir $L = 0$ und rechnen neu.',
      en: 'The fast pole is over after 0.4 ms. It hardly matters for the speed. So we set $L = 0$ and calculate again.',
    }),
    steps({
      de: [
        'Start: $[[Ω|U]] = [[k_m|(s·L + R)·(s·J + C_r) + k_e·k_m]]$.',
        '$L = 0$ einsetzen, $s·L$ fällt weg: $[[k_m|R·(s·J + C_r) + k_e·k_m]]$.',
        'Klammer ausmultiplizieren: $[[k_m|s·J·R + C_r·R + k_e·k_m]]$.',
        'Den Teil ohne $s$ kurz $D$ nennen: $D = k_e·k_m + C_r·R$. Dann bleibt $[[k_m|s·J·R + D]]$.',
        'Im Nenner soll eine 1 stehen. Darum Zähler und Nenner durch $D$ teilen.',
        'Zähler: $[[k_m|D]]$. Das nennen wir $K$.',
        'Nenner, Teil ohne $s$: $[[D|D]] = 1$.',
        'Nenner, Teil mit $s$: $s·[[J·R|D]]$. Den Bruch nennen wir $τ$.',
        'Zusammensetzen: $[[Ω|U]] = [[K|1 + s·τ]]$.',
      ],
      en: [
        'Start: $[[Ω|U]] = [[k_m|(s·L + R)·(s·J + C_r) + k_e·k_m]]$.',
        'Insert $L = 0$, $s·L$ disappears: $[[k_m|R·(s·J + C_r) + k_e·k_m]]$.',
        'Multiply out the bracket: $[[k_m|s·J·R + C_r·R + k_e·k_m]]$.',
        'Call the part without $s$ simply $D$: $D = k_e·k_m + C_r·R$. This leaves $[[k_m|s·J·R + D]]$.',
        'We want a 1 in the denominator. So divide numerator and denominator by $D$.',
        'Numerator: $[[k_m|D]]$. We call this $K$.',
        'Denominator, part without $s$: $[[D|D]] = 1$.',
        'Denominator, part with $s$: $s·[[J·R|D]]$. We call the fraction $τ$.',
        'Put it together: $[[Ω|U]] = [[K|1 + s·τ]]$.',
      ],
    }),
    formula('$[[Ω(s)|U(s)]] = [[K|1 + s·τ]]$', {
      de: [['K', 'Verstärkung in rad/(V·s): Enddrehzahl pro Volt.'], ['τ', 'Zeitkonstante in s: wie lange der Hochlauf dauert.'], ['1 + s·τ', 'Nenner mit nur einem $s$: erste Ordnung, also ein Pol.']],
      en: [['K', 'gain (Verstärkung) in rad/(V·s): final speed per volt.'], ['τ', 'time constant in s: how long the run-up takes.'], ['1 + s·τ', 'denominator with only one $s$: first order, so one pole.']],
    }),
    p({
      de: 'So ein System heißt <b>Verzögerungsglied erster Ordnung</b>, kurz PT1. Hier sind seine zwei Kennwerte:',
      en: 'Such a system is called a <b>first-order lag</b> (PT1-Glied). Here are its two key values:',
    }),
    formula('$K = [[k_m|k_e·k_m + C_r·R]]$'),
    p({
      de: 'Mit Zahlen: $K = 0,024/0,000591 = 40,6$ rad/(V·s). Jedes Volt bringt am Ende 40,6 rad/s.',
      en: 'With numbers: $K = 0.024/0.000591 = 40.6$ rad/(V·s). In the end every volt gives 40.6 rad/s.',
    }),
    formula('$τ = [[J·R|k_e·k_m + C_r·R]]$'),
    p({
      de: 'Mit Zahlen: $J·R = 3·10^{-6}·5 = 0,000015$. Also ist $τ = 0,000015/0,000591 = 0,0254$ s, das sind 25,4 ms.',
      en: 'With numbers: $J·R = 3·10^{-6}·5 = 0.000015$. So $τ = 0.000015/0.000591 = 0.0254$ s, which is 25.4 ms.',
    }),
    p({
      de: 'Wo liegt der Pol jetzt? $1 + s·τ = 0$ ergibt $s = −1/τ = −39,4$ rad/s. Mit $L$ waren es −39,5 rad/s. Der Unterschied ist winzig.',
      en: 'Where is the pole now? $1 + s·τ = 0$ gives $s = −1/τ = −39.4$ rad/s. With $L$ it was −39.5 rad/s. The difference is tiny.',
    }),
    p({
      de: '<b>Faustregel:</b> $L$ darf entfallen, wenn $R/L > 100·C_r/J$ gilt. Beim Beispielmotor ist $R/L = 12 500$ und $100·C_r/J = 100$. Die Regel ist klar erfüllt.',
      en: '<b>Rule of thumb:</b> $L$ may be dropped when $R/L > 100·C_r/J$. For the example motor $R/L = 12 500$ and $100·C_r/J = 100$. The rule is clearly met.',
    }),
    p({
      de: 'Die Regel ist grob. Bei $L = 40$ mH ist $R/L = 125$, also knapp erfüllt. Trotzdem sind die Pole dort schon komplex. Bei knappen Werten rechnest du besser die Pole aus.',
      en: 'The rule is coarse. At $L = 40$ mH, $R/L = 125$, so it is just met. Yet the poles are already complex there. For close values, better calculate the poles.',
    }),

    h({ de: 'Die Sprungantwort: Drehzahl über der Zeit', en: 'The step response: speed over time' }),
    p({
      de: 'Der Motor steht. Bei $t = 0$ springt die Spannung von 0 auf $U$. Die Antwort darauf heißt <b>Sprungantwort</b>.',
      en: 'The motor is at rest. At $t = 0$ the voltage jumps from 0 to $U$. The reaction is called the <b>step response</b> (Sprungantwort).',
    }),
    formula('$ω(t) = K·U·(1 − e^{−t/τ})$', {
      de: [['ω(t)', 'Drehzahl zur Zeit $t$, in rad/s.'], ['K·U', 'Enddrehzahl in rad/s, wenn alles eingeschwungen ist.'], ['e^{−t/τ}', 'Anteil, der noch fehlt; er schrumpft von 1 auf 0.'], ['1 − e^{−t/τ}', 'Anteil, der schon erreicht ist; er wächst von 0 auf 1.']],
      en: [['ω(t)', 'speed at time $t$, in rad/s.'], ['K·U', 'final speed in rad/s, when everything has settled.'], ['e^{−t/τ}', 'share that is still missing; it shrinks from 1 to 0.'], ['1 − e^{−t/τ}', 'share already reached; it grows from 0 to 1.']],
    }),
    p({
      de: 'Mit Zahlen: Bei 12 V ist $K·U = 40,609·12 = 487,3$ rad/s. Nach $t = τ$ fehlen noch 0,368. Erreicht sind $487,3·0,632 = 308$ rad/s.',
      en: 'With numbers: at 12 V, $K·U = 40.609·12 = 487.3$ rad/s. After $t = τ$, 0.368 is still missing. The speed is $487.3·0.632 = 308$ rad/s.',
    }),
    p({
      de: 'Kennst du die Drehzahl, kennst du auch den Strom. Ohne $L$ lautet die Masche $U = R·i + k_e·ω$. Erst $k_e·ω$ abziehen, dann durch $R$ teilen:',
      en: 'If you know the speed, you also know the current. Without $L$ the voltage loop is $U = R·i + k_e·ω$. First subtract $k_e·ω$, then divide by $R$:',
    }),
    formula('$i(t) = [[U − k_e·ω(t)|R]]$', {
      de: [['i(t)', 'Strom zur Zeit $t$, in A.'], ['k_e·ω(t)', 'Gegenspannung in V; sie wächst mit der Drehzahl.'], ['U − k_e·ω(t)', 'Spannung, die für den Widerstand $R$ übrig bleibt, in V.']],
      en: [['i(t)', 'current at time $t$, in A.'], ['k_e·ω(t)', 'back-EMF in V; it grows with the speed.'], ['U − k_e·ω(t)', 'voltage that is left for the resistance $R$, in V.']],
    }),
    p({
      de: 'Mit Zahlen bei $t = τ$: Die Gegenspannung ist $0,024·308 = 7,39$ V. Der Strom ist $(12 − 7,39)/5 = 0,92$ A.',
      en: 'With numbers at $t = τ$: the back-EMF is $0.024·308 = 7.39$ V. The current is $(12 − 7.39)/5 = 0.92$ A.',
    }),
    table({
      head: { de: ['Zeit', 'in ms', 'erreicht', 'Drehzahl in rad/s', 'Strom in mA'], en: ['Time', 'in ms', 'reached', 'Speed in rad/s', 'Current in mA'] },
      rows: [
        ['0', '0', '0 %', '0', '2400'],
        ['$τ$', dec('25,4'), dec('63,2 %'), '308', '921'],
        ['$2·τ$', dec('50,8'), dec('86,5 %'), '421', '377'],
        ['$3·τ$', dec('76,1'), dec('95,0 %'), '463', '177'],
        ['$5·τ$', dec('126,9'), dec('99,3 %'), '484', '77'],
        [{ de: 'Ende', en: 'End' }, '–', '100 %', '487', '61'],
      ],
    }),
    p({
      de: 'In Worten: Die Drehzahl steigt, der Strom sinkt. Der Startstrom von 2400 mA gilt nur ohne $L$. In Wirklichkeit braucht der Strom etwa 0,4 ms bis dorthin.',
      en: 'In words: the speed rises, the current falls. The starting current of 2400 mA is only valid without $L$. In reality the current needs about 0.4 ms to get there.',
    }),
    p({
      de: 'Noch ein Tipp zum Zeichnen: Die Tangente im Startpunkt trifft den Endwert genau bei $t = τ$. In der ersten Animation ist sie die dünne Linie.',
      en: 'One more tip for drawing: the tangent at the start hits the final value exactly at $t = τ$. In the first animation it is the thin line.',
    }),

    h({ de: 'Rückwärts: Wann ist eine Drehzahl erreicht?', en: 'Backwards: when is a speed reached?' }),
    p({
      de: 'Jetzt ist $ω$ gegeben und $t$ gesucht. Das $t$ steckt im Exponenten. Der <b>natürliche Logarithmus</b> $ln$ holt es herunter, denn $ln(e^x) = x$.',
      en: 'Now $ω$ is given and we want $t$. The $t$ is hidden in the exponent. The <b>natural logarithm</b> $ln$ brings it down, because $ln(e^x) = x$.',
    }),
    steps({
      de: [
        'Start: $ω = K·U·(1 − e^{−t/τ})$.',
        'Beide Seiten durch $K·U$ teilen: $[[ω|K·U]] = 1 − e^{−t/τ}$.',
        'Auf beiden Seiten $e^{−t/τ}$ addieren: $[[ω|K·U]] + e^{−t/τ} = 1$.',
        'Den Bruch abziehen: $e^{−t/τ} = 1 − [[ω|K·U]]$.',
        'Auf beiden Seiten $ln$ nehmen: $−[[t|τ]] = ln(1 − [[ω|K·U]])$.',
        'Beide Seiten mal $−τ$. Fertig.',
      ],
      en: [
        'Start: $ω = K·U·(1 − e^{−t/τ})$.',
        'Divide both sides by $K·U$: $[[ω|K·U]] = 1 − e^{−t/τ}$.',
        'Add $e^{−t/τ}$ on both sides: $[[ω|K·U]] + e^{−t/τ} = 1$.',
        'Subtract the fraction: $e^{−t/τ} = 1 − [[ω|K·U]]$.',
        'Take $ln$ on both sides: $−[[t|τ]] = ln(1 − [[ω|K·U]])$.',
        'Multiply both sides by $−τ$. Done.',
      ],
    }),
    formula('$t = −τ·ln(1 − [[ω|K·U]])$', {
      de: [['t', 'Zeit bis zur gewünschten Drehzahl, in s.'], ['ω', 'gewünschte Drehzahl in rad/s; sie muss kleiner als $K·U$ sein.'], ['ω/(K·U)', 'Anteil der Enddrehzahl, eine Zahl zwischen 0 und 1.'], ['ln', 'natürlicher Logarithmus, Taste „ln“; bei Zahlen unter 1 ist er negativ.']],
      en: [['t', 'time until the wanted speed is reached, in s.'], ['ω', 'wanted speed in rad/s; it must be smaller than $K·U$.'], ['ω/(K·U)', 'share of the final speed, a number between 0 and 1.'], ['ln', 'natural logarithm, key “ln”; for numbers below 1 it is negative.']],
    }),
    p({
      de: 'Mit Zahlen: Für die halbe Enddrehzahl ist $ln(1 − 0,5) = −0,693$. Also ist $t = 0,693·25,4 = 17,6$ ms. Die zwei Minuszeichen heben sich auf.',
      en: 'With numbers: for half the final speed, $ln(1 − 0.5) = −0.693$. So $t = 0.693·25.4 = 17.6$ ms. The two minus signs cancel.',
    }),
    example({
      title: { de: 'Hochlauf bei 12 V: vorwärts und rückwärts', en: 'Run-up at 12 V: forwards and backwards' },
      given: {
        de: ['$U = 12$ V', '$K = 40,609$ rad/(V·s)', '$τ = 25,38$ ms', '$k_e = 0,024$ V·s', '$R = 5 Ω$'],
        en: ['$U = 12$ V', '$K = 40.609$ rad/(V·s)', '$τ = 25.38$ ms', '$k_e = 0.024$ V·s', '$R = 5 Ω$'],
      },
      steps: {
        de: [
          'Gesucht: Drehzahl und Strom bei $t = 10$ ms. Danach: Wann sind 400 rad/s erreicht?',
          'Endwert: $K·U = 40,609·12 = 487,3$ rad/s.',
          'Exponent: $t/τ = 10/25,38 = 0,394$.',
          'e-Funktion: $e^{−0,394} = 0,674$. So viel fehlt noch.',
          'Erreichter Anteil: $1 − 0,674 = 0,326$.',
          'Drehzahl: $487,3·0,326 = 159$ rad/s.',
          'Gegenspannung: $0,024·159 = 3,8$ V.',
          'Strom: $(12 − 3,8)/5 = 1,64$ A.',
          'Rückwärts, Anteil: $400/487,3 = 0,8208$.',
          'Was noch fehlt: $1 − 0,8208 = 0,1792$.',
          'Logarithmus: $ln(0,1792) = −1,719$.',
          'Zeit: $t = 25,38·1,719 = 43,6$ ms.',
          'Probe: 400 rad/s sind 82 %. Die Zeit muss zwischen $τ$ und $2·τ$ liegen. Passt.',
        ],
        en: [
          'Wanted: speed and current at $t = 10$ ms. After that: when are 400 rad/s reached?',
          'Final value: $K·U = 40.609·12 = 487.3$ rad/s.',
          'Exponent: $t/τ = 10/25.38 = 0.394$.',
          'Exponential function: $e^{−0.394} = 0.674$. This much is still missing.',
          'Share reached: $1 − 0.674 = 0.326$.',
          'Speed: $487.3·0.326 = 159$ rad/s.',
          'Back-EMF: $0.024·159 = 3.8$ V.',
          'Current: $(12 − 3.8)/5 = 1.64$ A.',
          'Backwards, share: $400/487.3 = 0.8208$.',
          'What is still missing: $1 − 0.8208 = 0.1792$.',
          'Logarithm: $ln(0.1792) = −1.719$.',
          'Time: $t = 25.38·1.719 = 43.6$ ms.',
          'Check: 400 rad/s is 82 %. The time must lie between $τ$ and $2·τ$. It fits.',
        ],
      },
      result: {
        de: 'Nach 10 ms: 159 rad/s und 1,64 A. Die 400 rad/s sind nach 43,6 ms erreicht.',
        en: 'After 10 ms: 159 rad/s and 1.64 A. The 400 rad/s are reached after 43.6 ms.',
      },
    }),

    h({ de: 'Strom vorgeben statt Spannung', en: 'Setting the current instead of the voltage' }),
    p({
      de: 'Eine Stromregelung (Blatt A06) gibt den Strom $I$ fest vor. Dann zählt nur noch die Momentengleichung. $R$, $L$ und $k_e$ kommen nicht mehr vor.',
      en: 'A current controller (sheet A06) fixes the current $I$. Then only the torque equation counts. $R$, $L$ and $k_e$ no longer appear.',
    }),
    steps({
      de: [
        'Start mit $M_L = 0$: $s·J·Ω = k_m·I − C_r·Ω$.',
        'Auf beiden Seiten $C_r·Ω$ addieren: $s·J·Ω + C_r·Ω = k_m·I$.',
        'Links $Ω$ ausklammern: $Ω·(s·J + C_r) = k_m·I$.',
        'Durch $I$ und durch die Klammer teilen: $[[Ω|I]] = [[k_m|s·J + C_r]]$.',
        'Zähler und Nenner durch $J$ teilen. Fertig.',
      ],
      en: [
        'Start with $M_L = 0$: $s·J·Ω = k_m·I − C_r·Ω$.',
        'Add $C_r·Ω$ on both sides: $s·J·Ω + C_r·Ω = k_m·I$.',
        'Factor out $Ω$ on the left: $Ω·(s·J + C_r) = k_m·I$.',
        'Divide by $I$ and by the bracket: $[[Ω|I]] = [[k_m|s·J + C_r]]$.',
        'Divide numerator and denominator by $J$. Done.',
      ],
    }),
    formula('$[[Ω(s)|I(s)]] = [[k_m/J|s + C_r/J]]$', {
      de: [['Ω(s)/I(s)', 'Drehzahl pro Strom, in rad/(A·s).'], ['k_m/J', 'Beschleunigung pro Ampere, in rad/(A·s²).'], ['C_r/J', 'der Pol liegt bei $s = −C_r/J$; Einheit 1/s.']],
      en: [['Ω(s)/I(s)', 'speed per current, in rad/(A·s).'], ['k_m/J', 'acceleration per ampere, in rad/(A·s²).'], ['C_r/J', 'the pole lies at $s = −C_r/J$; unit 1/s.']],
    }),
    p({
      de: 'Mit Zahlen: Der Pol liegt bei $−1$ 1/s. Die Zeitkonstante ist $J/C_r = 1$ s. Im Endzustand ($s = 0$) ist die Verstärkung $k_m/C_r = 0,024/(3·10^{-6}) = 8000$ rad/(A·s).',
      en: 'With numbers: the pole lies at $−1$ 1/s. The time constant is $J/C_r = 1$ s. In the final state ($s = 0$) the gain is $k_m/C_r = 0.024/(3·10^{-6}) = 8000$ rad/(A·s).',
    }),
    p({
      de: 'In Worten: 10 mA bringen am Ende $8000·0,01 = 80$ rad/s. Das dauert aber rund 39-mal so lang wie bei fester Spannung. Denn jetzt sinkt der Strom beim Hochlauf nicht mehr. Nur die kleine Reibung begrenzt die Drehzahl.',
      en: 'In words: 10 mA finally give $8000·0.01 = 80$ rad/s. But this takes about 39 times as long as with a fixed voltage. The reason: the current no longer falls during run-up. Only the small friction limits the speed.',
    }),

    h({ de: 'Der Frequenzgang: Sinus hinein, Sinus heraus', en: 'The frequency response: sine in, sine out' }),
    p({
      de: 'Bisher kam ein Sprung in den Motor. Jetzt speisen wir eine Sinusspannung ein. Heraus kommt wieder ein Sinus mit derselben Frequenz. Er ist aber kleiner und kommt später.',
      en: 'So far a step went into the motor. Now we feed in a sine voltage. Out comes a sine with the same frequency again. But it is smaller and comes later.',
    }),
    p({
      de: '<b>Achtung, doppelter Buchstabe:</b> Ab hier ist $ω$ die <b>Kreisfrequenz</b> des Sinus, nicht die Drehzahl. Es gilt $ω = 2·π·f$. Beispiel: $f = 10$ Hz ergibt $ω = 62,8$ rad/s.',
      en: '<b>Watch out, one letter for two things:</b> from here on $ω$ is the <b>angular frequency</b> (Kreisfrequenz) of the sine, not the speed. The relation is $ω = 2·π·f$. Example: $f = 10$ Hz gives $ω = 62.8$ rad/s.',
    }),
    anim(bodeAnim),
    tryIt({
      de: [
        'Schieb die Frequenz ganz nach links. Der Ausgang folgt dem Eingang fast perfekt.',
        'Stell genau $1/τ$ ein. Die Amplitude fällt auf 71 %, das sind −3 dB. Die Phase ist −45°.',
        'Geh auf das Zehnfache von $1/τ$. Es bleiben 10 %, also −20 dB. Der Ausgang hinkt fast eine Viertelperiode hinterher.',
        'Vergrößere $τ$. Die Linie bei $1/τ$ wandert nach links: Ein träger Motor macht schnelle Schwingungen schlechter mit.',
      ],
      en: [
        'Move the frequency all the way to the left. The output follows the input almost perfectly.',
        'Set exactly $1/τ$. The amplitude drops to 71 %, that is −3 dB. The phase is −45°.',
        'Go to ten times $1/τ$. 10 % remain, that is −20 dB. The output lags by almost a quarter period.',
        'Increase $τ$. The line at $1/τ$ moves to the left: a sluggish motor follows fast oscillations less well.',
      ],
    }),
    p({
      de: 'Das rechte Doppelbild heißt <b>Bode-Diagramm</b>. Oben steht der Betrag, unten die Phase. Die Frequenzachse ist logarithmisch: Jeder Teilstrich ist zehnmal so groß wie der vorige.',
      en: 'The double plot on the right is called a <b>Bode plot</b> (Bode-Diagramm). The magnitude is at the top, the phase at the bottom. The frequency axis is logarithmic: every tick is ten times the previous one.',
    }),

    h({ de: 'Dezibel: Faktoren als kurze Zahlen', en: 'Decibels: factors as short numbers' }),
    formula('$A_{dB} = 20·lg(A)$', {
      de: [['A', 'Amplitudenverhältnis ohne Einheit: Amplitude am Ausgang durch Amplitude am Eingang.'], ['lg', 'Logarithmus zur Basis 10, Taste „log“; er fragt: 10 hoch wie viel?'], ['A_{dB}', 'dasselbe Verhältnis in Dezibel (dB).']],
      en: [['A', 'amplitude ratio without a unit: amplitude at the output divided by amplitude at the input.'], ['lg', 'logarithm to base 10, key “log”; it asks: 10 to the power of what?'], ['A_{dB}', 'the same ratio in decibels (dB).']],
    }),
    table({
      head: { de: ['Faktor $A$', 'in dB', 'In Worten'], en: ['Factor $A$', 'in dB', 'In words'] },
      rows: [
        ['10', '20 dB', { de: 'zehnmal so groß', en: 'ten times as large' }],
        ['1', '0 dB', { de: 'unverändert', en: 'unchanged' }],
        [dec('$1/√2 = 0,707$'), '−3 dB', { de: 'auf 71 % gefallen', en: 'dropped to 71 %' }],
        [dec('0,5'), '−6 dB', { de: 'halbiert', en: 'halved' }],
        [dec('0,1'), '−20 dB', { de: 'nur noch ein Zehntel', en: 'only one tenth left' }],
      ],
    }),
    p({
      de: 'Merke dir das Vorzeichen: Plus heißt verstärkt, Minus heißt abgeschwächt. Rechne einmal nach: $lg(0,1) = −1$, also $20·(−1) = −20$ dB.',
      en: 'Remember the sign: plus means amplified, minus means weakened. Check it once: $lg(0.1) = −1$, so $20·(−1) = −20$ dB.',
    }),

    h({ de: 'Betrag und Phase ausrechnen', en: 'Calculating magnitude and phase' }),
    p({
      de: 'Für einen Sinus setzt man $s = j·ω$ in $[[K|1 + s·τ]]$ ein. Das $K$ lassen wir zuerst weg, also $K = 1$. So zeigt es auch die Animation. Daraus folgen zwei Formeln:',
      en: 'For a sine you insert $s = j·ω$ into $[[K|1 + s·τ]]$. We leave out $K$ at first, so $K = 1$. The animation does the same. Two formulas follow from this:',
    }),
    formula('$A = [[1|√(1 + (ω·τ)^2)]]$', {
      de: [['A', 'Betrag, also das Amplitudenverhältnis; ohne Einheit.'], ['ω', 'Kreisfrequenz des Sinus in rad/s.'], ['τ', 'Zeitkonstante des Verzögerungsglieds in s.'], ['ω·τ', 'Zahl ohne Einheit: das Wievielfache von $1/τ$.']],
      en: [['A', 'magnitude (Betrag), so the amplitude ratio; no unit.'], ['ω', 'angular frequency of the sine in rad/s.'], ['τ', 'time constant of the lag in s.'], ['ω·τ', 'number without a unit: how many times $1/τ$.']],
    }),
    formula('$φ = −arctan(ω·τ)$', {
      de: [['φ', 'Phase in Grad, hier nicht der Drehwinkel; 360° sind eine ganze Periode.'], ['−', 'Minus heißt: Der Ausgang kommt später als der Eingang.'], ['arctan', 'Umkehrung des Tangens, Taste „tan⁻¹“; Rechner auf Grad stellen.']],
      en: [['φ', 'phase in degrees, not the angle of rotation here; 360° is one full period.'], ['−', 'minus means: the output comes later than the input.'], ['arctan', 'inverse of the tangent, key “tan⁻¹”; set the calculator to degrees.']],
    }),
    p({
      de: 'Mit Zahlen: Der Beispielmotor bekommt einen Sinus mit $ω = 100$ rad/s. Wir rechnen mit $τ = 0,02538$ s.',
      en: 'With numbers: the example motor gets a sine with $ω = 100$ rad/s. We use $τ = 0.02538$ s.',
    }),
    steps({
      de: [
        'Produkt: $ω·τ = 100·0,02538 = 2,538$.',
        'Quadrat plus 1: $2,538^2 + 1 = 7,44$.',
        'Wurzel: $√(7,44) = 2,728$.',
        'Betrag: $A = 1/2,728 = 0,367$. Nur 37 % der Amplitude bleiben.',
        'In Dezibel: $20·lg(0,367) = −8,7$ dB.',
        'Phase: $φ = −arctan(2,538) = −68,5°$.',
        'Mit $K$: Ein Sinus von 1 V ergibt $40,6·0,367 = 14,9$ rad/s Amplitude.',
      ],
      en: [
        'Product: $ω·τ = 100·0.02538 = 2.538$.',
        'Square plus 1: $2.538^2 + 1 = 7.44$.',
        'Root: $√(7.44) = 2.728$.',
        'Magnitude: $A = 1/2.728 = 0.367$. Only 37 % of the amplitude remains.',
        'In decibels: $20·lg(0.367) = −8.7$ dB.',
        'Phase: $φ = −arctan(2.538) = −68.5°$.',
        'With $K$: a sine of 1 V gives $40.6·0.367 = 14.9$ rad/s amplitude.',
      ],
    }),
    p({
      de: 'Die Frequenz $ω = 1/τ$ heißt <b>Eckfrequenz</b>. Beim Beispielmotor sind das 39,4 rad/s. Darunter bleibt der Betrag fast flach, darüber fällt er. Eine <b>Dekade</b> ist ein Schritt um den Faktor 10 auf der Frequenzachse.',
      en: 'The frequency $ω = 1/τ$ is called the <b>corner frequency</b> (Eckfrequenz). For the example motor it is 39.4 rad/s. Below it the magnitude stays almost flat, above it the magnitude falls. A <b>decade</b> (Dekade) is a step by a factor of 10 on the frequency axis.',
    }),
    table({
      head: { de: ['Kreisfrequenz', 'Betrag', 'in dB', 'Phase'], en: ['Angular frequency', 'Magnitude', 'in dB', 'Phase'] },
      rows: [
        [dec('$0,1/τ$'), dec('0,995'), '0 dB', dec('−5,7°')],
        ['$1/τ$', dec('0,707'), '−3 dB', '−45°'],
        ['$10/τ$', dec('0,100'), '−20 dB', dec('−84,3°')],
        ['$100/τ$', dec('0,010'), '−40 dB', dec('−89,4°')],
      ],
    }),
    p({
      de: 'In Worten: Weit über der Eckfrequenz kostet jede Dekade 20 dB. Man sagt: <b>−20 dB pro Dekade</b>. Die Phase beginnt bei 0°, geht durch −45° und nähert sich −90°.',
      en: 'In words: far above the corner frequency every decade costs 20 dB. We say: <b>−20 dB per decade</b>. The phase starts at 0°, passes through −45° and approaches −90°.',
    }),
    note({
      de: [
        'Pol = Nullstelle des Nenners. Ein Pol bei $−a$ ergibt $e^{−a·t}$ mit $τ = 1/a$. Links ist stabil, ein komplexes Paar schwingt.',
        'Ohne $L$ ist der Motor ein PT1: $K/(1 + s·τ)$. Der Sprung ergibt $ω(t) = K·U·(1 − e^{−t/τ})$, nach $τ$ sind 63 % erreicht.',
        'Bei der Eckfrequenz $1/τ$: −3 dB und −45°. Danach fällt der Betrag mit 20 dB pro Dekade.',
      ],
      en: [
        'Pole = zero of the denominator. A pole at $−a$ gives $e^{−a·t}$ with $τ = 1/a$. Left is stable, a complex pair oscillates.',
        'Without $L$ the motor is a first-order lag: $K/(1 + s·τ)$. The step gives $ω(t) = K·U·(1 − e^{−t/τ})$, after $τ$ 63 % is reached.',
        'At the corner frequency $1/τ$: −3 dB and −45°. After that the magnitude falls by 20 dB per decade.',
      ],
    }),
    quiz([
      {
        q: { de: 'Ein System hat den Nenner $s^2 + 7·s + 10$. Wie groß ist die Zeitkonstante des <b>langsamen</b> Pols?', en: 'A system has the denominator $s^2 + 7·s + 10$. How large is the time constant of the <b>slow</b> pole?' },
        answer: 0.5, unit: 's', decimals: 1,
        why: { de: '$−3,5 ± √(12,25 − 10) = −3,5 ± 1,5$. Die Pole sind $−2$ und $−5$. Langsam ist $−2$, also $1/2 = 0,5$ s.', en: '$−3.5 ± √(12.25 − 10) = −3.5 ± 1.5$. The poles are $−2$ and $−5$. The slow one is $−2$, so $1/2 = 0.5$ s.' },
      },
      {
        q: { de: 'Ein System hat die Pole $−2 ± j·10$. Was macht seine Sprungantwort?', en: 'A system has the poles $−2 ± j·10$. What does its step response do?' },
        options: {
          de: ['Sie schwingt und wächst immer weiter.', 'Sie schwingt und beruhigt sich.', 'Sie steigt ohne Schwingen auf den Endwert.'],
          en: ['It oscillates and keeps growing.', 'It oscillates and settles.', 'It rises to the final value without oscillating.'],
        },
        correct: 1,
        why: { de: 'Das komplexe Paar bedeutet Schwingen. Der Realteil $−2$ liegt links, also klingt die Schwingung ab.', en: 'The complex pair means oscillation. The real part $−2$ lies on the left, so the oscillation dies out.' },
      },
      {
        q: {
          de: 'Der Beispielmotor ($K = 40,6$ rad/(V·s), $τ = 25,4$ ms) bekommt einen Sprung auf <b>6 V</b>. Wie schnell dreht er nach 50,8 ms?',
          en: 'The example motor ($K = 40.6$ rad/(V·s), $τ = 25.4$ ms) gets a step to <b>6 V</b>. How fast does it turn after 50.8 ms?',
        },
        answer: 211, unit: 'rad/s', decimals: 0,
        why: { de: 'Der Endwert ist $40,6·6 = 244$ rad/s. Die Zeit ist $2·τ$. Erreicht sind $1 − e^{−2} = 0,865$, also 211 rad/s.', en: 'The final value is $40.6·6 = 244$ rad/s. The time is $2·τ$. The share reached is $1 − e^{−2} = 0.865$, so 211 rad/s.' },
      },
      {
        q: { de: 'Ein PT1 hat $τ = 20$ ms. Wie groß ist seine Eckfrequenz?', en: 'A first-order lag has $τ = 20$ ms. How large is its corner frequency?' },
        answer: 50, unit: 'rad/s', decimals: 0,
        why: { de: 'Erst in Sekunden umrechnen: 20 ms = 0,02 s. Dann $1/τ = 1/0,02 = 50$ rad/s.', en: 'First convert to seconds: 20 ms = 0.02 s. Then $1/τ = 1/0.02 = 50$ rad/s.' },
      },
    ]),
  ],
};
