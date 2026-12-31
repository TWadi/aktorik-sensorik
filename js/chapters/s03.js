// S03 — Measuring position: the potentiometer (loading error) and the LVDT.

import { h, p, anim, formula, tryIt, note, steps, example, quiz, table } from '../core/dsl.js';
import { clamp } from '../core/draw.js';
import {
  EXAMPLE_POT, EXAMPLE_LVDT, potIdeal, potLoaded, potError, potLoadCurrent, potWorstError,
  lvdtSecondaries, lvdtOutput,
} from '../physics/position.js';

const RM_SERIES = [1e3, 2e3, 5e3, 1e4, 2e4, 5e4, 1e5, 2e5, 5e5, 1e6]; // log scale in 1-2-5 steps

const potAnim = {
  id: 's03-pot',
  title: { de: 'Poti als Spannungsteiler, mit und ohne Last', en: 'Pot as a voltage divider, with and without load' },
  hint: {
    de: 'Zieh den grünen Schleifer oder nimm den Regler. Orange Punkte zeigen den Strom durch $R_m$, nicht maßstäblich.',
    en: 'Drag the green wiper or use the slider. Orange dots show the current through $R_m$, not to scale.',
  },
  height: 420,
  build(st) {
    const { D, C, t } = st;
    const { R } = EXAMPLE_POT;
    // region plan (760 × 420)
    //   left 16..352: circuit · source x = 58 · track x = 150, y 80..310 (x = 1 at the top)
    //                 wiper bus x = 236 · meter box 250..352 × 130..352 · values below at y 376..395
    //   right 414..736 × 50..330: plot U_a over x; legend, error and worst case in the free top-left corner
    const TX = 150, TOP = 80, BOT = 310, BUS = 236, OUT = 150, RAIL = 340;
    const yOf = (x) => BOT - x * (BOT - TOP);
    const rmOf = (v) => RM_SERIES[clamp(Math.round(v), 0, RM_SERIES.length - 1)];
    let flow = 0, drag = false;

    const xS = st.slider({ label: { de: 'Schleifer $x$', en: 'Wiper $x$' }, min: 0, max: 1, step: 0.01, value: 0.5 });
    const rmS = st.slider({
      label: { de: 'Messgerät $R_m$', en: 'Meter $R_m$' }, min: 0, max: RM_SERIES.length - 1, step: 1, value: 6,
      fmt: (v) => st.si(rmOf(v), 'Ω'),
    });
    const ueS = st.slider({ label: { de: 'Speisung $U_e$', en: 'Supply $U_e$' }, min: 5, max: 10, step: 0.5, value: 10, unit: 'V' });

    const grab = (py) => xS.set(clamp(Math.round(((BOT - py) / (BOT - TOP)) * 100) / 100, 0, 1));
    st.pointer({
      down(px, py) { drag = px < 250; if (drag) grab(py); },
      move(px, py, held) { if (drag && held) grab(py); },
      up() { drag = false; },
    });

    st.loop((dt) => {
      const x = clamp(xS.value, 0, 1), Rm = rmOf(rmS.value), Ue = ueS.value;
      const ideal = potIdeal(x, Ue), real = potLoaded(x, Ue, R, Rm);
      const err = potError(x, R, Rm);
      const im = potLoadCurrent(x, Ue, R, Rm);
      const worst = potWorstError(R, Rm);
      flow += Math.sqrt(im / 1e-3) * 60 * dt; // compressed: four times the current, twice the speed
      const yw = yOf(x);

      D.clear();
      // --- supply and track
      D.wire([[58, 179], [58, 52], [TX, 52], [TX, TOP]]);
      D.wire([[TX, BOT], [TX, RAIL], [58, RAIL], [58, 211]]);
      D.source(58, 195, 16, { label: 'U_e', labelCol: C.U });
      D.text(`R = ${st.si(R, 'Ω')}`, 104, 42, { size: 12.5, align: 'center' });
      D.rect(TX - 11, TOP, 22, BOT - TOP, { fill: C.panel });
      D.rect(TX - 11, yw, 22, BOT - yw, { fill: C.hi });
      D.rect(TX - 11, TOP, 22, BOT - TOP, { stroke: C.ink, lw: 2 });
      [0, 0.5, 1].forEach((v) => {
        D.line(TX - 17, yOf(v), TX - 11, yOf(v), C.dim, 1.5);
        D.text(st.num(v, 2), TX - 21, yOf(v), { size: 12, col: C.dim, align: 'right', base: 'middle' });
      });
      if (BOT - yw >= 34) D.text('R_x', TX + 18, (yw + BOT) / 2, { size: 12.5, base: 'middle' });

      // --- meter with its input resistance
      D.rect(250, 130, 102, 222, { stroke: C.dim, lw: 1.2, dash: [5, 4], r: 6 });
      D.text(t({ de: 'Messgerät', en: 'meter' }), 301, 122, { size: 12, col: C.dim, align: 'center' });
      D.wire([[BUS, yw], [BUS, OUT], [328, OUT], [328, 230]]);
      D.wire([[328, 260], [328, RAIL], [TX, RAIL]]);
      D.resistor(268, OUT, 268, RAIL, { label: 'R_m', labelOff: 26 });
      D.meter(328, 245, 15, 'V', { col: C.U });
      D.node(268, OUT); D.node(268, RAIL); D.node(TX, RAIL);
      D.gnd(TX, RAIL);
      D.flow([[TX + 13, yw], [BUS, yw], [BUS, OUT], [268, OUT], [268, RAIL], [TX, RAIL]], flow);

      // --- wiper
      D.arrow(BUS, yw, TX + 13, yw, C.w, 3);
      D.circle(BUS, yw, 6, { fill: C.w });
      D.text(`x = ${st.fix(x, 2)}`, 199, yw - 10, { size: 13, bold: true, col: C.w, align: 'center' });

      D.text(`U_a = ${st.fix(real, 2)} V`, 301, 376, { size: 15, bold: true, col: C.U, align: 'center' });
      D.text(`${t({ de: 'ideal', en: 'ideal' })}: ${st.fix(ideal, 2)} V`, 301, 395, { size: 12.5, col: C.dim, align: 'center' });
      D.text(`${t({ de: 'Strom durch R_m', en: 'current through R_m' })}: ${st.si(im, 'A')}`, 24, 386, { size: 12.5, col: C.i });

      // --- U_a over x
      const m = D.map({ x: 414, y: 50, w: 322, h: 280, x0: 0, x1: 1, y0: 0, y1: 10 });
      D.axes(m, {
        xt: [0, 0.25, 0.5, 0.75, 1], xf: (v) => st.num(v, 2), yt: [0, 2, 4, 6, 8, 10],
        yl: 'U_a in V', xl: t({ de: 'Schleiferstellung x', en: 'wiper position x' }),
      });
      D.vline(m, worst.x, C.faint);
      D.curve(m, (v) => potIdeal(v, Ue), 0, 1, C.dim, 1.6, [6, 5]);
      D.curve(m, (v) => potLoaded(v, Ue, R, Rm), 0, 1, C.U, 2.6);
      D.line(m.X(x), m.Y(ideal), m.X(x), m.Y(real), C.bad, 3.5);
      D.circle(m.X(x), m.Y(ideal), 4.5, { fill: C.panel, stroke: C.dim, lw: 2 });
      D.dot(m, x, real, C.U, 5);
      D.legend([[t({ de: 'ideal', en: 'ideal' }), C.dim], [t({ de: 'mit R_m', en: 'with R_m' }), C.U]], 426, 70);
      D.legend([[`${t({ de: 'Fehler', en: 'error' })}: ${st.fix(real - ideal, 3)} V`, C.bad]], 426, 92);
      D.text(`${t({ de: 'größter Fehler bei', en: 'largest error at' })} x ≈ ${st.fix(worst.x, 2)}`, 426, 114, { size: 12, col: C.dim });

      st.readout(`${t({ de: 'ideal', en: 'ideal' })}: $U_a$ = <b>${st.fix(ideal, 3)} V</b> &nbsp;·&nbsp; <span class="U">${t({ de: 'mit $R_m$', en: 'with $R_m$' })}: $U_a$ = <b>${st.fix(real, 3)} V</b></span> &nbsp;·&nbsp; ${t({ de: 'Fehler', en: 'error' })}: <b>${st.fix(real - ideal, 3)} V</b> = ${st.fix(err * 100, 2)} % ${t({ de: 'von', en: 'of' })} $U_e$ &nbsp;·&nbsp; <span class="i">${t({ de: 'Strom durch $R_m$', en: 'current through $R_m$' })}: ${st.si(im, 'A')}</span>`);
    });
  },
};

const lvdtAnim = {
  id: 's03-lvdt',
  title: { de: 'LVDT: zwei Sekundärspulen gegeneinander', en: 'LVDT: two secondary coils against each other' },
  hint: {
    de: 'Zeitlupe: Echte LVDT arbeiten mit einigen Kilohertz. Die Kopplung ist hier ideal linear gerechnet.',
    en: 'Slow motion: real LVDTs work at a few kilohertz. The coupling is modelled as ideally linear here.',
  },
  height: 440,
  build(st) {
    const { D, C, t } = st;
    const { Up, k, stroke } = EXAMPLE_LVDT;
    const MM = stroke * 1000; // stroke to each side in mm
    // region plan (760 × 440)
    //   top 40..202: LVDT in section · coils S1 110..250, P 250..390, S2 390..530 (upper 62..92, lower 128..158)
    //                core 240 px long in the tube 95..125, travel ±50 px · push rod with pointer on the scale 550..650
    //                amplitude bars 168..178 below the secondaries, values at y 197
    //   bottom left 62..352 × 240..380: scope · bottom right 446..736 × 240..380: output over x
    const CX = 320, CW = 140, TRAVEL = 50;
    const F = 0.5, SPAN = 4; // drawn carrier: 0.5 Hz, the scope shows two periods
    let time = 0;

    const xS = st.slider({ label: { de: 'Kernstellung $x$', en: 'Core position $x$' }, min: -MM, max: MM, step: 0.5, value: 4, unit: 'mm' });

    const signed = (v, dec) => `${Number(v.toFixed(dec)) > 0 ? '+' : ''}${st.fix(v, dec)}`;
    const tick = (v) => st.num(v, 2);

    const coil = (x0, label) => {
      [62, 128].forEach((y0) => {
        D.rect(x0, y0, CW, 30, { fill: C.panel, stroke: C.ink, lw: 1.5 });
        for (let r = 0; r < 3; r++) for (let c = 0; c < 14; c++) D.circle(x0 + 5 + c * 10, y0 + 5 + r * 10, 3.6, { fill: C.cu });
      });
      D.text(label, x0 + CW / 2, 52, { size: 12.5, align: 'center', bold: true });
    };

    st.loop((dt) => {
      time += dt;
      const mm = clamp(xS.value, -MM, MM), xn = mm / MM;
      const { u1, u2 } = lvdtSecondaries(xn, Up, k);
      const out = lvdtOutput(xn, Up, k);
      const full = k * Up;

      D.clear();
      // --- LVDT in section
      coil(CX - CW * 1.5, t({ de: 'Sekundär 1', en: 'Secondary 1' }));
      coil(CX - CW / 2, t({ de: 'Primär ~', en: 'Primary ~' }));
      coil(CX + CW / 2, t({ de: 'Sekundär 2', en: 'Secondary 2' }));
      D.poly([[536, 95], [104, 95], [104, 125], [536, 125]], C.ink, 1.5);
      const cc = CX + xn * TRAVEL, tip = 600 + xn * TRAVEL;
      D.line(cc + 120, 110, tip, 110, C.ink, 4);
      D.line(tip, 98, tip, 122, C.ink, 4);
      D.rect(cc - 120, 100, 240, 20, { fill: C.fe, stroke: C.ink, lw: 1.5, r: 3 });
      D.text(t({ de: 'Eisenkern', en: 'iron core' }), cc, 110, { size: 12, align: 'center', base: 'middle', bg: C.panel });
      // position scale under the rod end
      D.line(550, 140, 650, 140, C.dim, 1.5);
      [-1, -0.5, 0, 0.5, 1].forEach((v) => D.line(600 + v * TRAVEL, 140, 600 + v * TRAVEL, Number.isInteger(v) ? 149 : 145, C.dim, 1.5));
      [-1, 0, 1].forEach((v) => D.text(signed(v * MM, 0), 600 + v * TRAVEL, 162, { size: 12, col: C.dim, align: 'center' }));
      D.text('mm', 670, 162, { size: 12, col: C.dim });
      D.poly([[tip, 137], [tip - 6, 126], [tip + 6, 126]], null, 0, { close: true, fill: C.w });
      D.text(`x = ${signed(mm, 1)} mm`, 600, 84, { size: 14, bold: true, col: C.w, align: 'center' });
      // amplitudes of the two secondaries and their difference
      D.bar(CX - CW * 1.5, 168, CW, 10, u1 / full, C.U);
      D.bar(CX + CW / 2, 168, CW, 10, u2 / full, C.U);
      D.text(`U_1 = ${st.fix(u1, 2)} V`, CX - CW, 197, { size: 12.5, align: 'center' });
      D.text(`U_2 = ${st.fix(u2, 2)} V`, CX + CW, 197, { size: 12.5, align: 'center' });
      D.text('U_a = U_2 − U_1', CX, 180, { size: 13, bold: true, col: C.U, align: 'center' });
      D.text(`${signed(out.signed, 2)} V`, CX, 197, { size: 13, bold: true, col: C.U, align: 'center' });

      // --- scope: primary (thin) and output (bold), running
      const wt = (tt) => 2 * Math.PI * F * tt;
      const ms = D.map({ x: 62, y: 240, w: 290, h: 140, x0: time - SPAN, x1: time, y0: -6, y1: 6 });
      D.axes(ms, { xt: [], yt: [-4, 0, 4], yf: tick, yl: t({ de: 'Spannung in V', en: 'voltage in V' }), xl: t({ de: 'Zeit →', en: 'time →' }) });
      D.curve(ms, (tt) => Up * Math.sin(wt(tt)), ms.x0, ms.x1, C.dim, 1.3);
      D.curve(ms, (tt) => out.signed * Math.sin(wt(tt)), ms.x0, ms.x1, C.U, 2.8);
      D.dot(ms, time, out.signed * Math.sin(wt(time)), C.U, 4);
      D.legend([['U_p', C.dim], ['U_a', C.U]], 262, 232);
      const phaseMsg = out.phase === null
        ? t({ de: 'Kern in der Mitte: U_a = 0', en: 'core centred: U_a = 0' })
        : out.phase === 0
          ? t({ de: 'U_a schwingt mit U_p: Phase 0°', en: 'U_a swings with U_p: phase 0°' })
          : t({ de: 'U_a schwingt gegen U_p: Phase 180°', en: 'U_a swings against U_p: phase 180°' });
      D.text(phaseMsg, 62, 411, { size: 12.5, bold: true });

      // --- output over the core position
      const mp = D.map({ x: 446, y: 240, w: 290, h: 140, x0: -MM, x1: MM, y0: -5, y1: 5 });
      D.axes(mp, {
        xt: [-10, -5, 0, 5, 10], xf: tick, yt: [-4, -2, 0, 2, 4], yf: tick,
        yl: t({ de: 'Ausgang in V', en: 'output in V' }), xl: t({ de: 'Kernstellung x in mm', en: 'core position x in mm' }),
      });
      D.vline(mp, mm, C.w);
      D.curve(mp, (v) => lvdtOutput(v / MM, Up, k).signed, -MM, MM, C.U, 3);
      D.curve(mp, (v) => lvdtOutput(v / MM, Up, k).amp, -MM, MM, C.ink, 1.6, [4, 6]);
      D.dot(mp, mm, out.amp, C.ink, 3);
      D.dot(mp, mm, out.signed, C.U, 5);
      D.legend([[t({ de: 'Betrag', en: 'magnitude' }), C.ink], [t({ de: 'mit Vorzeichen', en: 'signed' }), C.U]], 552, 232);

      st.readout(`<span class="w">$x$ = <b>${signed(mm, 1)} mm</b></span> &nbsp;·&nbsp; <span class="U">${t({ de: 'Amplitude von $U_a$', en: 'amplitude of $U_a$' })}: <b>${st.fix(out.amp, 2)} V</b></span> &nbsp;·&nbsp; ${t({ de: 'Phase', en: 'phase' })}: <b>${out.phase === null ? '–' : `${out.phase}°`}</b> &nbsp;·&nbsp; ${t({ de: 'demoduliert', en: 'demodulated' })}: <b>${signed(out.signed, 2)} V</b>`);
    });
  },
};

export default {
  id: 's03',
  blocks: [
    h({ de: 'Das Poti als Wegsensor', en: 'The pot as a position sensor' }),
    p({
      de: 'Ein <b>Potentiometer</b> (Poti) ist eine Widerstandsbahn mit einem Schleifer. Der <b>Schleifer</b> ist ein Kontakt, der auf der Bahn gleitet. Er fährt mit dem Messobjekt mit und greift einen Teil der Spannung ab.',
      en: 'A <b>potentiometer</b> (pot) is a resistive track with a sliding contact, the <b>wiper</b> (Schleifer). The wiper moves with the object. It taps a part of the voltage.',
    }),
    formula('$U_a = U_e·x$ &emsp;&emsp; $x = [[R_x|R]]$', {
      de: [['U_a', 'Spannung am Schleifer (Ausgang) in V.'], ['U_e', 'Speisespannung über der ganzen Bahn in V.'], ['x', 'Schleiferstellung von 0 (unten) bis 1 (oben), ohne Einheit.'], ['R', 'Widerstand der ganzen Bahn in Ω.'], ['R_x', 'Widerstand vom unteren Ende bis zum Schleifer in Ω.']],
      en: [['U_a', 'voltage at the wiper (output) in V.'], ['U_e', 'supply voltage across the whole track in V.'], ['x', 'wiper position from 0 (bottom) to 1 (top), no unit.'], ['R', 'resistance of the whole track in Ω.'], ['R_x', 'resistance from the lower end to the wiper in Ω.']],
    }),
    p({
      de: 'Zahlen: Die Bahn hat $R = 10$ kΩ, der Schleifer steht bei $R_x = 3$ kΩ. Also ist $x = 0,3$. Mit $U_e = 10$ V misst du $U_a = 3$ V.',
      en: 'Numbers: the track has $R = 10$ kΩ, the wiper stands at $R_x = 3$ kΩ. So $x = 0.3$. With $U_e = 10$ V you measure $U_a = 3$ V.',
    }),
    p({
      de: 'Das gilt aber nur, wenn niemand Strom abzapft. Jedes Messgerät hat einen Eingangswiderstand $R_m$ (in Ω) und zieht etwas Strom. Was das anrichtet, siehst du hier.',
      en: 'But this only holds if nobody draws current. Every meter has an input resistance $R_m$ (Eingangswiderstand, in Ω) and takes a little current. Here you see what that does.',
    }),
    anim(potAnim),
    tryIt({
      de: [
        'Zieh den Schleifer von unten nach oben. $U_a$ wächst mit der Stellung $x$.',
        'Stell $x = 0,5$ und $R_m = 100$ kΩ ein. Das Messgerät zeigt 4,88 V statt 5 V.',
        'Schieb $R_m$ auf 1 kΩ. Die Kurve hängt weit durch, es bleiben nur 1,43 V.',
        'Fahr jetzt an beide Enden der Bahn. Dort stimmt der Wert trotzdem.',
        'Stell $R_m = 1$ MΩ ein. Die Punkte stehen fast still, und der Fehler verschwindet.',
      ],
      en: [
        'Drag the wiper from the bottom to the top. $U_a$ grows with the position $x$.',
        'Set $x = 0.5$ and $R_m = 100$ kΩ. The meter shows 4.88 V instead of 5 V.',
        'Move $R_m$ to 1 kΩ. The curve sags a lot, only 1.43 V are left.',
        'Now go to both ends of the track. There the value is right anyway.',
        'Set $R_m = 1$ MΩ. The dots almost stand still, and the error vanishes.',
      ],
    }),

    h({ de: 'Ohne Last: ein verschiebbarer Teiler', en: 'Without load: a divider you can shift' }),
    p({
      de: 'Der Schleifer teilt die Bahn in zwei Stücke. Unten liegt $R_x$, oben der Rest $R − R_x$. Das ist ein <b>Spannungsteiler</b>, dessen Teilung du verschieben kannst.',
      en: 'The wiper splits the track into two pieces. Below is $R_x$, above is the rest $R − R_x$. This is a <b>voltage divider</b> (Spannungsteiler) whose split you can shift.',
    }),
    steps({
      de: [
        'Durch die ganze Bahn fließt der Strom $I = [[U_e|R]]$.',
        'Am unteren Stück liegt die Spannung $U_a = R_x·I$.',
        '$I$ einsetzen: $U_a = U_e·[[R_x|R]]$.',
        'Den Bruch kurz $x$ nennen: $U_a = U_e·x$.',
      ],
      en: [
        'The current $I = [[U_e|R]]$ flows through the whole track.',
        'The voltage across the lower piece is $U_a = R_x·I$.',
        'Insert $I$: $U_a = U_e·[[R_x|R]]$.',
        'Call the fraction $x$: $U_a = U_e·x$.',
      ],
    }),
    p({
      de: 'In Worten: Die Spannung ist proportional zum Weg. Ist die Bahn 50 mm lang, dann heißt $U_a = 3$ V von 10 V: Der Schleifer steht bei $0,3·50 = 15$ mm.',
      en: 'In words: the voltage is proportional to the position. If the track is 50 mm long, $U_a = 3$ V out of 10 V means: the wiper stands at $0.3·50 = 15$ mm.',
    }),

    h({ de: 'Mit Last: das Messgerät stört', en: 'With load: the meter disturbs' }),
    p({
      de: 'Das Messgerät liegt <b>parallel</b> zum unteren Stück. Der Strom hat dort jetzt zwei Wege. Zwei Wege heißt weniger Widerstand, und an weniger Widerstand liegt weniger Spannung. $U_a$ sinkt.',
      en: 'The meter lies in <b>parallel</b> with the lower piece. The current now has two paths there. Two paths mean less resistance, and less resistance gets less voltage. $U_a$ drops.',
    }),
    p({
      de: 'Wie viel genau? Zuerst fassen wir $R_x$ und $R_m$ zu einem Widerstand $R_p$ zusammen. Das p steht für „parallel“.',
      en: 'How much exactly? First we combine $R_x$ and $R_m$ into one resistance $R_p$. The p stands for “parallel”.',
    }),
    steps({
      de: [
        'Parallelschaltung: $R_p = [[R_x·R_m|R_x + R_m]]$.',
        'Neuer Teiler, oben $R − R_x$ und unten $R_p$: $[[U_a|U_e]] = [[R_p|R − R_x + R_p]]$.',
        'Wir nehmen Zähler und Nenner mal $R_x + R_m$. Der Zähler wird $R_x·R_m$.',
        'Der Nenner wird $(R − R_x)·(R_x + R_m) + R_x·R_m$.',
        'Klammer auflösen: $(R − R_x)·R_x + R·R_m − R_x·R_m + R_x·R_m$.',
        'Die letzten zwei Teile heben sich auf. Es bleibt $(R − R_x)·R_x + R·R_m$.',
      ],
      en: [
        'Parallel circuit: $R_p = [[R_x·R_m|R_x + R_m]]$.',
        'New divider, $R − R_x$ on top and $R_p$ below: $[[U_a|U_e]] = [[R_p|R − R_x + R_p]]$.',
        'We multiply top and bottom by $R_x + R_m$. The top becomes $R_x·R_m$.',
        'The bottom becomes $(R − R_x)·(R_x + R_m) + R_x·R_m$.',
        'Multiply out the bracket: $(R − R_x)·R_x + R·R_m − R_x·R_m + R_x·R_m$.',
        'The last two parts cancel. $(R − R_x)·R_x + R·R_m$ remains.',
      ],
    }),
    p({
      de: 'Jetzt machen wir daraus eine Formel mit $x$. Dazu ersetzen wir $R_x$ durch $x·R$.',
      en: 'Now we turn this into a formula with $x$. To do so we replace $R_x$ by $x·R$.',
    }),
    steps({
      de: [
        'Der Zähler wird $x·R·R_m$.',
        'Aus $R − R_x$ wird $R − x·R = (1 − x)·R$.',
        'Der Nenner wird $(1 − x)·R·x·R + R·R_m$.',
        'Oben und unten durch $R·R_m$ teilen. Oben bleibt nur $x$.',
        'Unten wird aus $R·R_m$ eine 1. Aus dem anderen Teil wird $x·(1 − x)·R/R_m$. Fertig.',
      ],
      en: [
        'The top becomes $x·R·R_m$.',
        '$R − R_x$ becomes $R − x·R = (1 − x)·R$.',
        'The bottom becomes $(1 − x)·R·x·R + R·R_m$.',
        'Divide top and bottom by $R·R_m$. Only $x$ remains on top.',
        'Below, $R·R_m$ becomes 1. The other part becomes $x·(1 − x)·R/R_m$. Done.',
      ],
    }),
    formula('$[[U_a|U_e]] = [[x|1 + x·(1 − x)·R/R_m]]$', {
      de: [['x', 'der ideale Wert ohne Last.'], ['R/R_m', 'Bahn geteilt durch Messgerät, ohne Einheit. Klein ist gut.'], ['x·(1 − x)', 'ist an beiden Enden null. Dort stört die Last nicht.']],
      en: [['x', 'the ideal value without load.'], ['R/R_m', 'track divided by meter, no unit. Small is good.'], ['x·(1 − x)', 'is zero at both ends. There the load does not disturb.']],
    }),
    example({
      title: { de: 'Belastetes Poti in Mittelstellung', en: 'Loaded pot at mid position' },
      given: {
        de: ['$R = 10$ kΩ', '$R_m = 100$ kΩ', '$x = 0,5$', '$U_e = 10$ V'],
        en: ['$R = 10$ kΩ', '$R_m = 100$ kΩ', '$x = 0.5$', '$U_e = 10$ V'],
      },
      steps: {
        de: [
          'Ohne Last: $U_a = 10·0,5 = 5$ V.',
          'Nenner mit Last: $1 + 0,5·0,5·[[10|100]] = 1,025$.',
          'Mit Last: $U_a = 10·[[0,5|1,025]] = 4,878$ V.',
          'Probe über die Parallelschaltung: $R_p = [[5·100|105]] = 4,762$ kΩ.',
          'Damit ist $U_a = 10·[[4,762|5 + 4,762]] = 4,878$ V. Passt.',
          'Es fehlen 0,122 V. Das sind 2,4 % des idealen Werts oder 1,2 % von $U_e$.',
        ],
        en: [
          'Without load: $U_a = 10·0.5 = 5$ V.',
          'Denominator with load: $1 + 0.5·0.5·[[10|100]] = 1.025$.',
          'With load: $U_a = 10·[[0.5|1.025]] = 4.878$ V.',
          'Check with the parallel circuit: $R_p = [[5·100|105]] = 4.762$ kΩ.',
          'So $U_a = 10·[[4.762|5 + 4.762]] = 4.878$ V. It fits.',
          '0.122 V are missing. That is 2.4 % of the ideal value or 1.2 % of $U_e$.',
        ],
      },
      result: { de: '$U_a ≈ 4,88$ V statt 5 V, also −2,4 %.', en: '$U_a ≈ 4.88$ V instead of 5 V, so −2.4 %.' },
    }),

    h({ de: 'Wo ist der Fehler am größten?', en: 'Where is the error largest?' }),
    p({
      de: 'Für kleine Fehler gilt: Es fehlt etwa der Anteil $x^2·(1 − x)·R/R_m$ von $U_e$. Setz drei Stellungen in $x^2·(1 − x)$ ein:',
      en: 'For small errors, about the share $x^2·(1 − x)·R/R_m$ of $U_e$ is missing. Insert three positions into $x^2·(1 − x)$:',
    }),
    table({
      head: { de: ['$x$', '$x^2·(1 − x)$'], en: ['$x$', '$x^2·(1 − x)$'] },
      rows: [
        [{ de: '0,5', en: '0.5' }, { de: '0,125', en: '0.125' }],
        ['2/3', { de: '0,148 (am größten)', en: '0.148 (largest)' }],
        [{ de: '0,8', en: '0.8' }, { de: '0,128', en: '0.128' }],
      ],
    }),
    p({
      de: 'Der größte Fehler liegt also bei etwa $x = 2/3$, nicht in der Mitte. Wie groß er wird, bestimmt das Messgerät:',
      en: 'So the largest error is at about $x = 2/3$, not in the middle. The meter decides how large it gets:',
    }),
    table({
      head: { de: ['$R_m$ im Vergleich zu $R$', 'größter Fehler in % von $U_e$'], en: ['$R_m$ compared with $R$', 'largest error in % of $U_e$'] },
      rows: [
        [{ de: 'gleich groß', en: 'equal' }, { de: '12,2 %', en: '12.2 %' }],
        [{ de: '10-mal so groß', en: '10 times as large' }, { de: '1,45 %', en: '1.45 %' }],
        [{ de: '100-mal so groß', en: '100 times as large' }, { de: '0,15 %', en: '0.15 %' }],
      ],
    }),
    p({
      de: 'Die Regel: $R_m$ muss <b>viel größer</b> sein als $R$, am besten 100-mal so groß. Oft setzt man dafür einen Verstärker zwischen Schleifer und Messgerät. Er zieht fast keinen Strom.',
      en: 'The rule: $R_m$ must be <b>much larger</b> than $R$, ideally 100 times as large. Often an amplifier is placed between wiper and meter for this. It draws almost no current.',
    }),
    p({
      de: 'Das Poti ist einfach, billig und liefert ein großes Signal. Sein Nachteil: Der Schleifer <b>reibt</b> auf der Bahn. Die Bahn verschleißt, und das Signal beginnt zu rauschen. Für Millionen Bewegungen braucht es etwas Berührungsloses.',
      en: 'The pot is simple, cheap and gives a large signal. Its drawback: the wiper <b>rubs</b> on the track. The track wears out, and the signal starts to get noisy. Millions of movements call for something without contact.',
    }),

    h({ de: 'Ohne Berührung: Spule mit Eisenkern', en: 'No contact: a coil with an iron core' }),
    p({
      de: 'Ein Eisenkern taucht in eine Spule ein und berührt sie nicht. Eisen leitet das Magnetfeld viel besser als Luft. Je tiefer der Kern steckt, desto größer wird die <b>Induktivität</b> $L$.',
      en: 'An iron core dips into a coil without touching it. Iron conducts the magnetic field much better than air. The deeper the core sits, the larger the <b>inductance</b> $L$ becomes.',
    }),
    formula('$L = [[N^2·μ_0·μ_r·A|l]]$', {
      de: [['L', 'Induktivität in H (Henry): So stark wehrt sich die Spule gegen Stromänderungen.'], ['N', 'Windungszahl, ohne Einheit.'], ['μ_0', 'magnetische Feldkonstante, $1,257·10^{-6}$ V·s/(A·m). Sie gilt für Luft.'], ['μ_r', 'Permeabilitätszahl, ohne Einheit: So viel Mal besser als Luft leitet das Material das Feld.'], ['A', 'Querschnitt der Spule in m².'], ['l', 'Länge der Spule in m.']],
      en: [['L', 'inductance in H (henry): how strongly the coil resists changes of current.'], ['N', 'number of turns, no unit.'], ['μ_0', 'magnetic field constant, $1.257·10^{-6}$ V·s/(A·m). It holds for air.'], ['μ_r', 'relative permeability, no unit: how many times better than air the material conducts the field.'], ['A', 'cross-section of the coil in m².'], ['l', 'length of the coil in m.']],
    }),
    p({
      de: 'Zahlen: $N = 200$, $A = 1$ cm² $= 10^{-4}$ m², $l = 0,05$ m. In Luft ist $μ_r = 1$, also $L ≈ 0,1$ mH. Wirkt der Kern wie $μ_r = 50$, werden es etwa 5 mH.',
      en: 'Numbers: $N = 200$, $A = 1$ cm² $= 10^{-4}$ m², $l = 0.05$ m. In air $μ_r = 1$, so $L ≈ 0.1$ mH. If the core acts like $μ_r = 50$, it becomes about 5 mH.',
    }),
    p({
      de: 'Die Formel passt nur für „ganz ohne“ oder „ganz mit“ Kern. Dazwischen füllt das Eisen nur einen Teil der Spule. Dort wächst $L$ mit dem Weg, aber <b>nicht linear</b>: Gleiche Schritte geben ungleiche Änderungen.',
      en: 'The formula only fits “no core at all” or “core fully inside”. In between, the iron fills only a part of the coil. There $L$ grows with the position, but <b>not linearly</b>: equal steps give unequal changes.',
    }),

    h({ de: 'Der Ausweg: zwei Spulen', en: 'The way out: two coils' }),
    p({
      de: 'Beim <b>Differenzprinzip</b> teilen sich zwei gleiche Spulen einen Kern. Wandert der Kern, wächst die eine Induktivität und die andere sinkt. Ausgewertet wird nur der Unterschied.',
      en: 'In the <b>differential principle</b> (Differenzprinzip), two equal coils share one core. When the core moves, one inductance grows and the other one drops. Only the difference is used.',
    }),
    p({
      de: 'Zahlen: In der Mitte haben beide 5 mH, der Unterschied ist 0. Der Kern wandert ein Stück: 5,4 mH und 4,6 mH. Der Unterschied ist 0,8 mH, also doppelt so groß wie die einzelne Änderung.',
      en: 'Numbers: in the centre both have 5 mH, the difference is 0. The core moves a little: 5.4 mH and 4.6 mH. The difference is 0.8 mH, so twice the single change.',
    }),
    p({
      de: 'Das bringt drei Vorteile. Das Signal ist doppelt so groß. Die Krümmungen der beiden Kurven heben sich um die Mitte fast auf. Und Wärme trifft beide Spulen gleich, also fällt sie heraus.',
      en: 'This brings three advantages. The signal is twice as large. The bends of the two curves almost cancel around the centre. And heat affects both coils equally, so it drops out.',
    }),

    h({ de: 'Der Differentialtransformator (LVDT)', en: 'The differential transformer (LVDT)' }),
    p({
      de: 'Der <b>LVDT</b> hat drei Spulen und einen Eisenkern. Die <b>Primärspule</b> in der Mitte bekommt eine Wechselspannung $U_p$. Ihr Feld erzeugt in den beiden <b>Sekundärspulen</b> die Spannungen $U_1$ und $U_2$. Der Kern entscheidet, wer mehr abbekommt.',
      en: 'The <b>LVDT</b> (Differentialtransformator) has three coils and an iron core. The <b>primary coil</b> in the middle is fed with an AC voltage $U_p$. Its field induces the voltages $U_1$ and $U_2$ in the two <b>secondary coils</b>. The core decides who gets more.',
    }),
    formula('$U_a = U_2 − U_1$', {
      de: [['U_a', 'Ausgang in V. Die Sekundärspulen sind gegeneinander geschaltet, darum die Differenz.'], ['U_1, U_2', 'Spannungen der linken und rechten Sekundärspule in V (Amplituden).']],
      en: [['U_a', 'output in V. The secondaries are wired against each other, hence the difference.'], ['U_1, U_2', 'voltages of the left and right secondary coil in V (amplitudes).']],
    }),
    p({
      de: 'Die <b>Amplitude</b> ist der höchste Wert einer Schwingung. Zahlen: $U_2 = 3$ V und $U_1 = 1$ V ergeben eine Amplitude von 2 V.',
      en: 'The <b>amplitude</b> is the highest value of an oscillation. Numbers: $U_2 = 3$ V and $U_1 = 1$ V give an amplitude of 2 V.',
    }),
    anim(lvdtAnim),
    tryIt({
      de: [
        'Stell $x = 0$ ein. Beide Sekundärspulen liefern gleich viel, die Differenz ist null.',
        'Schieb den Kern auf +5 mm. $U_2$ wächst auf 3 V, $U_1$ sinkt auf 1 V. Die Amplitude von $U_a$ ist 2 V.',
        'Schieb auf −5 mm. Die Amplitude ist wieder 2 V. Aber $U_a$ schwingt jetzt gegen $U_p$.',
      ],
      en: [
        'Set $x = 0$. Both secondary coils deliver the same, the difference is zero.',
        'Move the core to +5 mm. $U_2$ grows to 3 V, $U_1$ drops to 1 V. The amplitude of $U_a$ is 2 V.',
        'Move to −5 mm. The amplitude is 2 V again. But now $U_a$ swings against $U_p$.',
      ],
    }),
    p({
      de: 'Die Amplitude sagt nur, <b>wie weit</b> der Kern von der Mitte weg ist. <b>Welche Seite</b> es ist, verrät die Phase. Bei 0° steigen $U_a$ und $U_p$ gemeinsam. Bei 180° steigt die eine, während die andere fällt.',
      en: 'The amplitude only says <b>how far</b> the core is from the centre. <b>Which side</b> it is, the phase reveals. At 0°, $U_a$ and $U_p$ rise together. At 180°, one rises while the other falls.',
    }),
    p({
      de: 'Eine Schaltung macht daraus eine Gleichspannung mit Vorzeichen. Das heißt <b>Demodulation</b>:',
      en: 'A circuit turns this into a DC voltage with a sign. This is called <b>demodulation</b>:',
    }),
    steps({
      de: [
        'Solange $U_p$ positiv ist, bleibt $U_a$ unverändert.',
        'Solange $U_p$ negativ ist, wird $U_a$ umgedreht (mal −1).',
        'Phase 0°: Nach dem Umdrehen sind alle Halbwellen positiv.',
        'Phase 180°: Nach dem Umdrehen sind alle Halbwellen negativ.',
        'Ein Tiefpass glättet die Halbwellen. Übrig bleibt eine ruhige Spannung, plus für rechts, minus für links.',
      ],
      en: [
        'While $U_p$ is positive, $U_a$ stays unchanged.',
        'While $U_p$ is negative, $U_a$ is flipped (times −1).',
        'Phase 0°: after flipping, all half waves are positive.',
        'Phase 180°: after flipping, all half waves are negative.',
        'A low-pass filter smooths the half waves. A calm voltage remains, plus for right, minus for left.',
      ],
    }),
    example({
      title: { de: 'Vom LVDT-Signal zum Weg', en: 'From the LVDT signal to the position' },
      given: {
        de: ['LVDT aus der Animation: 4 V Amplitude bei 10 mm', 'gemessen: Amplitude 1,2 V', 'Phase 180°'],
        en: ['LVDT of the animation: 4 V amplitude at 10 mm', 'measured: amplitude 1.2 V', 'phase 180°'],
      },
      steps: {
        de: [
          'Empfindlichkeit, also Volt pro Millimeter: $4/10 = 0,4$ V/mm.',
          'Abstand von der Mitte: $1,2/0,4 = 3$ mm.',
          'Phase 180° heißt: Der Kern steht links der Mitte.',
        ],
        en: [
          'Sensitivity, so volts per millimetre: $4/10 = 0.4$ V/mm.',
          'Distance from the centre: $1.2/0.4 = 3$ mm.',
          'Phase 180° means: the core is left of the centre.',
        ],
      },
      result: { de: '$x = −3$ mm.', en: '$x = −3$ mm.' },
    }),
    p({
      de: 'Die Animation rechnet ideal linear. Echte LVDT sind nur in einem Bereich um die Mitte linear. Dafür messen sie berührungslos, ohne Verschleiß und sehr fein.',
      en: 'The animation is ideally linear. Real LVDTs are linear only in a range around the centre. In return they measure without contact, without wear and very finely.',
    }),

    h({ de: 'Der Wirbelstromsensor', en: 'The eddy-current sensor' }),
    p({
      de: 'Hier gibt es nur eine Spule und keinen Kern. Die Spule erzeugt ein schnelles Wechselfeld. Kommt Metall in die Nähe, fließen darin kleine Kreisströme, die <b>Wirbelströme</b>. Ihr Feld wirkt auf die Spule zurück und ändert deren Wechselstromwiderstand (Impedanz).',
      en: 'Here there is only one coil and no core. The coil creates a fast alternating field. If metal comes close, small circular currents flow in it, the <b>eddy currents</b> (Wirbelströme). Their field acts back on the coil and changes its AC resistance (impedance).',
    }),
    p({
      de: 'Je kleiner der Abstand, desto stärker die Änderung. So misst man den Spalt zu einer drehenden Welle, Schwingungen oder die Dicke einer Lackschicht auf Metall.',
      en: 'The smaller the distance, the stronger the change. This is used to measure the gap to a rotating shaft, vibrations or the thickness of paint on metal.',
    }),
    table({
      head: { de: ['Vorteile', 'Nachteile'], en: ['Advantages', 'Drawbacks'] },
      rows: [
        [{ de: 'berührungslos, kein Verschleiß', en: 'no contact, no wear' }, { de: 'nur bei leitenden Zielen', en: 'only for conducting targets' }],
        [{ de: 'Öl, Staub und Wasser stören kaum', en: 'oil, dust and water hardly disturb' }, { de: 'nur kleine Abstände, meist wenige Millimeter', en: 'only small distances, mostly a few millimetres' }],
        [{ de: 'sehr schnell', en: 'very fast' }, { de: 'nicht linear und abhängig vom Metall, also kalibrieren', en: 'not linear and dependent on the metal, so calibrate' }],
      ],
    }),
    note({
      de: [
        'Poti: $U_a = U_e·x$ gilt nur, wenn $R_m$ viel größer ist als $R$.',
        'Spule mit Kern: berührungslos, aber nicht linear. Zwei Spulen und die Differenz helfen.',
        'LVDT: Kern in der Mitte heißt $U_a = 0$. Die Amplitude zeigt den Abstand, die Phase die Seite.',
      ],
      en: [
        'Pot: $U_a = U_e·x$ only holds if $R_m$ is much larger than $R$.',
        'Coil with core: no contact, but not linear. Two coils and their difference help.',
        'LVDT: core in the centre means $U_a = 0$. The amplitude shows the distance, the phase shows the side.',
      ],
    }),
    quiz([
      {
        q: {
          de: 'Ein Poti mit $R = 10$ kΩ steht in Mittelstellung, $U_e = 10$ V. Das Messgerät hat $R_m = 40$ kΩ. Wie groß ist $U_a$?',
          en: 'A pot with $R = 10$ kΩ is at mid position, $U_e = 10$ V. The meter has $R_m = 40$ kΩ. How large is $U_a$?',
        },
        answer: 4.71, unit: 'V', decimals: 2,
        why: {
          de: 'Nenner: $1 + 0,5·0,5·[[10|40]] = 1,0625$. Also $U_a = 5/1,0625$ V.',
          en: 'Denominator: $1 + 0.5·0.5·[[10|40]] = 1.0625$. So $U_a = 5/1.0625$ V.',
        },
      },
      {
        q: {
          de: 'Ein LVDT liefert 0,4 V Amplitude pro Millimeter. Du misst 2,8 V. Wie weit ist der Kern von der Mitte weg?',
          en: 'An LVDT delivers an amplitude of 0.4 V per millimetre. You measure 2.8 V. How far is the core from the centre?',
        },
        answer: 7, unit: 'mm', decimals: 0,
        why: { de: '$2,8/0,4 = 7$ mm. Die Seite verrät erst die Phase.', en: '$2.8/0.4 = 7$ mm. Only the phase reveals the side.' },
      },
      {
        q: {
          de: 'Der LVDT-Kern steht 3 mm rechts der Mitte. Du schiebst ihn auf 3 mm links der Mitte. Was ändert sich an $U_a$?',
          en: 'The LVDT core is 3 mm right of the centre. You move it to 3 mm left of the centre. What changes in $U_a$?',
        },
        options: {
          de: ['Nur die Phase: Sie springt um 180°', 'Nur die Amplitude: Sie verdoppelt sich', 'Gar nichts'],
          en: ['Only the phase: it jumps by 180°', 'Only the amplitude: it doubles', 'Nothing at all'],
        },
        correct: 0,
        why: {
          de: 'Die Amplitude hängt nur vom Abstand zur Mitte ab. Die Seite steckt in der Phase.',
          en: 'The amplitude depends only on the distance from the centre. The side is in the phase.',
        },
      },
      {
        q: { de: 'Welches Ziel kann ein Wirbelstromsensor erfassen?', en: 'Which target can an eddy-current sensor detect?' },
        options: {
          de: ['Eine Aluminiumplatte', 'Eine Glasscheibe', 'Ein Kunststoffteil'],
          en: ['An aluminium plate', 'A glass pane', 'A plastic part'],
        },
        correct: 0,
        why: { de: 'Wirbelströme fließen nur in leitendem Material.', en: 'Eddy currents only flow in conducting material.' },
      },
    ]),
  ],
};
