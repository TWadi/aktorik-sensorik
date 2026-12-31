// S07 — Hall sensor: a field pushes moving charges sideways, the edge charge gives U_H; speed pickup.

import { h, p, anim, formula, tryIt, note, steps, example, quiz, table } from '../core/dsl.js';
import { clamp, Trace } from '../core/draw.js';
import { CARRIERS, HALL_PLATE, hallVoltage, pulseFrequency, speedFromFrequency } from '../physics/hall.js';

// ---------------------------------------------------------------- s07-hall
// Regions (760 x 430):
//   plate from above x 70..470, y 120..300; copper contacts 18 px wide left and right
//     current arrows y 210, x 18..50 and 490..522, label "I" y 196
//   text top left: field y 34, electrons y 56 (x 70..) · probe wires: x 270 -> y 84 / 336 -> x 560
//   meter 560/210 r 20, value x 592..744 y 200..224
//   cross-section x 596..716, centre y 330 (4..40 px high), title y 288, labels y 374 and 394
//   bottom left: status y 376, legend y 404 (x 70..560)
const PL = { x: 70, y: 120, w: 400, h: 180, cy: 210 };
const MET = { x: 560, y: 210, r: 20 };
const U_FULL = hallVoltage(20e-3, 0.5, 0.05e-3, CARRIERS.semi); // largest value the sliders allow
const EDGE_MAX = 14, SETTLE_S = 0.8, NONE = 1e-4;
const V_PX = 110; // drift on the canvas at 20 mA, px/s

/** Square-root scale (keeps the sign), so that small voltages stay visible. */
const squash = (f) => Math.sign(f) * Math.sqrt(Math.abs(f));

/** A charge disc: minus is open, plus is filled. */
function chargeDisc(D, C, x, y, r, plus) {
  D.circle(x, y, r, { fill: plus ? C.ink : C.panel, stroke: C.ink, lw: 1.6 });
  D.text(plus ? '+' : '−', x, y, { size: r * 1.7, bold: true, align: 'center', base: 'middle', col: plus ? C.paper : C.ink });
}

const makeElectrons = (n) => Array.from({ length: n }, (_, k) => ({ x: ((k * 0.618) % 1) * PL.w, y: 38 + (((k * 7) % n) / (n - 1)) * (PL.h - 76), off: 0 }));

const hallAnim = {
  id: 's07-hall',
  title: { de: 'Ein Plättchen im Magnetfeld, von oben gesehen', en: 'A plate in a magnetic field, seen from above' },
  hint: {
    de: 'Schemabild in Zeitlupe. Die Zahl der + und − am Rand wächst mit $U_H$, aber gestaucht, damit auch kleine Werte sichtbar sind. Kupfer hätte in Wirklichkeit Millionen Mal mehr Elektronen, und sie liefen viel langsamer.',
    en: 'Schematic in slow motion. The number of + and − at the edges grows with $U_H$, but compressed, so that small values stay visible. Real copper has millions of times more electrons, and they move much more slowly.',
  },
  height: 430,
  build(st) {
    const { D, C, t, ctx } = st;
    const IS = st.slider({ label: { de: 'Strom $I$', en: 'Current $I$' }, min: -20, max: 20, step: 1, value: 10, unit: 'mA' });
    const BS = st.slider({ label: { de: 'Magnetfeld $B$', en: 'Magnetic field $B$' }, min: -0.5, max: 0.5, step: 0.05, value: 0.1, unit: 'T' });
    const DS = st.slider({ label: { de: 'Dicke $d$', en: 'Thickness $d$' }, min: 0.05, max: 0.5, step: 0.05, value: 0.1, unit: 'mm' });
    const mat = st.select({ label: { de: 'Material', en: 'Material' }, value: 'semi', options: [{ v: 'semi', label: { de: 'Halbleiter', en: 'Semiconductor' } }, { v: 'copper', label: { de: 'Kupfer', en: 'Copper' } }] });
    let edge = 0; // charge at the edges, −1…1, follows the balance value
    let cleared = false;
    st.button({ de: 'Randladung löschen', en: 'Clear edge charge' }, () => { edge = 0; cleared = true; st.play(); }, 'primary');
    const clouds = { semi: makeElectrons(18), copper: makeElectrons(54) };
    const pilot = { x: 170, off: 0 };

    /** Move one electron along the plate; it curves only while the edge charge still builds up. */
    const advance = (e, dt, drift, push, lo, hi, limit) => {
      let x = e.x + drift * dt, off = clamp(e.off + push * dt, -limit, limit);
      if (x < lo || x > hi) { x = x < lo ? hi : lo; off = 0; }
      e.x = x; e.off = off;
    };

    const drawPlate = (B) => {
      const metal = mat.value === 'copper';
      D.rect(PL.x, PL.y, PL.w, PL.h, { fill: C.panel });
      if (metal) { ctx.globalAlpha = 0.28; D.rect(PL.x, PL.y, PL.w, PL.h, { fill: C.cu }); ctx.globalAlpha = 1; }
      if (B !== 0) {
        ctx.globalAlpha = 0.35 + 0.65 * Math.abs(B) / 0.5;
        D.fieldMarks(PL.x, PL.y + 20, PL.w, PL.h - 40, B > 0, { step: 40, col: C.faint });
        ctx.globalAlpha = 1;
      }
      D.rect(PL.x, PL.y, PL.w, PL.h, { stroke: C.ink, lw: 2 });
      [PL.x - 18, PL.x + PL.w].forEach((x) => D.rect(x, PL.y, 18, PL.h, { fill: C.cu, stroke: C.ink, lw: 1.5 }));
    };

    const drawCurrent = (I) => {
      const s = Math.sign(I);
      if (!s) return;
      [[18, 50], [490, 522]].forEach(([a, b]) => {
        D.arrow(s > 0 ? a : b, PL.cy, s > 0 ? b : a, PL.cy, C.i, 3);
        D.text('I', (a + b) / 2, PL.cy - 14, { size: 15, bold: true, align: 'center', col: C.i });
      });
    };

    const drawMeter = (U) => {
      D.wire([[270, PL.y], [270, 84], [MET.x, 84], [MET.x, MET.y - MET.r]], C.ink, 2);
      D.wire([[270, PL.y + PL.h], [270, 336], [MET.x, 336], [MET.x, MET.y + MET.r]], C.ink, 2);
      D.node(270, PL.y); D.node(270, PL.y + PL.h);
      D.meter(MET.x, MET.y, MET.r, 'V', { col: C.U });
      const nano = mat.value === 'copper';
      D.text('U_H', 592, MET.y - 10, { size: 15, bold: true, col: C.U });
      D.text(`${st.fix(U * (nano ? 1e9 : 1e3), 2)} ${nano ? 'nV' : 'mV'}`, 592, MET.y + 14, { size: 19, bold: true, col: C.U });
    };

    const drawEdges = () => {
      const n = Math.round(EDGE_MAX * Math.abs(squash(edge)));
      for (let k = 0; k < n; k++) {
        const x = PL.x + PL.w / 2 + (k % 2 ? 1 : -1) * (Math.floor(k / 2) + 0.5) * 27;
        chargeDisc(D, C, x, PL.y + 11, 7, edge < 0);
        chargeDisc(D, C, x, PL.y + PL.h - 11, 7, edge > 0);
      }
    };

    /** One large electron with both sideways forces. target > 0: the magnetic force points up. */
    const drawPilot = (target) => {
      const x = PL.x + pilot.x, y = PL.cy + pilot.off, s = Math.sign(target);
      chargeDisc(D, C, x, y, 10, false);
      if (Math.abs(target) < NONE) return;
      const len = 14 + 22 * Math.abs(squash(target)), share = clamp(edge / target, 0, 1.3);
      D.arrow(x, y - s * 11, x, y - s * (11 + len), C.M, 3);
      D.text('F_L', x + 9, y - s * Math.max(21, 8 + len), { size: 14, bold: true, base: 'middle', col: C.M, bg: C.panel });
      if (share * len < 4) return;
      D.arrow(x, y + s * 11, x, y + s * (11 + len * share), C.U, 3);
      D.text('F_{el}', x + 9, y + s * Math.max(21, 8 + len * share), { size: 14, bold: true, base: 'middle', col: C.U, bg: C.panel });
    };

    const drawSection = (d) => {
      const hgt = d * 80;
      D.text(t({ de: 'Querschnitt', en: 'cross-section' }), 656, 288, { size: 13, bold: true, align: 'center' });
      D.rect(596, 330 - hgt / 2, 120, hgt, { fill: mat.value === 'copper' ? C.cu : C.fe, stroke: C.ink, lw: 1.2 });
      D.text('d', 724, 330, { size: 14, bold: true, base: 'middle' });
      D.text(`${t({ de: 'Breite', en: 'width' })} b = ${st.fix(HALL_PLATE.b * 1000, 0)} mm`, 656, 374, { size: 13, align: 'center' });
      D.text(`${t({ de: 'Dicke', en: 'thickness' })} d = ${st.fix(d, 2)} mm`, 656, 394, { size: 13, align: 'center' });
    };

    const statusText = (I, B, target) => {
      if (I === 0) return { de: 'Kein Strom: Die Elektronen driften nicht. Keine Kraft.', en: 'No current: the electrons do not drift. No force.' };
      if (B === 0) return { de: 'Kein Feld: Die Elektronen laufen geradeaus.', en: 'No field: the electrons run straight ahead.' };
      if (Math.abs(target) < NONE) return { de: 'Kupfer: Die Elektronen sind sehr langsam. Fast keine Ablenkung.', en: 'Copper: the electrons are very slow. Almost no deflection.' };
      if (Math.abs(edge - target) > 0.05 * Math.abs(target)) return { de: 'Elektronen werden abgelenkt. Am Rand sammelt sich Ladung.', en: 'Electrons are deflected. Charge gathers at the edges.' };
      return { de: 'Gleichgewicht: beide Kräfte gleich groß, die Bahn ist gerade.', en: 'Balance: both forces are equal, the path is straight.' };
    };

    st.loop((dt) => {
      const I = IS.value / 1000, B = Math.round(BS.value * 100) / 100 + 0, d = DS.value, U = hallVoltage(I, B, d / 1000, CARRIERS[mat.value]) + 0;
      const target = U / U_FULL;
      // first frame and slider moves while paused: show the balance at once
      if (dt === 0 && !cleared) edge = target;
      if (dt > 0) { edge += (target - edge) * (1 - Math.exp(-dt / SETTLE_S)); cleared = false; }

      const drift = -(IS.value / 20) * V_PX;
      const lack = Math.abs(target) < NONE ? 0 : clamp((target - edge) / Math.max(Math.abs(target), 0.02), -1.5, 1.5);
      const push = -lack * (18 + 60 * Math.abs(squash(target)));
      const cloud = clouds[mat.value];
      cloud.forEach((e) => advance(e, dt, drift, push, 8, PL.w - 8, 60));
      advance(pilot, dt, drift, push, 24, PL.w - 60, 16);

      D.clear();
      D.text(t(B > 0 ? { de: '× Das Feld B zeigt ins Bild hinein.', en: '× The field B points into the picture.' } : B < 0 ? { de: '⊙ Das Feld B zeigt aus dem Bild heraus.', en: '⊙ The field B points out of the picture.' } : { de: 'Kein Magnetfeld', en: 'No magnetic field' }), PL.x, 34, { size: 13.5, bold: true });
      D.text(t(I > 0 ? { de: 'Elektronen laufen gegen den Strompfeil: nach links.', en: 'Electrons run against the current arrow: to the left.' } : I < 0 ? { de: 'Elektronen laufen gegen den Strompfeil: nach rechts.', en: 'Electrons run against the current arrow: to the right.' } : { de: 'Kein Strom', en: 'No current' }), PL.x, 56, { size: 13, col: C.dim });
      drawPlate(B);
      cloud.forEach((e) => D.circle(PL.x + e.x, PL.y + clamp(e.y + e.off, 28, PL.h - 28), 4, { fill: C.i }));
      drawEdges();
      drawPilot(target);
      drawCurrent(I);
      drawMeter(U);
      drawSection(d);
      D.text(t(statusText(I, B, target)), PL.x, 376, { size: 13.5, bold: true });
      D.legend([[t({ de: 'F_L Lorentzkraft', en: 'F_L Lorentz force' }), C.M], [t({ de: 'F_{el} Kraft der Randladung', en: 'F_{el} force of the edge charge' }), C.U]], PL.x, 404);

      const nano = mat.value === 'copper';
      st.readout(`$U_H = [[A_H·I·B|d]]$ = <span class="U"><b>${st.fix(U * (nano ? 1e9 : 1e3), 2)} ${nano ? 'nV' : 'mV'}</b></span> &nbsp;·&nbsp; <span class="i">I = ${st.fix(IS.value, 0)} mA</span>, B = ${st.fix(B, 2)} T, d = ${st.fix(d, 2)} mm`);
    });
  },
};

// ---------------------------------------------------------------- s07-speed
// Regions (760 x 400):
//   left: wheel centre 180/210, radius 116 -> x 64..296, y 94..326 · caption y 40
//     Hall switch x 306..342, y 188..232, name y 172, state y 254 (x 306..)
//   right: plot x 446..730, y 70..200, axis title y 231 · calculation lines y 276, 306, 336 (x 446..744)
//   bottom left: speed text y 366, centred on 180
const WH = { x: 180, y: 210, R: 116, rm: 92 };
const SLOW = 20, WIN = 200; // time stretched by 20, plot window in real milliseconds
const HALF_ANGLE = (14 * Math.PI) / 180;
const TAU = Math.PI * 2;

/** Smallest angle between a and 0, −π…π. */
const wrap = (a) => a - TAU * Math.round(a / TAU);

const speedAnim = {
  id: 's07-speed',
  title: { de: 'Drehzahl messen mit Magnetrad und Hall-Schalter', en: 'Measuring speed with a magnet wheel and a Hall switch' },
  hint: {
    de: 'Das Rad läuft 20-fach verlangsamt. Die Zeitachse zeigt die echte Zeit in Millisekunden.',
    en: 'The wheel runs 20 times slower than in reality. The time axis shows the real time in milliseconds.',
  },
  height: 400,
  build(st) {
    const { D, C, t } = st;
    const NS = st.slider({ label: { de: 'Drehzahl $N$', en: 'Speed $N$' }, min: 0, max: 600, step: 30, value: 300, unit: '1/min' });
    const zS = st.select({ label: { de: 'Magnete $z$', en: 'Magnets $z$' }, value: 2, options: [{ v: 1, label: '1' }, { v: 2, label: '2' }, { v: 4, label: '4' }] });
    let angle = 0, now = 0, high = null;
    const trace = new Trace(700);

    const sense = () => {
      const z = Number(zS.value);
      return Array.from({ length: z }, (_, k) => wrap(angle + (k * TAU) / z)).some((a) => Math.abs(a) < HALF_ANGLE);
    };

    const drawWheel = (z, on, rpm) => {
      D.circle(WH.x, WH.y, WH.R, { fill: C.shade, stroke: C.ink, lw: 2 });
      for (let k = 0; k < z; k++) {
        const a = angle + (k * TAU) / z;
        D.barMagnet(WH.x + WH.rm * Math.cos(a), WH.y + WH.rm * Math.sin(a), 44, 21, a);
      }
      D.circle(WH.x, WH.y, 9, { fill: C.ink });
      if (rpm > 0) D.arcArrow(WH.x, WH.y, 42, -2.4, -0.7, C.w, 3);
      D.rect(306, 188, 36, 44, { fill: C.panel, stroke: C.ink, lw: 2, r: 3 });
      D.circle(324, 210, 8, { fill: on ? C.ok : C.panel, stroke: C.ink, lw: 1.5 });
      D.text(t({ de: 'Hall-Schalter', en: 'Hall switch' }), 306, 172, { size: 13, bold: true });
      D.text(on ? t({ de: 'ein: 5 V', en: 'on: 5 V' }) : t({ de: 'aus: 0 V', en: 'off: 0 V' }), 306, 254, { size: 13, bold: true, col: C.U });
    };

    st.loop((dt) => {
      const rpm = NS.value, z = Number(zS.value), f = pulseFrequency(rpm, z);
      angle = (angle + ((rpm / 60) * TAU * dt) / SLOW) % TAU;
      now += (dt * 1000) / SLOW;
      const on = sense();
      if (dt > 0 || high === null) {
        if (high !== null && high !== on) trace.push(now, high ? 5 : 0);
        trace.push(now, on ? 5 : 0);
        high = on;
      }

      D.clear();
      D.text(t({ de: 'Jeder Magnet gibt einen Puls', en: 'Each magnet gives one pulse' }), 64, 40, { size: 14, bold: true });
      drawWheel(z, on, rpm);
      D.text(`N = ${st.fix(rpm, 0)} 1/min`, WH.x, 366, { size: 16, bold: true, align: 'center', col: C.w });

      const m = D.map({ x: 446, y: 70, w: 284, h: 130, x0: -WIN, x1: 0, y0: -0.5, y1: 6 });
      D.axes(m, { xt: [-200, -150, -100, -50, 0], yt: [0, 5], xf: (v) => st.fix(v, 0), xl: t({ de: 'Zeit in ms', en: 'time in ms' }), yl: t({ de: 'Ausgang des Schalters in V', en: 'output of the switch in V' }), zero: false });
      D.series(m, trace.pts.map(([x, y]) => [x - now, y]), C.U, 2.6);

      const period = f > 0 ? `${st.fix(1000 / f, 1)} ms` : t({ de: 'keine Pulse', en: 'no pulses' });
      D.text(t({ de: `Zeit von Puls zu Puls: ${period}`, en: `time from pulse to pulse: ${period}` }), 446, 276, { size: 14 });
      D.text(`f = ${st.fix(f, 1)} Hz`, 446, 306, { size: 16, bold: true });
      D.text(`N = 60 · f / z = 60 · ${st.fix(f, 1)} / ${z} = ${st.fix(speedFromFrequency(f, z), 0)} 1/min`, 446, 336, { size: 14, bold: true, col: C.w });
      st.readout(`$N = [[60·f|z]]$ = 60 · ${st.fix(f, 1)} Hz / ${z} = <span class="w"><b>${st.fix(speedFromFrequency(f, z), 0)} 1/min</b></span>`);
    });
  },
};

export default {
  id: 's07',
  blocks: [
    h({ de: 'Ein Feld drückt Ladungen zur Seite', en: 'A field pushes charges sideways' }),
    p({
      de: 'Durch ein dünnes Plättchen fließt Strom. Von oben kommt ein Magnetfeld. Wie auf Blatt A02 drückt die <b>Lorentzkraft</b> die bewegten Ladungen quer zur Bewegung.',
      en: 'A current flows through a thin plate. A magnetic field comes from above. As on sheet A02, the <b>Lorentz force</b> (Lorentzkraft) pushes the moving charges sideways.',
    }),
    p({
      de: 'Ein Rand wird negativ, der andere positiv. Zwischen den Rändern misst man eine Spannung: die <b>Hall-Spannung</b> $U_H$ in Volt. Sie verrät das Magnetfeld.',
      en: 'One edge becomes negative, the other positive. Between the edges you measure a voltage: the <b>Hall voltage</b> $U_H$ in volts. It reveals the magnetic field.',
    }),
    anim(hallAnim),
    tryIt({
      de: [
        'Drück <b>Randladung löschen</b>. Die Elektronen biegen ab und sammeln sich am Rand. Dann laufen sie wieder gerade.',
        'Stell $B$ auf −0,1 T. Das Vorzeichen von $U_H$ dreht sich um. Mit negativem Strom passiert dasselbe.',
        'Halbiere die Dicke $d$ von 0,10 auf 0,05 mm. $U_H$ verdoppelt sich von 6,24 auf 12,48 mV.',
        'Wechsle zu <b>Kupfer</b>. Aus Millivolt werden Nanovolt.',
      ],
      en: [
        'Press <b>Clear edge charge</b>. The electrons bend and gather at the edge. Then they run straight again.',
        'Set $B$ to −0.1 T. The sign of $U_H$ flips. A negative current does the same.',
        'Halve the thickness $d$ from 0.10 to 0.05 mm. $U_H$ doubles from 6.24 to 12.48 mV.',
        'Change to <b>Copper</b>. Millivolts become nanovolts.',
      ],
    }),

    h({ de: 'Zwei Kräfte halten sich die Waage', en: 'Two forces balance each other' }),
    p({
      de: 'Je mehr Elektronen am Rand sitzen, desto stärker stoßen sie die nächsten ab. Irgendwann ist diese elektrische Kraft genau so groß wie die Lorentzkraft. Dann kommt keine Ladung mehr dazu.',
      en: 'The more electrons sit at the edge, the more they repel the next ones. At some point this electric force is exactly as large as the Lorentz force. Then no more charge is added.',
    }),
    formula('$q·E_H = q·v·B$', {
      de: [['q', 'Ladung eines Ladungsträgers, $1,602·10^{-19}$ C (Coulomb). Ein Ladungsträger ist hier ein Elektron.'], ['E_H', 'elektrisches Feld quer durch das Plättchen, in V/m.'], ['v', 'Geschwindigkeit, mit der die Ladungsträger driften, in m/s.'], ['B', 'Magnetfeld (Flussdichte) in Tesla (T).']],
      en: [['q', 'charge of one charge carrier, $1.602·10^{-19}$ C (coulombs). Here a charge carrier is an electron.'], ['E_H', 'electric field across the plate, in V/m.'], ['v', 'speed at which the charge carriers drift, in m/s.'], ['B', 'magnetic field (flux density) in teslas (T).']],
    }),
    p({
      de: 'Links steht die elektrische Kraft, rechts die Lorentzkraft. Beide sind Kräfte in Newton. Jetzt machen wir daraus eine Spannung.',
      en: 'On the left is the electric force, on the right the Lorentz force. Both are forces in newtons. Now we turn this into a voltage.',
    }),
    steps({
      de: [
        'Beide Seiten durch $q$ teilen: $E_H = v·B$.',
        'Spannung ist Feld mal Weg. Der Weg ist die Breite $b$ in Metern: $U_H = E_H·b$.',
        '$E_H$ einsetzen: $U_H = v·B·b$.',
      ],
      en: [
        'Divide both sides by $q$: $E_H = v·B$.',
        'Voltage is field times distance. The distance is the width $b$ in metres: $U_H = E_H·b$.',
        'Insert $E_H$: $U_H = v·B·b$.',
      ],
    }),
    p({
      de: 'Zahlen: Bei $v = 31,2$ m/s und $B = 0,1$ T ist $E_H = 3,12$ V/m. Über 2 mm Breite sind das $3,12·0,002 = 0,00624$ V, also 6,24 mV.',
      en: 'Numbers: with $v = 31.2$ m/s and $B = 0.1$ T we get $E_H = 3.12$ V/m. Across a width of 2 mm this is $3.12·0.002 = 0.00624$ V, so 6.24 mV.',
    }),

    h({ de: 'Vom Strom zur Geschwindigkeit', en: 'From current to speed' }),
    p({
      de: 'Die Geschwindigkeit $v$ kennt niemand. Den Strom $I$ dagegen stellst du ein. Beide hängen zusammen:',
      en: 'Nobody knows the speed $v$. But you set the current $I$ yourself. The two are linked:',
    }),
    formula('$I = q·n·v·b·d$', {
      de: [['I', 'Strom in Ampere: Ladung, die pro Sekunde vorbeikommt.'], ['n', 'Ladungsträgerdichte in 1/m³: So viele freie Ladungsträger stecken in einem Kubikmeter.'], ['b·d', 'Breite mal Dicke: die Querschnittsfläche in m².'], ['d', 'Dicke des Plättchens in m. Das Feld geht durch die Dicke hindurch.']],
      en: [['I', 'current in amperes: charge that passes per second.'], ['n', 'carrier density in 1/m³: this many free charge carriers are in one cubic metre.'], ['b·d', 'width times thickness: the cross-section area in m².'], ['d', 'thickness of the plate in m. The field passes through the thickness.']],
    }),
    p({
      de: 'In Worten: In einer Sekunde rückt ein Block der Länge $v$ vorbei. Sein Volumen ist $v·b·d$. Darin sitzen $n·v·b·d$ Teilchen, und jedes trägt $q$.',
      en: 'In words: in one second a block of length $v$ moves past. Its volume is $v·b·d$. It contains $n·v·b·d$ particles, and each one carries $q$.',
    }),
    steps({
      de: [
        'Nach $v$ umstellen, also durch $q·n·b·d$ teilen: $v = [[I|q·n·b·d]]$.',
        'In $U_H = v·B·b$ einsetzen: $U_H = [[I|q·n·b·d]]·B·b$.',
        '$b$ steht oben und unten. Kürzen: $U_H = [[I·B|q·n·d]]$.',
        'Das Material zusammenfassen: $A_H = [[1|q·n]]$.',
        'Fertig: $U_H = [[A_H·I·B|d]]$.',
      ],
      en: [
        'Solve for $v$, so divide by $q·n·b·d$: $v = [[I|q·n·b·d]]$.',
        'Insert into $U_H = v·B·b$: $U_H = [[I|q·n·b·d]]·B·b$.',
        '$b$ is at the top and at the bottom. Cancel it: $U_H = [[I·B|q·n·d]]$.',
        'Collect the material: $A_H = [[1|q·n]]$.',
        'Done: $U_H = [[A_H·I·B|d]]$.',
      ],
    }),
    formula('$U_H = [[A_H·I·B|d]]$ &emsp;&emsp; $A_H = [[1|q·n]]$', {
      de: [['U_H', 'Hall-Spannung in V.'], ['A_H', 'Hall-Konstante in m³/C. Sie hängt nur vom Material ab.'], ['I', 'Strom durch das Plättchen in A.'], ['B', 'Magnetfeld senkrecht zum Plättchen in T.'], ['d', 'Dicke in m.']],
      en: [['U_H', 'Hall voltage in V.'], ['A_H', 'Hall constant (Hall-Konstante) in m³/C. It depends only on the material.'], ['I', 'current through the plate in A.'], ['B', 'magnetic field at right angles to the plate in T.'], ['d', 'thickness in m.']],
    }),
    p({
      de: 'Die Breite $b$ ist verschwunden. Ein breites Plättchen hat zwar mehr Weg für die Spannung. Dafür laufen die Elektronen darin langsamer. Beides hebt sich auf.',
      en: 'The width $b$ has disappeared. A wide plate has more distance for the voltage. But the electrons run more slowly in it. The two effects cancel.',
    }),
    p({
      de: 'Das <b>Vorzeichen</b> hängt von der Richtung von $I$ und $B$ ab. Auch die Art der Ladungsträger zählt, also negativ oder positiv. Manche Texte schreiben deshalb ein Minus vor die Formel.',
      en: 'The <b>sign</b> depends on the direction of $I$ and $B$. The kind of charge carrier matters too, negative or positive. That is why some texts write a minus in front of the formula.',
    }),
    example({
      title: { de: 'Hall-Spannung eines Halbleiterplättchens', en: 'Hall voltage of a semiconductor plate' },
      given: {
        de: ['$n = 10^{22}$ 1/m³', '$d = 0,1$ mm $= 10^{-4}$ m', '$I = 10$ mA $= 0,01$ A', '$B = 0,1$ T'],
        en: ['$n = 10^{22}$ 1/m³', '$d = 0.1$ mm $= 10^{-4}$ m', '$I = 10$ mA $= 0.01$ A', '$B = 0.1$ T'],
      },
      steps: {
        de: [
          'Unten im Bruch: $q·n = 1,602·10^{-19}·10^{22} = 1602$ C/m³.',
          'Hall-Konstante: $A_H = 1/1602 = 6,24·10^{-4}$ m³/C.',
          'Zähler: $A_H·I·B = 6,24·10^{-4}·0,01·0,1 = 6,24·10^{-7}$.',
          'Durch $d$ teilen: $6,24·10^{-7}/10^{-4} = 6,24·10^{-3}$ V.',
        ],
        en: [
          'Bottom of the fraction: $q·n = 1.602·10^{-19}·10^{22} = 1602$ C/m³.',
          'Hall constant: $A_H = 1/1602 = 6.24·10^{-4}$ m³/C.',
          'Numerator: $A_H·I·B = 6.24·10^{-4}·0.01·0.1 = 6.24·10^{-7}$.',
          'Divide by $d$: $6.24·10^{-7}/10^{-4} = 6.24·10^{-3}$ V.',
        ],
      },
      result: { de: '$U_H = 6,24$ mV. Klein, aber mit einem Verstärker gut messbar.', en: '$U_H = 6.24$ mV. Small, but easy to measure with an amplifier.' },
    }),

    h({ de: 'Warum dünn und warum Halbleiter?', en: 'Why thin and why a semiconductor?' }),
    p({
      de: 'Kupfer hat $8,5·10^{28}$ Elektronen pro m³. Das sind 8,5 Millionen Mal mehr als im Beispiel. Dasselbe Plättchen liefert dann nur 0,73 nV.',
      en: 'Copper has $8.5·10^{28}$ electrons per m³. That is 8.5 million times more than in the example. The same plate then gives only 0.73 nV.',
    }),
    p({
      de: 'Der Grund: Bei so vielen Trägern muss jeder nur kriechen, um 10 mA zu liefern. Wer langsam ist, spürt kaum Lorentzkraft. Ein <b>Halbleiter</b> hat wenige, dafür schnelle Ladungsträger.',
      en: 'The reason: with so many carriers, each one only needs to crawl to deliver 10 mA. A slow carrier feels hardly any Lorentz force. A <b>semiconductor</b> (Halbleiter) has few but fast carriers.',
    }),
    p({
      de: 'Dasselbe gilt für ein <b>dünnes</b> Plättchen: Der Strom muss durch eine kleine Fläche. Die Träger werden schneller, $U_H$ wird größer.',
      en: 'The same holds for a <b>thin</b> plate: the current must pass through a small area. The carriers become faster, and $U_H$ becomes larger.',
    }),

    h({ de: 'Drehzahl zählen', en: 'Counting speed' }),
    p({
      de: 'Ein <b>Hall-Schalter</b> ist ein Hall-Sensor mit eingebautem Vergleicher. Ist das Feld stark genug, schaltet der Ausgang ein. So wird aus jedem Magneten ein sauberer Puls.',
      en: 'A <b>Hall switch</b> (Hall-Schalter) is a Hall sensor with a built-in comparator. If the field is strong enough, the output switches on. So each magnet becomes a clean pulse.',
    }),
    anim(speedAnim),
    tryIt({
      de: [
        'Bei 300 1/min und zwei Magneten kommen 10 Pulse pro Sekunde. Der Abstand ist 100 ms.',
        'Nimm vier Magnete. Die Pulse kommen doppelt so oft. Die berechnete Drehzahl bleibt 300 1/min.',
        'Stell die Drehzahl auf 0. Es kommen keine Pulse mehr.',
      ],
      en: [
        'At 300 1/min and with two magnets, 10 pulses arrive per second. They are 100 ms apart.',
        'Use four magnets. The pulses arrive twice as often. The calculated speed stays 300 1/min.',
        'Set the speed to 0. No more pulses arrive.',
      ],
    }),
    formula('$N = [[60·f|z]]$', {
      de: [['N', 'Drehzahl in Umdrehungen pro Minute (1/min). Hier groß geschrieben, denn klein $n$ ist schon die Trägerdichte.'], ['f', 'Pulse pro Sekunde, also die Frequenz in Hertz (Hz).'], ['z', 'Zahl der Magnete am Rad.'], ['60', 'Sekunden pro Minute.']],
      en: [['N', 'speed in revolutions per minute (1/min). A capital letter here, because small $n$ is already the carrier density.'], ['f', 'pulses per second, so the frequency in hertz (Hz).'], ['z', 'number of magnets on the wheel.'], ['60', 'seconds per minute.']],
    }),
    p({
      de: 'Zahlen: 20 Pulse pro Sekunde bei vier Magneten sind 5 Umdrehungen pro Sekunde. Mal 60 ergibt 300 1/min. Mehr Magnete liefern öfter einen neuen Messwert.',
      en: 'Numbers: 20 pulses per second with four magnets are 5 revolutions per second. Times 60 gives 300 1/min. More magnets deliver a new reading more often.',
    }),

    h({ de: 'Wo Hall-Sensoren sitzen', en: 'Where Hall sensors are used' }),
    table({
      head: { de: ['Aufgabe', 'So geht es'], en: ['Task', 'How it works'] },
      rows: [
        [{ de: 'Magnetfeld messen', en: 'Measure a magnetic field' }, { de: '$I$ bleibt konstant. Dann ist $U_H$ proportional zu $B$.', en: '$I$ stays constant. Then $U_H$ is proportional to $B$.' }],
        [{ de: 'Strom messen ohne Berührung', en: 'Measure current without contact' }, { de: 'Jeder Strom macht ein Feld um seinen Draht. 10 A geben in 1 cm Abstand 0,2 mT. Ein Eisenring verstärkt das.', en: 'Every current makes a field around its wire. 10 A gives 0.2 mT at a distance of 1 cm. An iron ring strengthens it.' }],
        [{ de: 'Rotorlage im BLDC-Motor (Blatt A11)', en: 'Rotor position in the BLDC motor (sheet A11)' }, { de: 'Drei Hall-Schalter melden, welcher Magnetpol gerade vorbeikommt.', en: 'Three Hall switches report which magnet pole is passing.' }],
        [{ de: 'Drehzahl', en: 'Speed' }, { de: 'Pulse zählen, wie in der Animation.', en: 'Count pulses, as in the animation.' }],
        [{ de: 'Näherung, zum Beispiel ein Deckel', en: 'Proximity, for example a lid' }, { de: 'Ein kleiner Magnet im Deckel schaltet den Sensor.', en: 'A small magnet in the lid switches the sensor.' }],
      ],
    }),
    p({
      de: 'Alles funktioniert berührungslos. Nichts reibt, und Staub oder Öl stören kaum.',
      en: 'Everything works without contact. Nothing rubs, and dust or oil hardly matter.',
    }),
    note({
      de: [
        '$U_H = A_H·I·B/d$ mit $A_H = 1/(q·n)$. Die Breite $b$ kommt nicht vor.',
        'Im Gleichgewicht ist die elektrische Kraft so groß wie die Lorentzkraft: $q·E_H = q·v·B$.',
        'Wenige Ladungsträger (Halbleiter) und ein dünnes Plättchen geben viel Spannung.',
      ],
      en: [
        '$U_H = A_H·I·B/d$ with $A_H = 1/(q·n)$. The width $b$ does not appear.',
        'In balance the electric force equals the Lorentz force: $q·E_H = q·v·B$.',
        'Few charge carriers (semiconductor) and a thin plate give a large voltage.',
      ],
    }),
    quiz([
      {
        q: { de: 'Halbleiter mit $A_H = 6,24·10^{-4}$ m³/C, $I = 5$ mA, $B = 0,2$ T, $d = 0,05$ mm. Wie groß ist $U_H$?', en: 'Semiconductor with $A_H = 6.24·10^{-4}$ m³/C, $I = 5$ mA, $B = 0.2$ T, $d = 0.05$ mm. How large is $U_H$?' },
        answer: 12.5, unit: 'mV', decimals: 1,
        why: { de: '$6,24·10^{-4}·0,005·0,2/(5·10^{-5}) = 0,0125$ V, also 12,5 mV.', en: '$6.24·10^{-4}·0.005·0.2/(5·10^{-5}) = 0.0125$ V, so 12.5 mV.' },
      },
      {
        q: { de: 'Ein Plättchen wird doppelt so breit gemacht. Strom, Feld und Dicke bleiben gleich. Was macht $U_H$?', en: 'A plate is made twice as wide. Current, field and thickness stay the same. What does $U_H$ do?' },
        options: { de: ['Sie verdoppelt sich', 'Sie halbiert sich', 'Sie bleibt gleich'], en: ['It doubles', 'It halves', 'It stays the same'] },
        correct: 2,
        why: { de: 'Doppelter Weg, aber halbe Geschwindigkeit. Die Breite kürzt sich heraus.', en: 'Twice the distance, but half the speed. The width cancels out.' },
      },
      {
        q: { de: 'Ein Rad hat 4 Magnete. Der Hall-Schalter liefert 80 Pulse pro Sekunde. Wie groß ist die Drehzahl?', en: 'A wheel has 4 magnets. The Hall switch gives 80 pulses per second. What is the speed?' },
        answer: 1200, unit: '1/min', decimals: 0,
        why: { de: '80 / 4 = 20 Umdrehungen pro Sekunde. Mal 60 ergibt 1200 1/min.', en: '80 / 4 = 20 revolutions per second. Times 60 gives 1200 1/min.' },
      },
      {
        q: { de: 'Warum baut man Hall-Sensoren nicht aus Kupfer?', en: 'Why are Hall sensors not made of copper?' },
        options: {
          de: ['Kupfer hat zu viele Ladungsträger, darum ist die Spannung winzig', 'Kupfer leitet zu schlecht', 'Kupfer ist selbst magnetisch'],
          en: ['Copper has too many charge carriers, so the voltage is tiny', 'Copper conducts too poorly', 'Copper is magnetic itself'],
        },
        correct: 0,
        why: { de: 'Großes $n$ macht $A_H = 1/(q·n)$ klein. Es bleiben nur Nanovolt.', en: 'A large $n$ makes $A_H = 1/(q·n)$ small. Only nanovolts remain.' },
      },
    ]),
  ],
};
