// A13 — Piezo actuators: voltage deforms a crystal, force produces charge, stacks add up tiny strokes.

import { h, p, anim, formula, tryIt, note, example, quiz, table } from '../core/dsl.js';
import { clamp, lerp } from '../core/draw.js';
import { PIEZO_D33, piezoStroke, piezoCharge } from '../physics/piezo.js';

// Regions (760 x 440):
//   left 24..350: caption y 30 · crystal centre 200/205: half height 77..113 px, half width 68..82,
//     plates 16 px thick -> outer edges y 76..334 · force arrows y 58..112 and 298..352 (label right
//     of the arrow) · source at x 48 with wires, value x 70..112 · lines y 384 and 406, centred on 200
//   right 366..740, both modes: dial centre 550/196, radius 100 -> panel x 418..682, y 64..240, title y 52
//   right, actuator: wall 366..380, stack 380..566, plate +12, spring to 700, wall 700..714,
//     y 284..366 · stroke mark y 276 · labels y 390
//   right, sensor: wires from the plates over x 384 to the dial, result lines y 290 and 316
const CE = { cx: 200, cy: 205, hh: 95, hw: 75, dh: 18, dw: 7, plate: 16, R: 58 };
const DI = { cx: 550, cy: 196, r: 100 };
const STK = { x: 380, y: 300, h: 50, pxLayer: 0.75, pxUm: 2.4, plate: 12, wall: 700 };
const U_MAX = 150, F_MAX = 100, SWING_HZ = 0.25;

/** Ion positions around the cell centre at rest: angle from the top in degrees and charge sign. */
const IONS = [0, 60, 120, 180, 240, 300].map((a, k) => ({ a: (a * Math.PI) / 180, sign: k % 2 ? 1 : -1 }));

/** Position of an ion when the cell is stretched by e (1 = longest, −1 = most squeezed). */
function ionAt({ a }, e) {
  const x = CE.R * Math.sin(a), y = -CE.R * Math.cos(a);
  const tip = Math.abs(x) < 1;
  return [CE.cx + x - Math.sign(tip ? 0 : x) * CE.dw * e, CE.cy + y + (tip ? Math.sign(y) * CE.dh * e : 0)];
}

/** A charge: plus is a filled disc, minus an open one. */
function charge(D, C, x, y, r, sign) {
  D.circle(x, y, r, { fill: sign > 0 ? C.ink : C.panel, stroke: C.ink, lw: 2 });
  D.text(sign > 0 ? '+' : '−', x, y, { size: r * 1.5, bold: true, align: 'center', base: 'middle', col: sign > 0 ? C.paper : C.ink });
}

/** Needle instrument with numbers. o = { min, max, ticks, value, col, title, shown }. */
function dial(D, C, st, o) {
  const { cx, cy, r } = DI, a0 = Math.PI * 1.12, a1 = Math.PI * 1.88;
  const ang = (v) => lerp(a0, a1, clamp((v - o.min) / (o.max - o.min), 0, 1));
  const at = (v, rad) => [cx + rad * Math.cos(ang(v)), cy + rad * Math.sin(ang(v))];
  D.text(o.title, cx - 132, cy - 144, { size: 13, bold: true });
  D.rect(cx - 132, cy - 132, 264, 176, { fill: C.panel, stroke: C.ink, lw: 1.5, r: 6 });
  D.arc(cx, cy, r, a0, a1, C.dim, 1.5);
  o.ticks.forEach((v) => {
    D.line(...at(v, r - 9), ...at(v, r), C.dim, 1.5);
    D.text(st.fix(v, 0), ...at(v, r + 15), { size: 12, col: C.dim, align: 'center', base: 'middle' });
  });
  D.line(cx, cy, ...at(o.value, r - 12), o.col, 2.6);
  D.circle(cx, cy, 4, { fill: C.ink });
  D.text(o.shown, cx, cy + 30, { size: 17, bold: true, align: 'center', col: o.col });
}

const piezo = {
  id: 'a13-piezo',
  title: { de: 'Ein Kristall als Aktor und als Sensor', en: 'One crystal as actuator and as sensor' },
  hint: {
    de: 'Verformung stark übertrieben: Echte Längen ändern sich nur um etwa ein Tausendstel. Ein gezeichneter Streifen im Stapel steht für zehn Schichten.',
    en: 'Deformation strongly exaggerated: real lengths change only by about one thousandth. One drawn strip in the stack stands for ten layers.',
  },
  height: 440,
  build(st) {
    const { D, C, t } = st;
    let phase = 0;
    const mode = st.select({ label: { de: 'Betrieb', en: 'Mode' }, value: 'act', options: [{ v: 'act', label: { de: 'Aktor', en: 'Actuator' } }, { v: 'sen', label: { de: 'Sensor', en: 'Sensor' } }] });
    const uS = st.slider({ label: { de: 'Aktor: Spannung $U$', en: 'Actuator: voltage $U$' }, min: -20, max: U_MAX, step: 5, value: 100, unit: 'V' });
    const nS = st.slider({ label: { de: 'Aktor: Schichten $n$', en: 'Actuator: layers $n$' }, min: 10, max: 200, step: 10, value: 100, unit: '' });
    const fS = st.slider({ label: { de: 'Sensor: Kraft $F$', en: 'Sensor: force $F$' }, min: 0, max: F_MAX, step: 5, value: 20, unit: 'N' });
    const swing = st.toggle({ label: { de: 'langsam an- und abschwellen', en: 'swell slowly up and down' }, value: false });

    /** Crystal between its two plates. e: stretch, load: −1…1 plate charge (positive: top plate +). */
    const drawCell = (e, load) => {
      const { cx, cy } = CE, hh = CE.hh + CE.dh * e, hw = CE.hw - CE.dw * e;
      D.rect(cx - hw, cy - hh, 2 * hw, 2 * hh, { fill: C.shade, stroke: C.dim, lw: 1.2 });
      const pts = IONS.map((ion) => ionAt(ion, e));
      D.poly(pts, C.faint, 2, { close: true });
      pts.forEach(([x, y], k) => charge(D, C, x, y, 13, IONS[k].sign));
      // centres of the positive and the negative ions: (2/3)·dh·e apart, drawn three times larger
      const shift = CE.dh * e;
      charge(D, C, cx - 9, cy - shift, 6, -1);
      charge(D, C, cx + 9, cy + shift, 6, 1);
      const marks = Math.min(5, Math.ceil(Math.abs(load) * 5 - 1e-9));
      const top = cy - hh - CE.plate, bottom = cy + hh;
      [[top, 1], [bottom, -1]].forEach(([y, side]) => {
        D.rect(cx - 85, y, 170, CE.plate, { fill: C.cu, stroke: C.ink, lw: 1.5 });
        for (let k = 0; k < marks; k++) {
          D.text(load * side > 0 ? '+' : '−', cx + (k - (marks - 1) / 2) * 32, y + CE.plate / 2, { size: 15, bold: true, align: 'center', base: 'middle', col: C.white });
        }
      });
      return { top, bottom: bottom + CE.plate };
    };

    const drawSource = (edge, U) => {
      const yt = edge.top + CE.plate / 2, yb = edge.bottom - CE.plate / 2, x = 48;
      D.wire([[115, yt], [x, yt], [x, CE.cy - 16]]);
      D.wire([[x, CE.cy + 16], [x, yb], [115, yb]]);
      D.source(x, CE.cy, 16);
      D.text(`${st.fix(U, 0)} V`, 70, CE.cy, { size: 13, bold: true, base: 'middle', col: C.U });
    };

    const drawForce = (edge, F) => {
      const len = F > 0 ? 14 + (40 * F) / F_MAX : 0;
      if (len === 0) return;
      D.arrow(CE.cx, edge.top - 4 - len, CE.cx, edge.top - 4, C.M, 4);
      D.arrow(CE.cx, edge.bottom + 4 + len, CE.cx, edge.bottom + 4, C.M, 4);
      D.text('F', CE.cx + 14, edge.top - 4 - len / 2, { size: 14, bold: true, base: 'middle', col: C.M });
      D.text('F', CE.cx + 14, edge.bottom + 4 + len / 2, { size: 14, bold: true, base: 'middle', col: C.M });
    };

    const drawStack = (n, dl) => {
      const { x, y, h: hgt } = STK, len = n * STK.pxLayer, front = x + len + dl * 1e6 * STK.pxUm;
      [[x - 14, x], [STK.wall, STK.wall]].forEach(([wx, edge]) => {
        D.hatch(wx, y - 16, 14, hgt + 32);
        D.line(edge, y - 16, edge, y + hgt + 16, C.ink, 2);
      });
      const strips = n / 10, w = (front - x) / strips;
      for (let k = 0; k < strips; k++) D.rect(x + k * w, y, w, hgt, { fill: k % 2 ? C.pcb : C.panel, stroke: C.cu, lw: 1.5 });
      D.rect(front, y - 8, STK.plate, hgt + 16, { fill: C.fe, stroke: C.ink, lw: 1.5 });
      D.spring(front + STK.plate, y + hgt / 2, STK.wall, y + hgt / 2, { coils: 7, amp: 13 });
      D.line(x + len, y - 32, x + len, y - 10, C.dim, 1.3, [4, 3]);
      D.arrow(x + len, y - 20, front, y - 20, C.w, 2);
      D.text('Δl', Math.max(x + len, front) + 8, y - 20, { size: 13, bold: true, base: 'middle', col: C.w });
      D.text(t({ de: `Stapel: ${n} Schichten`, en: `stack: ${n} layers` }), x, 390, { size: 13 });
      D.text(t({ de: 'Feder: Vorspannung', en: 'spring: preload' }), 714, 390, { size: 13, align: 'right' });
    };

    const lines = (a, b) => {
      D.text(t(a), CE.cx, 384, { size: 13, align: 'center' });
      D.text(t(b), CE.cx, 406, { size: 13, align: 'center', col: C.dim });
    };

    const actuator = (k) => {
      const U = uS.value * k || 0, n = nS.value, dl = piezoStroke(n, PIEZO_D33, U) || 0, um = dl * 1e6;
      D.text(t({ de: 'eine Schicht, stark vergrößert', en: 'one layer, greatly enlarged' }), 24, 30, { size: 13, bold: true });
      drawSource(drawCell(U / U_MAX, U / U_MAX), U);
      dial(D, C, st, { min: -5, max: 15, ticks: [-5, 0, 5, 10, 15], value: um, col: C.w, title: t({ de: 'Hub Δl in µm', en: 'stroke Δl in µm' }), shown: `${st.fix(um, 2)} µm` });
      drawStack(n, dl);
      lines(U > 0 ? { de: 'Die Ionen werden auseinandergezogen.', en: 'The ions are pulled apart.' }
        : U < 0 ? { de: 'Umgekehrte Spannung: etwas kürzer.', en: 'Reversed voltage: slightly shorter.' }
          : { de: 'Keine Spannung: Ruhelänge.', en: 'No voltage: rest length.' }, { de: 'Kleine Kreise: Mitte aller − und aller +', en: 'Small circles: centre of all − and all +' });
      st.readout(`$Δl = n·d_{33}·U$ = ${st.fix(n, 0)} · 500 pm/V · <span class="U">${st.fix(U, 0)} V</span> = <span class="w"><b>${st.fix(um, 2)} µm</b></span> &nbsp;·&nbsp; ${t({ de: 'eine Schicht', en: 'one layer' })}: ${st.fix((um * 1000) / n, 1)} nm`);
    };

    const sensor = (k) => {
      const F = fS.value * k, nC = piezoCharge(PIEZO_D33, F) * 1e9;
      D.text(t({ de: 'ein Element, stark vergrößert', en: 'one element, greatly enlarged' }), 24, 30, { size: 13, bold: true });
      const edge = drawCell(-F / F_MAX || 0, F / F_MAX);
      const yt = edge.top + CE.plate / 2, yb = edge.bottom - CE.plate / 2;
      D.wire([[285, yt], [384, yt], [384, 150], [418, 150]]);
      D.wire([[285, yb], [384, yb], [384, 210], [418, 210]]);
      drawForce(edge, F);
      dial(D, C, st, { min: 0, max: 50, ticks: [0, 10, 20, 30, 40, 50], value: nC, col: C.i, title: t({ de: 'Ladung Q in nC', en: 'charge Q in nC' }), shown: `${st.fix(nC, 1)} nC` });
      D.text('Q = d_{33}·F', 418, 290, { size: 15, bold: true });
      D.text(`500 pC/N · ${st.fix(F, 0)} N = ${st.fix(nC, 1)} nC`, 418, 316, { size: 14 });
      lines(F > 0 ? { de: 'Druck verschiebt die Mitten von + und −.', en: 'Pressure shifts the centres of + and −.' }
        : { de: 'Keine Kraft: beide Mitten gleich hoch.', en: 'No force: both centres level.' }, { de: 'Kleine Kreise: Mitte aller − und aller +', en: 'Small circles: centre of all − and all +' });
      st.readout(`$Q = d_{33}·F$ = 500 pC/N · <span class="M">${st.fix(F, 0)} N</span> = <b>${st.fix(nC, 1)} nC</b>`);
    };

    st.loop((dt) => {
      phase = swing.value ? (phase + dt * SWING_HZ) % 1 : 0.5;
      const k = (1 - Math.cos(2 * Math.PI * phase)) / 2; // 0…1, exactly 1 when the swing is off
      D.clear();
      if (mode.value === 'act') actuator(k); else sensor(k);
    });
  },
};

export default {
  id: 'a13',
  blocks: [
    h({ de: 'Ein Kristall, zwei Richtungen', en: 'One crystal, two directions' }),
    p({
      de: 'In einem <b>Piezokristall</b> sitzen positive und negative Ionen, also geladene Atome. Drückst du ihn zusammen, verschieben sich die Ladungen. An den Metallplatten außen erscheint elektrische Ladung: So arbeitet ein Sensor.',
      en: 'A <b>piezo crystal</b> contains positive and negative ions, that is, charged atoms. If you squeeze it, the charges shift. Electric charge appears on the outer metal plates: this is how a sensor works.',
    }),
    p({
      de: 'Es geht auch umgekehrt. Legst du eine Spannung an, verformt sich der Kristall. Das heißt <b>inverser Piezoeffekt</b>: So arbeitet ein Aktor.',
      en: 'It also works the other way round. If you apply a voltage, the crystal deforms. This is the <b>inverse piezo effect</b> (inverser Piezoeffekt): this is how an actuator works.',
    }),
    anim(piezo),
    tryIt({
      de: [
        'Stelle 100 V und 100 Schichten ein. Der Hub (der Weg der Spitze) ist 5 µm.',
        'Verdopple die Schichten auf 200. Auch der Hub verdoppelt sich.',
        'Stelle −20 V ein. Der Stapel wird etwas kürzer als in Ruhe.',
        'Wechsle zu <b>Sensor</b> und erhöhe die Kraft. Immer mehr Ladung erscheint auf den Platten.',
      ],
      en: [
        'Set 100 V and 100 layers. The stroke (Hub, the travel of the tip) is 5 µm.',
        'Double the layers to 200. The stroke doubles too.',
        'Set −20 V. The stack becomes slightly shorter than at rest.',
        'Change to <b>Sensor</b> and raise the force. More and more charge appears on the plates.',
      ],
    }),

    h({ de: 'Der Sensor: Kraft wird Ladung', en: 'The sensor: force becomes charge' }),
    formula('$Q = d_{33}·F$', {
      de: [['Q', 'elektrische Ladung in Coulomb (C)'], ['d_{33}', 'Piezokonstante des Materials in pC/N'], ['F', 'Kraft auf den Kristall in Newton (N)']],
      en: [['Q', 'electric charge in coulombs (C)'], ['d_{33}', 'piezo constant of the material in pC/N'], ['F', 'force on the crystal in newtons (N)']],
    }),
    p({
      de: 'Die <b>Piezokonstante</b> $d_{33}$ sagt, wie stark das Material reagiert. Hier rechnen wir mit 500 pC/N: Jedes Newton liefert 500 Picocoulomb, also 500 Billionstel Coulomb.',
      en: 'The <b>piezo constant</b> $d_{33}$ tells how strongly the material reacts. Here we use 500 pC/N: each newton gives 500 picocoulombs, that is 500 trillionths of a coulomb.',
    }),
    p({
      de: 'Zahlenbeispiel: 500 pC/N · 20 N = 10 nC. Doppelte Kraft gibt doppelte Ladung. Bei ruhender Kraft fließt die Ladung langsam ab, darum misst man vor allem schnelle Änderungen.',
      en: 'Number example: 500 pC/N · 20 N = 10 nC. Twice the force gives twice the charge. Under a constant force the charge slowly leaks away, so mainly fast changes are measured.',
    }),

    h({ de: 'Der Aktor: Spannung wird Bewegung', en: 'The actuator: voltage becomes motion' }),
    formula('$Δl_1 = d_{33}·U$ &nbsp;&nbsp; $Δl = n·d_{33}·U$', {
      de: [['Δl_1', 'Hub einer Schicht in m'], ['Δl', 'Hub des Stapels in m'], ['n', 'Schichtzahl'], ['U', 'Spannung je Schicht in V']],
      en: [['Δl_1', 'stroke of one layer in m'], ['Δl', 'stroke of the stack in m'], ['n', 'number of layers'], ['U', 'voltage per layer in V']],
    }),
    p({
      de: 'Hier steht $d_{33}$ in pm/V. 500 pm/V heißt: Jedes Volt macht eine Schicht um 500 Pikometer dicker. Das ist dieselbe Zahl wie 500 pC/N. Eine Konstante beschreibt also beide Richtungen.',
      en: 'Here $d_{33}$ is given in pm/V. 500 pm/V means: each volt makes one layer thicker by 500 picometres. It is the same number as 500 pC/N. So one constant describes both directions.',
    }),
    p({
      de: 'Zahlenbeispiel: Eine Schicht wächst bei 100 V um 50 nm. Hundert Schichten schaffen 100 · 500 pm/V · 100 V = 5 µm. Ein Haar ist etwa 70 µm dick, also 14-mal so viel.',
      en: 'Number example: one layer grows by 50 nm at 100 V. A hundred layers manage 100 · 500 pm/V · 100 V = 5 µm. A hair is about 70 µm thick, that is 14 times as much.',
    }),

    h({ de: 'Warum ein Stapel?', en: 'Why a stack?' }),
    p({
      de: 'Der Hub hängt nicht von der Dicke der Schicht ab, nur von der Spannung. Viele dünne Schichten liegen mechanisch hintereinander: Ihre Hübe addieren sich.',
      en: 'The stroke does not depend on the thickness of the layer, only on the voltage. Many thin layers sit mechanically in a row: their strokes add up.',
    }),
    p({
      de: 'Elektrisch sind sie parallel geschaltet: Jede bekommt dieselben 100 V. Ein einziger massiver Block bräuchte für 5 µm dagegen 10 000 V.',
      en: 'Electrically they are connected in parallel: each one gets the same 100 V. A single solid block would need 10,000 V for 5 µm.',
    }),
    example({
      title: { de: 'Hub und Spannung eines Stapels', en: 'Stroke and voltage of a stack' },
      given: {
        de: ['$d_{33} = 500$ pm/V', 'Stapel 1: $n = 150$ Schichten, $U = 120$ V', 'Stapel 2: $n = 160$ Schichten, 12 µm gewünscht'],
        en: ['$d_{33} = 500$ pm/V', 'Stack 1: $n = 150$ layers, $U = 120$ V', 'Stack 2: $n = 160$ layers, 12 µm wanted'],
      },
      steps: {
        de: [
          'Eine Schicht in Stapel 1: 500 pm/V · 120 V = 60 nm.',
          'Alle 150 Schichten: 150 · 60 nm = 9 µm.',
          'Stapel 2, nach U umgestellt: $U = [[Δl|n·d_{33}]]$.',
          'Pro Volt schafft er 160 · 500 pm = 80 nm. Also U = 12 µm / 80 nm = 150 (in Volt).',
        ],
        en: [
          'One layer in stack 1: 500 pm/V · 120 V = 60 nm.',
          'All 150 layers: 150 · 60 nm = 9 µm.',
          'Stack 2, rearranged for U: $U = [[Δl|n·d_{33}]]$.',
          'Per volt it manages 160 · 500 pm = 80 nm. So U = 12 µm / 80 nm = 150 (in volts).',
        ],
      },
      result: { de: 'Stapel 1: 9 µm Hub. Stapel 2: 150 V.', en: 'Stack 1: 9 µm stroke. Stack 2: 150 V.' },
    }),

    h({ de: 'Stärken und Schwächen', en: 'Strengths and weaknesses' }),
    table({
      head: { de: ['Stärken', 'Schwächen'], en: ['Strengths', 'Weaknesses'] },
      rows: [
        [{ de: 'winzige, sehr genaue Wege', en: 'tiny, very precise strokes' }, { de: 'kleiner Hub, nur einige µm', en: 'small stroke, only a few µm' }],
        [{ de: 'große Kraft', en: 'large force' }, { de: 'braucht hohe Spannung, oft über 100 V', en: 'needs high voltage, often above 100 V' }],
        [{ de: 'sehr schnell, reagiert in Bruchteilen einer Millisekunde', en: 'very fast, reacts within a fraction of a millisecond' }, { de: '<b>Hysterese</b>: Hinweg und Rückweg der Kurve sind verschieden', en: '<b>hysteresis</b> (Hysterese): the curve differs on the way up and down' }],
        [{ de: 'kein Verschleiß, denn nichts gleitet', en: 'no wear, because nothing slides' }, { de: 'spröde: verträgt Druck, aber keinen Zug', en: 'brittle: tolerates pressure but no tension' }],
        [{ de: 'hält die Position fast ohne Leistung', en: 'holds its position with almost no power' }, { de: 'Umgekehrte Spannung ist nur in kleiner Höhe erlaubt', en: 'reversed voltage is allowed only in small amounts' }],
      ],
    }),
    p({
      de: 'Zug würde die Keramik zerreißen. Darum drückt eine Feder den Stapel immer zusammen. Diese <b>Vorspannung</b> sorgt dafür, dass auch beim schnellen Zurückziehen nur Druck herrscht.',
      en: 'Tension would tear the ceramic apart. That is why a spring always presses the stack together. This <b>preload</b> (Vorspannung) ensures there is only pressure, even when it retracts fast.',
    }),

    h({ de: 'Von Mikrometern zu langen Wegen', en: 'From micrometres to long travel' }),
    table({
      head: { de: ['Antrieb', 'So wird der Weg lang'], en: ['Drive', 'How the travel becomes long'] },
      rows: [
        [{ de: '<b>Trägheitsantrieb</b> (Stick-Slip)', en: '<b>Inertia drive</b> (stick-slip, Trägheitsantrieb)' }, { de: 'Langsam schieben: Der Läufer haftet und fährt mit. Schnell zurück: Er rutscht und bleibt.', en: 'Push slowly: the slider sticks and moves along. Snap back: it slips and stays.' }],
        [{ de: '<b>Schreitantrieb</b>', en: '<b>Walking drive</b> (Schreitantrieb)' }, { de: 'Mehrere Piezos klemmen, schieben und lösen sich abwechselnd, wie Beine.', en: 'Several piezos clamp, push and release in turn, like legs.' }],
        [{ de: '<b>Ultraschallmotor</b>', en: '<b>Ultrasonic motor</b> (Ultraschallmotor)' }, { de: 'Der Stator schwingt unhörbar schnell und schiebt den Läufer durch Reibung.', en: 'The stator vibrates too fast to hear and pushes the slider by friction.' }],
      ],
    }),
    p({
      de: 'Zahlenbeispiel: 5 µm pro Takt mal 1000 Takte pro Sekunde ergeben 5 mm/s.',
      en: 'Number example: 5 µm per cycle times 1000 cycles per second gives 5 mm/s.',
    }),
    p({
      de: 'Aktoren stecken in Einspritzventilen, Mikroskoptischen und im Autofokus von Kameras. Sensoren messen Kraft, Druck und Beschleunigung.',
      en: 'Actuators are found in fuel injectors, microscope stages and camera autofocus. Sensors measure force, pressure and acceleration.',
    }),
    note({
      de: [
        'Sensor: $Q = d_{33}·F$. Aktor: $Δl = n·d_{33}·U$. Beide nutzen dieselbe Konstante.',
        'Viele dünne Schichten geben mehr Hub bei gleicher Spannung.',
        'Piezokeramik verträgt Druck, aber keinen Zug. Darum die Vorspannung mit einer Feder.',
      ],
      en: [
        'Sensor: $Q = d_{33}·F$. Actuator: $Δl = n·d_{33}·U$. Both use the same constant.',
        'Many thin layers give more stroke at the same voltage.',
        'Piezo ceramic tolerates pressure but no tension. Hence the preload with a spring.',
      ],
    }),
    quiz([
      {
        q: { de: 'Ein Stapel hat 80 Schichten mit $d_{33} = 500$ pm/V. Wie groß ist der Hub bei 100 V?', en: 'A stack has 80 layers with $d_{33} = 500$ pm/V. How large is the stroke at 100 V?' },
        answer: 4, unit: 'µm', decimals: 1,
        why: { de: '80 · 500 pm/V · 100 V = 4 µm.', en: '80 · 500 pm/V · 100 V = 4 µm.' },
      },
      {
        q: { de: 'Warum drückt eine Feder auf den Piezostapel?', en: 'Why does a spring press on the piezo stack?' },
        options: {
          de: ['Damit der Hub größer wird', 'Damit die Keramik nie auf Zug belastet wird', 'Damit weniger Spannung nötig ist'],
          en: ['To make the stroke larger', 'So that the ceramic is never under tension', 'So that less voltage is needed'],
        },
        correct: 1,
        why: { de: 'Keramik ist spröde. Druck hält sie gut aus, Zug lässt sie brechen.', en: 'Ceramic is brittle. It withstands pressure well, but tension breaks it.' },
      },
      {
        q: { de: 'Auf einen Piezosensor mit $d_{33} = 500$ pC/N wirken 60 N. Wie viel Ladung entsteht?', en: 'A force of 60 N acts on a piezo sensor with $d_{33} = 500$ pC/N. How much charge appears?' },
        answer: 30, unit: 'nC', decimals: 0,
        why: { de: '500 pC/N · 60 N = 30 000 pC = 30 nC.', en: '500 pC/N · 60 N = 30,000 pC = 30 nC.' },
      },
    ]),
  ],
};
