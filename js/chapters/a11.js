// A11 — The BLDC motor: magnet rotor, three stator windings, six switching steps.
//
// Electrical angle θ: θ = 0° is the start of step 1. On the canvas phase A sits at the top, so a
// direction with electrical angle θ is drawn at θ − 150°, clockwise from the top.

import { h, p, anim, formula, tryIt, note, steps, example, quiz, table } from '../core/dsl.js';
import {
  PHASES, COMMUTATION, BLDC_DEMO, PHASE_AXIS_DEG, HALL_POS_DEG, SLOW_MOTION,
  hallCode, sectorFromHall, sectorOf, phaseStates, offPhase, statorAngle, leadAngle,
  backEmfShape, zeroCrossingAngle, commutationsPerRev, electricalAngle, stepBldc,
} from '../physics/bldc.js';

const TAU = 2 * Math.PI;
const RAD = Math.PI / 180;
const SIGN = { 1: '+', '-1': '−', 0: '0' };

/** Point at radius r and angle a (radians, clockwise from the top) around (cx, cy). */
const polar = (cx, cy, r, a) => [cx + r * Math.sin(a), cy - r * Math.cos(a)];
/** Electrical angle in degrees -> drawing angle (radians, clockwise from the top). */
const drawn = (elDeg) => (elDeg - PHASE_AXIS_DEG.A) * RAD;

/** Radial block (tooth, coil, pole shoe) between the radii r0 and r1 as four corner points. */
function block(cx, cy, a, r0, r1, half) {
  const vx = Math.cos(a) * half, vy = Math.sin(a) * half;
  const [x0, y0] = polar(cx, cy, r0, a), [x1, y1] = polar(cx, cy, r1, a);
  return [[x0 - vx, y0 - vy], [x1 - vx, y1 - vy], [x1 + vx, y1 + vy], [x0 + vx, y0 + vy]];
}

// ------------------------------------------------------------------ six-step commutation
// Regions (760 x 430):
//   left 16..328: motor centre 172/195 · yoke radius 140 (y 49..341) · letters A, B, C on radius 162
//     radii: magnet 0..64 · lead arc 38, its number 56 · pole shoes 72..87 · coils 92..126
//     teeth at 0/120/240°, Hall sensors at 60/180/300° (dot 98, label 119)
//     the field arrow always points into a gap at 30/90/150/... and touches neither
//     key y 372 · state message y 402
//   right 360..740: table x 412..736 (six columns of 54 px), y 22..162
//     plot x 412..736 (60° = 54 px, so it lines up with the table), y 212..342,
//     axis title y 373 · key y 402
const MO = { cx: 172, cy: 195 };
const TB = { x: 412, cw: 54, top: 22, rh: 26, hallY: 150 };
const MAX_STEP = 5e-5; // s, integration step
const START = { phi: 0.2, w: 0, i: 0, M: 0 };

const bldc = {
  id: 'a11-bldc',
  title: { de: 'Sechs Schritte ziehen den Rotor herum', en: 'Six steps pull the rotor around' },
  hint: {
    de: 'Zeitlupe, 100-mal langsamer. Der Knopf <b>nächster Schritt</b> schaltet die Kommutierung aus und das Feld um 60° weiter.',
    en: 'Slow motion, 100 times slower. The button <b>next step</b> switches the commutation off and moves the field on by 60°.',
  },
  height: 430,
  build(st) {
    const { D, C, t } = st;
    const P = BLDC_DEMO;
    let rotor = START;
    let sector = 0;
    let rest = 0;
    const uS = st.slider({ label: { de: 'Spannung $U$', en: 'Voltage $U$' }, min: 0, max: 12, step: 0.5, value: 9, unit: 'V' });
    const mS = st.slider({ label: { de: 'Lastmoment $M_L$', en: 'Load torque $M_L$' }, min: 0, max: 40, step: 1, value: 0, unit: 'mNm' });
    const comm = st.toggle({ label: { de: 'Kommutierung', en: 'Commutation' }, value: true });
    st.button({ de: 'nächster Schritt', en: 'next step' }, () => {
      comm.set(false);
      sector = (sector + 1) % 6;
      rest = 0;
      st.play();
    }, 'primary');

    const angleOf = (r) => electricalAngle(r.phi / RAD, P.p);

    const advance = (dt, U, Ml) => {
      if (comm.value) sector = sectorFromHall(hallCode(angleOf(rotor)));
      const total = dt / SLOW_MOTION;
      const n = Math.ceil(total / MAX_STEP);
      for (let k = 0; k < n; k++) {
        if (comm.value) sector = sectorFromHall(hallCode(angleOf(rotor)));
        rotor = stepBldc(rotor, { U, Ml, fieldDeg: statorAngle(sector) }, P, total / n);
      }
      rotor = { ...rotor, phi: ((rotor.phi % TAU) + TAU) % TAU };
      rest = Math.abs(rotor.w) < 2 ? rest + dt : 0;
    };

    const drawStator = (states, live) => {
      const { cx, cy } = MO;
      D.circle(cx, cy, 140, { stroke: C.fe, lw: 12 });
      PHASES.forEach((X) => {
        const a = drawn(PHASE_AXIS_DEG[X]), s = live ? states[X] : 0;
        D.poly(block(cx, cy, a, 86, 136, 13), null, 0, { close: true, fill: C.fe });
        // phase at plus: the shoe is a south pole and pulls the north pole of the rotor
        const shoe = s > 0 ? C.S : s < 0 ? C.N : C.fe;
        D.poly(block(cx, cy, a, 72, 87, 24), C.ink, 1.2, { close: true, fill: shoe });
        if (s) D.text(s > 0 ? 'S' : 'N', ...polar(cx, cy, 79.5, a), { size: 12, bold: true, align: 'center', base: 'middle', col: C.white });
        D.poly(block(cx, cy, a, 92, 126, 28), s ? C.ink : C.faint, s ? 2 : 1.3, { close: true, fill: s ? C.i : C.panel });
        D.text(SIGN[s], ...polar(cx, cy, 109, a), { size: 22, bold: true, align: 'center', base: 'middle', col: s ? C.paper : C.dim });
        D.text(X, ...polar(cx, cy, 162, a), { size: 17, bold: true, align: 'center', base: 'middle' });
      });
    };

    const drawSensors = (code) => HALL_POS_DEG.forEach((deg, k) => {
      const a = drawn(deg);
      D.circle(...polar(MO.cx, MO.cy, 98, a), 8, { fill: code[k] ? C.ink : C.panel, stroke: C.ink, lw: 2 });
      D.text(`H_${k + 1}`, ...polar(MO.cx, MO.cy, 119, a), { size: 12.5, bold: true, align: 'center', base: 'middle' });
    });

    const drawRotor = (th, field, lead, live) => {
      const { cx, cy } = MO;
      const a = drawn(th), f = drawn(field);
      if (live) {
        D.line(...polar(cx, cy, 126, f + Math.PI), cx, cy, C.ink, 2, [6, 5]);
        D.arrow(cx, cy, ...polar(cx, cy, 128, f), C.ink, 4);
      }
      D.barMagnet(cx, cy, 124, 34, a - Math.PI / 2);
      D.circle(cx, cy, 4, { fill: C.ink });
      const size = Math.abs(lead), dir = Math.sign(lead);
      if (!live || size < 45 || size > 150) return;
      const from = a + dir * 28 * RAD;
      D.arcArrow(cx, cy, 38, from - Math.PI / 2, a + lead * RAD - Math.PI / 2, C.w, 2);
      if (size > 55) D.text(`${st.fix(size, 0)}°`, ...polar(cx, cy, 56, a + (dir * (28 + size) * RAD) / 2), { size: 12, bold: true, col: C.w, align: 'center', base: 'middle' });
    };

    const message = (U, lead) => {
      if (U === 0) return { de: 'keine Spannung: kein Feld', en: 'no voltage: no field' };
      if (rest < 0.3) return null;
      if (comm.value) return { de: 'Last zu groß: Der Motor steht', en: 'load too large: the motor stands still' };
      return Math.abs(lead) < 8 ? { de: 'Rotor steht auf dem Feld: kein Moment', en: 'rotor lines up with the field: no torque' }
        : { de: 'Die Last hält den Rotor fest', en: 'the load holds the rotor' };
    };

    const drawKeyLeft = (msg) => {
      D.arrow(30, 368, 58, 368, C.ink, 3.5);
      D.text(t({ de: 'Statorfeld', en: 'stator field' }), 66, 372, { size: 12.5 });
      D.circle(168, 368, 6, { fill: C.ink, stroke: C.ink, lw: 2 });
      D.text(t({ de: 'Hallsensor meldet 1', en: 'Hall sensor reports 1' }), 181, 372, { size: 12.5 });
      if (msg) D.text(t(msg), MO.cx, 402, { size: 13, bold: true, align: 'center' });
    };

    const drawTable = (rotorSector) => {
      const colX = (k) => TB.x + TB.cw * (k + 0.5);
      const rowY = (r) => TB.top + TB.rh * (r + 0.5);
      D.rect(TB.x, TB.top, 6 * TB.cw, 4 * TB.rh, { fill: C.panel, stroke: C.faint, lw: 1 });
      D.rect(TB.x + sector * TB.cw, TB.top, TB.cw, 4 * TB.rh, { fill: C.hi, stroke: C.ink, lw: 2.5 });
      D.rect(TB.x + rotorSector * TB.cw + 5, TB.hallY - 11, TB.cw - 10, 22, { fill: C.panel, stroke: C.w, lw: 2.5, r: 4 });
      D.text(t({ de: 'Schritt', en: 'step' }), TB.x - 8, rowY(0), { size: 12.5, align: 'right', base: 'middle' });
      PHASES.forEach((X, r) => D.text(X, TB.x - 8, rowY(r + 1), { size: 14, bold: true, align: 'right', base: 'middle' }));
      D.text('Hall', TB.x - 8, TB.hallY, { size: 12.5, align: 'right', base: 'middle' });
      COMMUTATION.forEach((row, k) => {
        const on = k === sector;
        D.text(String(k + 1), colX(k), rowY(0), { size: 13, bold: on, align: 'center', base: 'middle', col: on ? C.ink : C.dim });
        PHASES.forEach((X, r) => D.text(SIGN[row[X]], colX(k), rowY(r + 1), { size: 16, bold: on, align: 'center', base: 'middle', col: on ? C.ink : C.dim }));
        D.text(hallCode(k * 60 + 30).join(''), colX(k), TB.hallY, { size: 13, bold: k === rotorSector, align: 'center', base: 'middle', col: k === rotorSector ? C.ink : C.dim });
      });
    };

    const drawPlot = (th) => {
      const off = offPhase(sector);
      const amp = P.ke * rotor.w;
      const dash = { A: undefined, B: [10, 6], C: [2, 6] };
      const m = D.map({ x: TB.x, y: 212, w: 6 * TB.cw, h: 130, x0: 0, x1: 360, y0: -5, y1: 5 });
      D.axes(m, { xt: [0, 60, 120, 180, 240, 300, 360], yt: [-4, -2, 0, 2, 4], yf: (v) => st.fix(v, 0), yl: t({ de: 'induzierte Spannung u_i in V', en: 'induced voltage u_i in V' }), xl: t({ de: 'elektrischer Winkel θ in °', en: 'electrical angle θ in °' }) });
      PHASES.forEach((X) => D.curve(m, (d) => amp * backEmfShape(X, d), 0, 360, C.U, X === off ? 3.6 : 1.7, dash[X]));
      [['A', 60], ['B', 180], ['C', 300]].forEach(([X, d]) => D.text(X, m.X(d) + 9, m.Y(4.35), { size: 13, bold: true, align: 'center', base: 'middle' }));
      D.vline(m, th, C.w, '', []);
      D.circle(m.X(zeroCrossingAngle(sector)), m.Y(0), 7, { stroke: C.ink, lw: 2.2 });
      D.dot(m, th, amp * backEmfShape(off, th), C.U, 4.5);
      D.circle(420, 398, 6, { stroke: C.ink, lw: 2.2 });
      D.text(t({ de: `Nulldurchgang der stromlosen Phase ${off}`, en: `zero crossing of the off phase ${off}` }), 434, 402, { size: 12.5 });
    };

    st.loop((dt) => {
      const U = uS.value;
      advance(dt, U, mS.value / 1000);
      const th = angleOf(rotor), live = U > 0;
      const code = hallCode(th), states = phaseStates(sector), field = statorAngle(sector);
      const lead = leadAngle(field, th);

      D.clear();
      drawStator(states, live);
      drawSensors(code);
      drawRotor(th, field, lead, live);
      drawKeyLeft(message(U, lead));
      drawTable(sectorFromHall(code));
      drawPlot(th);

      const rpm = Math.round((rotor.w * 60) / TAU) || 0, leadShown = Math.round(lead) || 0;
      const phases = PHASES.map((X) => `${X} ${SIGN[states[X]]}`).join(', ');
      st.readout(`${t({ de: 'Schritt', en: 'Step' })} <b>${sector + 1}</b> &nbsp;·&nbsp; Hall <b>${code.join('')}</b> &nbsp;·&nbsp; ${phases} &nbsp;·&nbsp; <span class="w">n = <b>${st.fix(rpm, 0)} min⁻¹</b></span> &nbsp;·&nbsp; ${t({ de: 'Feld eilt vor um', en: 'field leads by' })} <b>${live ? `${st.fix(leadShown, 0)}°` : '–'}</b>`);
    });
  },
};

// ------------------------------------------------------------------ pole pairs
// Regions (760 x 390):
//   left 24..260: ring magnet centre 142/190, radii 38..92, mark 101, angle arc 113 · heading y 40 · φ y 340
//   middle 297..473: electrical dial centre 385/190, radius 88 · heading y 40 · θ y 340
//   right 494..740: plot x 532..734, y 72..292 (axis title y 323) · sentence y 370 across
const PO = { mx: 142, ex: 385, cy: 190, turnsPerSecond: 0.1 };

const poles = {
  id: 'a11-poles',
  title: { de: 'Mehr Polpaare, mehr Schritte pro Umdrehung', en: 'More pole pairs, more steps per turn' },
  hint: {
    de: 'Zeitlupe. Links dreht der Rotor. Die Uhr in der Mitte zeigt den elektrischen Winkel und den aktiven Schritt.',
    en: 'Slow motion. The rotor turns on the left. The dial in the middle shows the electrical angle and the active step.',
  },
  height: 390,
  build(st) {
    const { D, C, t } = st;
    let phi = 20;
    const pS = st.select({ label: { de: 'Polpaare $p$', en: 'Pole pairs $p$' }, value: 2, options: [1, 2, 4].map((v) => ({ v, label: String(v) })) });

    const wedge = (cx, r0, r1, a0, a1) => {
      const n = 14, at = (k) => a0 + ((a1 - a0) * k) / n;
      const ks = Array.from({ length: n + 1 }, (_, k) => k);
      return [...ks.map((k) => polar(cx, PO.cy, r1, at(k))), ...ks.map((k) => polar(cx, PO.cy, r0, at(n - k)))];
    };

    const drawMagnet = (pp) => {
      const half = Math.PI / (2 * pp);
      for (let k = 0; k < 2 * pp; k++) {
        const a = phi * RAD + 2 * half * k, north = k % 2 === 0;
        D.poly(wedge(PO.mx, 38, 92, a - half, a + half), C.ink, 1.5, { close: true, fill: north ? C.N : C.S });
        D.text(north ? 'N' : 'S', ...polar(PO.mx, PO.cy, 66, a), { size: 17, bold: true, align: 'center', base: 'middle', col: C.white });
      }
      D.circle(PO.mx, PO.cy, 5, { fill: C.ink });
      D.line(PO.mx, PO.cy - 96, PO.mx, PO.cy - 122, C.dim, 1.5, [4, 4]);
      D.arcArrow(PO.mx, PO.cy, 113, -Math.PI / 2, phi * RAD - Math.PI / 2, C.w, 2);
      D.circle(...polar(PO.mx, PO.cy, 101, phi * RAD), 5, { fill: C.w });
      D.text(t({ de: 'mechanisch', en: 'mechanical' }), PO.mx, 40, { size: 14, bold: true, align: 'center' });
      D.text(`φ = ${st.fix(Math.floor(phi), 0)}°`, PO.mx, 340, { size: 14, bold: true, align: 'center', col: C.w });
    };

    const drawDial = (pp, theta) => {
      const active = sectorOf(theta);
      D.circle(PO.ex, PO.cy, 88, { fill: C.panel });
      for (let k = 0; k < 6; k++) {
        const on = k === active;
        D.poly(wedge(PO.ex, 0, 88, k * 60 * RAD, (k + 1) * 60 * RAD), C.faint, 1.2, { close: true, fill: on ? C.hi : C.panel });
        D.text(String(k + 1), ...polar(PO.ex, PO.cy, 70, (k * 60 + 30) * RAD), { size: on ? 18 : 14, bold: on, align: 'center', base: 'middle', col: on ? C.ink : C.dim });
      }
      D.circle(PO.ex, PO.cy, 88, { stroke: C.ink, lw: 2 });
      D.arrow(PO.ex, PO.cy, ...polar(PO.ex, PO.cy, 54, theta * RAD), C.w, 3.5);
      D.circle(PO.ex, PO.cy, 4, { fill: C.ink });
      D.text(t({ de: 'elektrisch', en: 'electrical' }), PO.ex, 40, { size: 14, bold: true, align: 'center' });
      const deg = Math.floor(phi);
      D.text(`θ = ${pp} · ${st.fix(deg, 0)}° = ${pp * deg}°`, PO.ex, 340, { size: 14, bold: true, align: 'center', col: C.w });
    };

    const drawSteps = (pp, theta) => {
      const m = D.map({ x: 532, y: 72, w: 202, h: 220, x0: 0, x1: 360, y0: 0.5, y1: 6.5 });
      D.axes(m, { xt: [0, 90, 180, 270, 360], yt: [1, 2, 3, 4, 5, 6], yl: t({ de: 'aktiver Schritt', en: 'active step' }), xl: t({ de: 'mechanischer Winkel φ in °', en: 'mechanical angle φ in °' }) });
      const width = 360 / commutationsPerRev(pp);
      const pts = Array.from({ length: commutationsPerRev(pp) }, (_, k) => [[k * width, (k % 6) + 1], [(k + 1) * width, (k % 6) + 1]]).flat();
      D.series(m, pts, C.ink, 1.8);
      D.dot(m, phi, sectorOf(theta) + 1, C.w, 5.5);
    };

    st.loop((dt) => {
      phi = (phi + 360 * PO.turnsPerSecond * dt) % 360;
      const pp = Number(pS.value), n = commutationsPerRev(pp);
      const theta = electricalAngle(phi, pp);
      D.clear();
      drawMagnet(pp);
      drawDial(pp, theta);
      drawSteps(pp, theta);
      D.text(t({
        de: `1 Umdrehung = ${pp} elektrische ${pp === 1 ? 'Periode' : 'Perioden'} = ${n} Schritte`,
        en: `1 turn = ${pp} electrical ${pp === 1 ? 'period' : 'periods'} = ${n} steps`,
      }), 380, 370, { size: 14, bold: true, align: 'center' });
      st.readout(`$p$ = <b>${pp}</b> &nbsp;·&nbsp; ${t({ de: 'Schritt', en: 'step' })} <b>${sectorOf(theta) + 1}</b> &nbsp;·&nbsp; ${t({ de: 'Schritte pro Umdrehung', en: 'steps per turn' })} = <b>${n}</b> &nbsp;·&nbsp; ${t({ de: 'ein Schritt dreht den Rotor um', en: 'one step turns the rotor by' })} <b>${st.fix(360 / n, 0)}°</b>`);
    });
  },
};

export default {
  id: 'a11',
  blocks: [
    h({ de: 'Der Motor, von innen nach außen gekehrt', en: 'The motor turned inside out' }),
    p({
      de: 'Beim Bürstenmotor steht der Magnet still und die Wicklung dreht sich. Hier ist es umgekehrt. Der Magnet sitzt auf dem <b>Rotor</b>, dem drehenden Teil. Drei Wicklungen A, B und C sitzen im <b>Stator</b>, dem festen Teil.',
      en: 'In the brushed motor the magnet stands still and the winding turns. Here it is the other way round. The magnet sits on the <b>rotor</b>, the turning part. Three windings A, B and C sit in the <b>stator</b>, the fixed part.',
    }),
    p({
      de: 'Feste Wicklungen brauchen keine Bürsten und keinen Kommutator. Daher der Name: <b>bürstenloser Gleichstrommotor</b>, englisch <b>brushless DC motor</b>, kurz <b>BLDC</b>.',
      en: 'Fixed windings need no brushes and no commutator. Hence the name: <b>brushless DC motor</b> (bürstenloser Gleichstrommotor), <b>BLDC</b> for short.',
    }),
    p({
      de: 'Jede Wicklung heißt auch <b>Phase</b>. Ein Ende jeder Phase liegt am gemeinsamen Sternpunkt. Das ist die <b>Sternschaltung</b>. Das andere Ende legen Transistoren an Plus oder an Minus, oder sie schalten es ab.',
      en: 'Each winding is also called a <b>phase</b>. One end of each phase is tied to a common star point. This is the <b>star connection</b> (Sternschaltung). Transistors switch the other end to plus, to minus or off.',
    }),
    anim(bldc),
    tryIt({
      de: [
        'Schau nur auf den schwarzen Pfeil. Er springt um 60°, und der Magnet läuft ihm nach.',
        'Schalte die <b>Kommutierung</b> aus. Das Feld bleibt stehen. Der Rotor schwingt hin und bleibt stehen.',
        'Drück jetzt sechsmal <b>nächster Schritt</b>. Warte jedes Mal, bis der Rotor nachkommt. So drehst du ihn von Hand einmal herum.',
        'Schalte die Kommutierung ein. Stell 3 V und 40 mNm ein. Die Last ist zu groß, der Motor steht.',
        'Ändere die Spannung ohne Last. Mehr Drehzahl macht die blauen Kurven höher.',
      ],
      en: [
        'Watch only the black arrow. It jumps by 60°, and the magnet runs after it.',
        'Switch the <b>commutation</b> off. The field stays put. The rotor swings to it and stops.',
        'Now press <b>next step</b> six times. Wait each time until the rotor has followed. This way you turn it once around by hand.',
        'Switch the commutation on. Set 3 V and 40 mNm. The load is too large, the motor stands still.',
        'Change the voltage without load. More speed makes the blue curves higher.',
      ],
    }),

    h({ de: 'Blockkommutierung: sechs Schritte zu 60°', en: 'Block commutation: six steps of 60°' }),
    p({
      de: 'Drei <b>Halbbrücken</b> mit zusammen sechs Transistoren schalten die Phasen. Eine Halbbrücke besteht aus zwei Transistoren übereinander, siehe Blatt A06. Dieses Umschalten heißt <b>elektronische Kommutierung</b>.',
      en: 'Three <b>half bridges</b> (Halbbrücken) with six transistors in total switch the phases. A half bridge is two transistors stacked on top of each other, see sheet A06. This switching is called <b>electronic commutation</b>.',
    }),
    p({
      de: 'In jedem Schritt liegt eine Phase an Plus, eine an Minus, und eine ist aus. Der Strom fließt also immer durch genau zwei Phasen.',
      en: 'In each step one phase is at plus, one is at minus, and one is off. So the current always flows through exactly two phases.',
    }),
    table({
      head: { de: ['Schritt', '1', '2', '3', '4', '5', '6'], en: ['Step', '1', '2', '3', '4', '5', '6'] },
      rows: [
        ['A', '+', '+', '0', '−', '−', '0'],
        ['B', '−', '0', '+', '+', '0', '−'],
        ['C', '0', '−', '−', '0', '+', '+'],
      ],
    }),
    p({
      de: 'So merkst du dir die Tabelle: Jede Phase ist zwei Schritte an und einen Schritt aus. Zeile B ist Zeile A, um zwei Schritte nach rechts geschoben. Zeile C folgt noch einmal zwei Schritte später.',
      en: 'This is how you remember the table: every phase is on for two steps and off for one. Row B is row A shifted two steps to the right. Row C follows another two steps later.',
    }),
    p({
      de: 'Das Statorfeld springt bei jedem Schritt um 60° weiter. Direkt danach liegt es 120° vor dem Rotor. Der Rotor holt auf, bis nur noch 60° fehlen. Dann kommt der nächste Sprung.',
      en: 'The stator field jumps on by 60° at each step. Right after that it is 120° ahead of the rotor. The rotor catches up until only 60° are left. Then the next jump comes.',
    }),
    p({
      de: 'Warum genau dieser Bereich? Das Moment ist bei 90° Vorsprung am größten. Bei 60° und bei 120° sind es noch 87 % davon.',
      en: 'Why exactly this range? The torque is largest when the field is 90° ahead. At 60° and at 120° it is still 87 % of that.',
    }),

    h({ de: 'Wo steht der Rotor?', en: 'Where is the rotor?' }),
    p({
      de: 'Die Elektronik muss im richtigen Moment schalten. Dafür muss sie die Lage des Rotors kennen. Es gibt zwei Wege.',
      en: 'The electronics must switch at the right moment. For that they must know the position of the rotor. There are two ways.',
    }),
    p({
      de: '<b>Weg 1: drei Hallsensoren.</b> Ein Hallsensor spürt das Magnetfeld. Er meldet 1, solange der Nordpol auf seiner Seite ist. Das ist eine halbe Drehung lang der Fall. Die drei Sensoren sind um 120° versetzt.',
      en: '<b>Way 1: three Hall sensors.</b> A Hall sensor feels the magnetic field. It reports 1 while the north pole is on its side. This lasts for half a turn. The three sensors are shifted by 120°.',
    }),
    table({
      head: { de: ['Schritt', '1', '2', '3', '4', '5', '6'], en: ['Step', '1', '2', '3', '4', '5', '6'] },
      rows: [
        ['$H_1$', '1', '1', '1', '0', '0', '0'],
        ['$H_2$', '0', '0', '1', '1', '1', '0'],
        ['$H_3$', '1', '0', '0', '0', '1', '1'],
      ],
    }),
    p({
      de: 'Sechs Schritte, sechs verschiedene Codes. Die Codes 000 und 111 kommen nie vor. Tauchen sie auf, ist ein Sensor oder ein Kabel defekt.',
      en: 'Six steps, six different codes. The codes 000 and 111 never occur. If they show up, a sensor or a cable is broken.',
    }),
    p({
      de: 'Manche Motoren versetzen die Sensoren nur um 60°. Auch dann gibt es sechs verschiedene Codes. Dort gehören aber 000 und 111 dazu.',
      en: 'Some motors shift the sensors by only 60°. Then there are six different codes as well. But there 000 and 111 are among them.',
    }),
    p({
      de: '<b>Weg 2: sensorlos.</b> Der drehende Magnet induziert in jeder Phase eine Spannung, die <b>Gegenspannung</b> (englisch back-EMF). In der stromlosen Phase kann man sie direkt messen. Sie geht genau in der Mitte des Schritts durch null.',
      en: '<b>Way 2: sensorless.</b> The turning magnet induces a voltage in each phase, the <b>back-EMF</b> (Gegenspannung). In the off phase it can be measured directly. It crosses zero exactly in the middle of the step.',
    }),
    steps({
      de: [
        'Miss die Spannung der stromlosen Phase.',
        'Warte auf ihren Nulldurchgang. Der Rotor steht jetzt in der Schrittmitte.',
        'Warte noch 30° elektrisch. Schalte dann auf den nächsten Schritt.',
      ],
      en: [
        'Measure the voltage of the off phase.',
        'Wait for its zero crossing. The rotor is now in the middle of the step.',
        'Wait another 30° electrical. Then switch to the next step.',
      ],
    }),
    p({
      de: 'Im Stillstand wird nichts induziert. Die Elektronik kennt die Lage dann nicht. Sie braucht eine <b>Anlaufprozedur</b>: Sie schaltet das Feld zuerst blind und langsam weiter, bis die Gegenspannung groß genug ist.',
      en: 'At standstill nothing is induced. Then the electronics do not know the position. They need a <b>start-up routine</b> (Anlaufprozedur): first they move the field on blindly and slowly, until the back-EMF is large enough.',
    }),
    table({
      head: { de: ['', 'Hallsensoren', 'sensorlos'], en: ['', 'Hall sensors', 'sensorless'] },
      rows: [
        [{ de: 'Stillstand', en: 'Standstill' }, { de: 'Lage bekannt', en: 'position known' }, { de: 'Lage unbekannt', en: 'position unknown' }],
        [{ de: 'kleine Drehzahl', en: 'Low speed' }, { de: 'sicher', en: 'reliable' }, { de: 'ungenau', en: 'inaccurate' }],
        [{ de: 'Aufwand', en: 'Effort' }, { de: 'drei Sensoren, mehr Kabel', en: 'three sensors, more cables' }, { de: 'keine Sensoren, mehr Auswertung', en: 'no sensors, more signal processing' }],
      ],
    }),

    h({ de: 'Polpaare: elektrisch schneller als mechanisch', en: 'Pole pairs: electrically faster than mechanically' }),
    p({
      de: 'Ein Nordpol und ein Südpol bilden ein <b>Polpaar</b>. Viele Rotoren tragen mehrere Paare. Nach einem Paar sieht das Feld für die Wicklungen wieder gleich aus. Dann ist eine <b>elektrische Periode</b> vorbei, also 360° elektrisch. Alle Winkel weiter oben sind elektrische Winkel.',
      en: 'One north pole and one south pole form a <b>pole pair</b> (Polpaar). Many rotors carry several pairs. After one pair the field looks the same again to the windings. Then one <b>electrical period</b> is over, that is 360° electrical. All angles further up are electrical angles.',
    }),
    anim(poles),
    tryIt({
      de: [
        'Wähle <b>1</b>. Beide Zeiger drehen gleich schnell.',
        'Wähle <b>2</b>. Der elektrische Zeiger läuft doppelt so schnell. Zähle 12 Schritte.',
        'Wähle <b>4</b>. Ein Schritt dreht den Rotor nur noch um 15°.',
      ],
      en: [
        'Choose <b>1</b>. Both pointers turn equally fast.',
        'Choose <b>2</b>. The electrical pointer runs twice as fast. Count 12 steps.',
        'Choose <b>4</b>. One step now turns the rotor by only 15°.',
      ],
    }),
    formula('$θ = p·φ$', {
      de: [['θ', 'elektrischer Winkel in °'], ['p', 'Zahl der Polpaare, ohne Einheit'], ['φ', 'mechanischer Winkel des Rotors in °']],
      en: [['θ', 'electrical angle in °'], ['p', 'number of pole pairs, no unit'], ['φ', 'mechanical angle of the rotor in °']],
    }),
    p({
      de: 'Eine elektrische Periode hat sechs Schritte. Eine Umdrehung hat also $6·p$ Schritte. Beispiel: $p = 2$ gibt $6·2 = 12$ Schritte, und jeder dreht den Rotor um 30°.',
      en: 'One electrical period has six steps. So one turn has $6·p$ steps. Example: $p = 2$ gives $6·2 = 12$ steps, and each one turns the rotor by 30°.',
    }),
    example({
      title: { de: 'Wie schnell muss die Elektronik schalten?', en: 'How fast must the electronics switch?' },
      given: {
        de: ['Drehzahl $n = 3000$ min⁻¹ (Umdrehungen pro Minute)', 'Polpaare $p = 4$'],
        en: ['speed $n = 3000$ min⁻¹ (turns per minute)', 'pole pairs $p = 4$'],
      },
      steps: {
        de: [
          'Umdrehungen pro Sekunde: $3000/60 = 50$.',
          'Schritte pro Umdrehung: $6·p = 6·4 = 24$.',
          'Schritte pro Sekunde: $50·24 = 1200$.',
          'Dauer eines Schritts: $1/1200$ s $≈ 0,83$ ms.',
        ],
        en: [
          'Turns per second: $3000/60 = 50$.',
          'Steps per turn: $6·p = 6·4 = 24$.',
          'Steps per second: $50·24 = 1200$.',
          'Duration of one step: $1/1200$ s $≈ 0.83$ ms.',
        ],
      },
      result: { de: '1200 Schritte pro Sekunde. Das schafft nur Elektronik.', en: '1200 steps per second. Only electronics can do that.' },
    }),

    h({ de: 'Die Gleichungen des Motors', en: 'The equations of the motor' }),
    p({
      de: 'Jede Phase verhält sich wie der Ankerkreis beim Bürstenmotor: Widerstand, Spule und induzierte Spannung in Reihe. Alle Größen gelten für eine Phase, vom Anschluss bis zum Sternpunkt.',
      en: 'Each phase behaves like the armature circuit of the brushed motor: resistor, coil and induced voltage in series. All quantities are for one phase, from its terminal to the star point.',
    }),
    formula('$u = R·i + L·[[di|dt]] + u_i$', {
      de: [['u', 'Phasenspannung in V'], ['R', 'Widerstand in Ω'], ['i', 'Strom in A'], ['L', 'Induktivität in H'], ['di/dt', 'Stromänderung in A/s'], ['u_i', 'Gegenspannung in V']],
      en: [['u', 'phase voltage in V'], ['R', 'resistance in Ω'], ['i', 'current in A'], ['L', 'inductance in H'], ['di/dt', 'current change in A/s'], ['u_i', 'back-EMF in V']],
    }),
    formula('$u_i = k_e·ω·sin(θ − α)$', {
      de: [['k_e', 'Generatorkonstante in V·s'], ['ω', 'Winkelgeschwindigkeit des Rotors in rad/s'], ['α', 'Versatz der Phase: A 0°, B 120°, C 240°']],
      en: [['k_e', 'generator constant in V·s'], ['ω', 'angular speed of the rotor in rad/s'], ['α', 'offset of the phase: A 0°, B 120°, C 240°']],
    }),
    p({
      de: 'Hier zählt θ ab dem Nulldurchgang von Phase A. In der Animation beginnt die Zählung 30° später, mit Schritt 1. Statt $−240°$ schreibt man oft $+120°$: Das ist derselbe Winkel.',
      en: 'Here θ counts from the zero crossing of phase A. In the animation the count starts 30° later, with step 1. Instead of $−240°$ people often write $+120°$: it is the same angle.',
    }),
    p({
      de: 'Beispiel mit $R = 2,5$ Ω, $i = 1$ A, $k_e = 0,014$ V·s und $ω = 200$ rad/s: Der Spitzenwert von $u_i$ ist 2,8 V. Bei konstantem Strom braucht die Phase dann $u = 2,5 + 2,8 = 5,3$ V.',
      en: 'Example with $R = 2.5$ Ω, $i = 1$ A, $k_e = 0.014$ V·s and $ω = 200$ rad/s: the peak of $u_i$ is 2.8 V. With constant current the phase then needs $u = 2.5 + 2.8 = 5.3$ V.',
    }),
    p({
      de: 'Jede Phase liefert ein eigenes Moment. Das Motormoment $M$ ist die Summe der drei. Für B und C steht im Sinus wieder $θ − α$. Liegt eine Phase an Minus, ist ihr Strom negativ.',
      en: 'Each phase delivers its own torque. The motor torque $M$ is the sum of the three. For B and C the sine again contains $θ − α$. If a phase is at minus, its current is negative.',
    }),
    formula('$M = M_A + M_B + M_C$ &nbsp;&nbsp; $M_A = k_m·i_A·sin(θ)$', {
      de: [['M_A', 'Moment von Phase A in N·m'], ['k_m', 'Drehmomentkonstante in N·m/A'], ['i_A', 'Strom in Phase A in A']],
      en: [['M_A', 'torque of phase A in N·m'], ['k_m', 'torque constant in N·m/A'], ['i_A', 'current in phase A in A']],
    }),
    example({
      title: { de: 'Moment in der Mitte von Schritt 1', en: 'Torque in the middle of step 1' },
      given: {
        de: ['$k_m = 0,014$ N·m/A', '$i_A = 1$ A, $i_B = −1$ A, $i_C = 0$', '$θ = 60°$, ab dem Nulldurchgang von A gezählt'],
        en: ['$k_m = 0.014$ N·m/A', '$i_A = 1$ A, $i_B = −1$ A, $i_C = 0$', '$θ = 60°$, counted from the zero crossing of A'],
      },
      steps: {
        de: [
          'Phase A: $0,014·1·sin(60°) ≈ 0,0121$ N·m.',
          'Phase B: $0,014·(−1)·sin(60° − 120°) ≈ 0,0121$ N·m. Zweimal Minus gibt Plus.',
          'Phase C ist aus: null.',
        ],
        en: [
          'Phase A: $0.014·1·sin(60°) ≈ 0.0121$ N·m.',
          'Phase B: $0.014·(−1)·sin(60° − 120°) ≈ 0.0121$ N·m. Two minus signs give plus.',
          'Phase C is off: zero.',
        ],
      },
      result: { de: '$M ≈ 24,2$ mNm. Beide Phasen ziehen in dieselbe Richtung.', en: '$M ≈ 24.2$ mNm. Both phases pull in the same direction.' },
    }),
    p({
      de: 'Die mechanische Gleichung kennst du schon. Was vom Moment übrig bleibt, beschleunigt den Rotor.',
      en: 'You already know the mechanical equation. Whatever torque is left over accelerates the rotor.',
    }),
    formula('$J·[[dω|dt]] = M − C_r·ω − M_L$', {
      de: [['J', 'Trägheitsmoment in kg·m²'], ['dω/dt', 'Winkelbeschleunigung in rad/s²'], ['C_r', 'Reibungskonstante in N·m·s'], ['M_L', 'Lastmoment in N·m']],
      en: [['J', 'moment of inertia in kg·m²'], ['dω/dt', 'angular acceleration in rad/s²'], ['C_r', 'friction constant in N·m·s'], ['M_L', 'load torque in N·m']],
    }),
    p({
      de: 'Beispiel: Von 24,2 mNm nimmt die Reibung 4,2 mNm und die Last 10 mNm. Es bleiben 10 mNm. Mit $J = 5·10^{-6}$ kg·m² sind das 2000 rad/s².',
      en: 'Example: of 24.2 mNm friction takes 4.2 mNm and the load takes 10 mNm. This leaves 10 mNm. With $J = 5·10^{-6}$ kg·m² that is 2000 rad/s².',
    }),

    h({ de: 'Bürstenmotor oder BLDC?', en: 'Brushed motor or BLDC?' }),
    table({
      head: { de: ['', 'Bürstenmotor', 'BLDC'], en: ['', 'Brushed motor', 'BLDC'] },
      rows: [
        [{ de: 'Verschleiß', en: 'Wear' }, { de: 'Bürsten nutzen sich ab', en: 'brushes wear out' }, { de: 'nur die Lager', en: 'only the bearings' }],
        [{ de: 'Ansteuerung', en: 'Control' }, { de: 'einfach: Gleichspannung genügt', en: 'simple: a DC voltage is enough' }, { de: 'aufwendig: sechs Transistoren und Logik', en: 'complex: six transistors and logic' }],
        [{ de: 'Drehzahl', en: 'Speed' }, { de: 'durch Bürsten und Kommutator begrenzt', en: 'limited by brushes and commutator' }, { de: 'höher möglich', en: 'can be higher' }],
        [{ de: 'Trägheit des Rotors', en: 'Rotor inertia' }, { de: 'größer: Eisen und Kupfer drehen mit', en: 'larger: iron and copper turn too' }, { de: 'kleiner beim Innenläufer', en: 'smaller with an inner rotor' }],
        [{ de: 'Verluste', en: 'Losses' }, { de: 'Bürstenreibung, Wärme im Rotor', en: 'brush friction, heat in the rotor' }, { de: 'in den Transistoren, Wärme im Stator', en: 'in the transistors, heat in the stator' }],
        [{ de: 'Rotorlage', en: 'Rotor position' }, { de: 'nicht nötig', en: 'not needed' }, { de: 'nötig: Hallsensoren oder Gegenspannung', en: 'needed: Hall sensors or back-EMF' }],
      ],
    }),
    p({
      de: 'Typische Einsätze sind Lüfter, Drohnen, Akkuschrauber, E-Bikes und Pumpen. Dort zählen lange Lebensdauer, wenig Gewicht und hoher Wirkungsgrad.',
      en: 'Typical uses are fans, drones, cordless drills, e-bikes and pumps. There long life, low weight and high efficiency count.',
    }),
    note({
      de: [
        'Magnet auf dem Rotor, drei Wicklungen im Stator. Sechs Transistoren ersetzen Bürsten und Kommutator.',
        'Sechs Schritte zu 60° elektrisch: eine Phase Plus, eine Minus, eine aus. Das Feld liegt 120° bis 60° vor dem Rotor.',
        '$θ = p·φ$ und $6·p$ Schritte pro Umdrehung. Die Lage kommt von Hallsensoren oder von der Gegenspannung.',
      ],
      en: [
        'Magnet on the rotor, three windings in the stator. Six transistors replace brushes and commutator.',
        'Six steps of 60° electrical: one phase plus, one minus, one off. The field is 120° to 60° ahead of the rotor.',
        '$θ = p·φ$ and $6·p$ steps per turn. The position comes from Hall sensors or from the back-EMF.',
      ],
    }),
    quiz([
      {
        q: { de: 'Ein BLDC hat $p = 7$ Polpaare. Wie viele Schritte braucht eine Umdrehung?', en: 'A BLDC has $p = 7$ pole pairs. How many steps does one turn need?' },
        answer: 42, unit: { de: 'Schritte', en: 'steps' }, decimals: 0,
        why: { de: '$6·p = 6·7 = 42$.', en: '$6·p = 6·7 = 42$.' },
      },
      {
        q: { de: 'Ein Motor mit $p = 3$ dreht mit 6000 min⁻¹. Wie viele Schritte pro Sekunde schaltet die Elektronik?', en: 'A motor with $p = 3$ turns at 6000 min⁻¹. How many steps per second do the electronics switch?' },
        answer: 1800, unit: '1/s', decimals: 0,
        why: { de: '$6000/60 = 100$ Umdrehungen pro Sekunde. Mal $6·3 = 18$ Schritte gibt 1800.', en: '$6000/60 = 100$ turns per second. Times $6·3 = 18$ steps gives 1800.' },
      },
      {
        q: { de: 'In einem Schritt liegt B an Plus und C an Minus. Was kommt im nächsten Schritt?', en: 'In one step B is at plus and C is at minus. What comes in the next step?' },
        options: { de: ['A an Plus, C an Minus, B aus', 'B an Plus, A an Minus, C aus', 'C an Plus, B an Minus, A aus'], en: ['A at plus, C at minus, B off', 'B at plus, A at minus, C off', 'C at plus, B at minus, A off'] },
        correct: 1,
        why: { de: 'Das war Schritt 3. In Schritt 4 bleibt B an Plus. A übernimmt Minus von C.', en: 'That was step 3. In step 4 B stays at plus. A takes over minus from C.' },
      },
      {
        q: { de: 'Warum braucht ein sensorloser BLDC eine Anlaufprozedur?', en: 'Why does a sensorless BLDC need a start-up routine?' },
        options: { de: ['Die Transistoren müssen erst warm werden', 'Der Magnet ist im Stillstand unmagnetisch', 'Im Stillstand gibt es keine Gegenspannung'], en: ['The transistors must warm up first', 'The magnet is not magnetic at standstill', 'At standstill there is no back-EMF'] },
        correct: 2,
        why: { de: '$u_i$ ist proportional zu $ω$. Bei $ω = 0$ fehlt das Signal für die Lage.', en: '$u_i$ is proportional to $ω$. At $ω = 0$ the position signal is missing.' },
      },
    ]),
  ],
};
