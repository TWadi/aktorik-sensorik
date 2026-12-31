// S04 — Rotary encoders: incremental (A, B, Z) and absolute (binary and Gray code).

import { h, p, anim, formula, tryIt, note, steps, example, quiz, table } from '../core/dsl.js';
import { clamp } from '../core/draw.js';
import {
  decoderStart, decoderNext, quadCount, angleStepDeg, countToAngleDeg, revsToRpm,
  toGray, bitsOf, readStrip, readingSteps, SENSOR_OFFSETS, ALIGNED,
} from '../physics/position.js';

const TAU = Math.PI * 2;
const wrapDeg = (deg) => ((deg % 360) + 360) % 360;

const incAnim = {
  id: 's04-incremental',
  title: { de: 'Inkrementalgeber: Scheibe, Spuren A, B, Z und Zähler', en: 'Incremental encoder: disc, tracks A, B, Z and counter' },
  hint: {
    de: 'Zeitlupe 1 : 10. Grüne Punkte markieren die Flanken, die gezählt werden. Wechselt eine Lampe zu schnell, leuchtet sie gleichmäßig.',
    en: 'Slow motion 1 : 10. Green dots mark the edges that are counted. If a lamp changes too fast, it glows steadily.',
  },
  height: 430,
  build(st) {
    const { D, C, t } = st;
    // region plan (760 × 430)
    //   left 16..340: lamps y 34..60 at x = 90, 190, 280 (state text up to x + 45) · leader lines down to the heads
    //                 disc centre (170, 232), radius 128 (y 104..360) · turning arrow radius 141 (y ≤ 373)
    //                 speed text at y 400
    //   right 360..744: traces A, B, Z in lanes x 404..736, y 50..84, 106..140, 162..196 · time labels y 214
    //                 green-dot legend y 34 · counter and direction y 242..316 · two angle bars y 340..378
    //                 message y 410
    const N = 12, SLOW = 10, WINDOW = 0.5; // lines, slow-motion factor, seconds of real time in the traces
    const CX = 170, CY = 232, R = 128, R_OUT = 118, R_IN = 74, Z_OUT = 66, Z_IN = 50;
    const PITCH = TAU / N;
    const ALPHA_A = -Math.PI / 2 - PITCH / 8, ALPHA_B = ALPHA_A + PITCH / 4;
    const PL = 404, PW = 332, LANE = 34;
    const LANES = [{ key: 'a', name: 'A', y: 50 }, { key: 'b', name: 'B', y: 106 }, { key: 'z', name: 'Z', y: 162 }];
    const MAX_STEP = PITCH / 16; // decoder sampling: four samples per quarter period

    const nS = st.slider({
      label: { de: 'Drehzahl $n$', en: 'Speed $n$' }, min: -2, max: 2, step: 0.05, value: 0.8,
      fmt: (v) => `${st.fix(v, 2)} ${t({ de: 'Umdr./s', en: 'turns/s' })}`,
    });
    const mode = st.select({
      label: { de: 'Auswertung', en: 'Counting' }, value: 4,
      options: [{ v: 1, label: '×1' }, { v: 2, label: '×2' }, { v: 4, label: '×4' }],
    });

    let theta = 0, time = 0;
    let dec = { ...decoderStart(0, N), homed: true }; // starts exactly on the reference mark
    // signal history: { t, a, b, z, lane, cnt } per edge, oldest first
    let hist = [{ t: 0, ...dec.sig, lane: null, cnt: null }];

    st.button({ de: 'Strom aus und wieder ein', en: 'Power off and on again' }, () => { dec = decoderStart(theta, N); });

    const advance = (dt) => {
      const turn = TAU * nS.value * (dt / SLOW);
      const parts = Math.max(1, Math.ceil(Math.abs(turn) / MAX_STEP));
      for (let k = 0; k < parts; k++) {
        theta += turn / parts;
        time += dt / SLOW / parts;
        const next = decoderNext(dec, theta, N);
        if (next !== dec) {
          const cnt = { 1: quadCount(dec.sig, next.sig, 1), 2: quadCount(dec.sig, next.sig, 2), 4: quadCount(dec.sig, next.sig, 4) };
          hist.push({ t: time, ...next.sig, lane: dec.sig.a !== next.sig.a ? 'a' : 'b', cnt });
          dec = next;
        }
      }
      while (hist.length > 1 && hist[1].t < time - WINDOW) hist.shift();
    };

    const ringPart = (a0, a1, r0, r1, fill) => {
      const pts = [];
      for (let k = 0; k <= 4; k++) { const a = a0 + ((a1 - a0) * k) / 4; pts.push([CX + r1 * Math.cos(a), CY + r1 * Math.sin(a)]); }
      for (let k = 4; k >= 0; k--) { const a = a0 + ((a1 - a0) * k) / 4; pts.push([CX + r0 * Math.cos(a), CY + r0 * Math.sin(a)]); }
      D.poly(pts, null, 0, { close: true, fill });
    };

    // lamp: real state while it changes slowly, a steady glow above three changes per second
    const lamp = (x, name, on, changes, head) => {
      const steady = changes > 3;
      D.line(x, 60, head[0], head[1], C.dim, 1.2);
      D.circle(head[0], head[1], 5.5, { fill: C.U, stroke: C.panel, lw: 1.5 });
      D.circle(x, 47, 13, { fill: C.panel });
      D.circle(x, 47, 13, { fill: steady ? C.hi : on ? C.U : C.panel, stroke: C.U, lw: 2 });
      D.text(name, x, 47, { size: 14, bold: true, align: 'center', base: 'middle', col: !steady && on ? C.white : C.ink });
      D.text(steady ? '0/1' : String(on), x + 20, 47, { size: 13, bold: true, base: 'middle' });
    };

    st.loop((dt) => {
      advance(dt);
      const n = nS.value;
      const m = mode.value;
      const count = dec.counts[m];
      const shown = countToAngleDeg(count, N, m);
      const real = wrapDeg((theta * 360) / TAU);

      D.clear();
      // --- disc with slots; slot k covers disc angles (−pitch/2 … 0) + k·pitch seen from head A
      D.circle(CX, CY, R, { fill: C.fe, stroke: C.ink, lw: 2 });
      for (let k = 0; k < N; k++) {
        const a = ALPHA_A + theta + k * PITCH;
        ringPart(a - PITCH / 2, a, R_IN, R_OUT, C.panel);
      }
      ringPart(ALPHA_A + theta - PITCH / 2, ALPHA_A + theta, Z_IN, Z_OUT, C.panel);
      D.circle(CX, CY, 38, { fill: C.panel, stroke: C.ink, lw: 1.5 });
      const mark = theta - Math.PI / 2;
      D.arrow(CX, CY, CX + 32 * Math.cos(mark), CY + 32 * Math.sin(mark), C.w, 3);
      D.circle(CX, CY, 4, { fill: C.ink });
      if (Math.abs(n) > 0.001) {
        const half = (0.22 + 0.17 * Math.abs(n)) * Math.sign(n);
        D.arcArrow(CX, CY, 141, Math.PI / 2 - half, Math.PI / 2 + half, C.w, 3);
      }
      D.text(`n = ${st.fix(n, 2)} ${t({ de: 'Umdr./s', en: 'turns/s' })}`, CX, 402, { size: 14, bold: true, col: C.w, align: 'center' });

      // --- heads and lamps
      const at = (alpha, r) => [CX + r * Math.cos(alpha), CY + r * Math.sin(alpha)];
      const rate = Math.abs(n) / SLOW; // drawn turns per second
      lamp(90, 'A', dec.sig.a, 2 * N * rate, at(ALPHA_A, 108));
      lamp(190, 'B', dec.sig.b, 2 * N * rate, at(ALPHA_B, 86));
      lamp(280, 'Z', dec.sig.z, 2 * rate, at(ALPHA_A, 58));

      // --- traces, newest at the right edge
      const tx = (v) => PL + PW * (1 - (time - v) / WINDOW);
      const from = Math.max(time - WINDOW, 0);
      LANES.forEach(({ key, name, y }) => {
        D.rect(PL, y - 5, PW, LANE + 10, { fill: C.panel, stroke: C.faint, lw: 1 });
        D.text(name, 366, y + LANE / 2, { size: 15, bold: true, base: 'middle' });
        D.text('1', 397, y + 3, { size: 12, col: C.dim, align: 'right', base: 'middle' });
        D.text('0', 397, y + LANE - 3, { size: 12, col: C.dim, align: 'right', base: 'middle' });
        const lvl = (v) => (v ? y + 3 : y + LANE - 3);
        const pts = [];
        hist.forEach((e, k) => {
          const x0 = tx(Math.max(e.t, from));
          const x1 = k + 1 < hist.length ? tx(Math.max(hist[k + 1].t, from)) : PL + PW;
          pts.push([x0, lvl(e[key])], [x1, lvl(e[key])]);
        });
        D.poly(pts, C.U, 2.4);
        hist.forEach((e) => { if (e.lane === key && e.t >= from && e.cnt[m] !== 0) D.circle(tx(e.t), y + LANE / 2, 4, { fill: C.w, stroke: C.panel, lw: 1 }); });
      });
      D.circle(410, 29, 4, { fill: C.w });
      D.text(`${t({ de: 'gezählte Flanke', en: 'counted edge' })} (×${m})`, 420, 33, { size: 12 });
      [[0, `−${st.num(0.5, 2)} s`, 'left'], [0.5, `−${st.num(0.25, 2)} s`, 'center'], [1, t({ de: 'jetzt', en: 'now' }), 'right']]
        .forEach(([f, label, align]) => D.text(label, PL + PW * f, 218, { size: 12, col: C.dim, align }));

      // --- counter and direction
      D.text(`${t({ de: 'Zähler', en: 'Counter' })} (×${m})`, 366, 252, { size: 12.5, col: C.dim });
      D.text(st.fix(count, 0), 366, 290, { size: 32, bold: true });
      D.text(t({ de: 'Richtung laut A und B', en: 'Direction from A and B' }), 540, 252, { size: 12.5, col: C.dim });
      const still = Math.abs(n) < 0.001;
      const dir = still ? t({ de: 'steht', en: 'at rest' })
        : dec.step > 0 ? t({ de: 'vorwärts', en: 'forward' })
          : dec.step < 0 ? t({ de: 'rückwärts', en: 'backward' }) : '–';
      const why = still || dec.step === 0 ? t({ de: 'keine neue Flanke', en: 'no new edge' })
        : dec.step > 0 ? t({ de: 'A kommt vor B', en: 'A comes before B' }) : t({ de: 'B kommt vor A', en: 'B comes before A' });
      D.text(dir, 540, 282, { size: 20, bold: true });
      D.text(why, 540, 304, { size: 12.5, col: C.dim });

      // --- angle from the counter against the true angle
      [[t({ de: 'Winkel aus Zähler', en: 'angle from count' }), shown, dec.homed ? C.U : C.bad, 340],
        [t({ de: 'wahrer Winkel', en: 'true angle' }), real, C.w, 366]].forEach(([label, deg, col, y]) => {
        D.text(label, 366, y + 6, { size: 12.5, base: 'middle' });
        D.bar(490, y, 180, 12, deg / 360, col);
        D.text(`${st.fix(deg, 1)}°`, 736, y + 6, { size: 13, bold: true, align: 'right', base: 'middle' });
      });
      if (!dec.homed) D.text(t({ de: 'Nullpunkt unbekannt: warte auf Z', en: 'Zero point unknown: waiting for Z' }), 366, 408, { size: 13, bold: true, col: C.bad });
      else D.text(t({ de: `1 Schritt = ${st.num(angleStepDeg(N, m), 3)}°`, en: `1 step = ${st.num(angleStepDeg(N, m), 3)}°` }), 366, 408, { size: 13, col: C.dim });

      st.readout(`${t({ de: 'Richtung', en: 'direction' })}: <b>${dir}</b> &nbsp;·&nbsp; ${t({ de: 'Zähler', en: 'count' })}: <b>${st.fix(count, 0)}</b> &nbsp;·&nbsp; <span class="U">${t({ de: 'Winkel aus Zähler', en: 'angle from count' })}: <b>${st.fix(shown, 1)}°</b></span> &nbsp;·&nbsp; <span class="w">${t({ de: 'wahrer Winkel', en: 'true angle' })}: <b>${st.fix(real, 1)}°</b></span> &nbsp;·&nbsp; $n$ = ${st.fix(n, 2)} ${t({ de: 'Umdr./s', en: 'turns/s' })} = ${st.fix(revsToRpm(n), 0)} min⁻¹`);
    });
  },
};

const absAnim = {
  id: 's04-absolute',
  title: { de: 'Absolutgeber: Codestreifen mit vier Spuren', en: 'Absolute encoder: code strip with four tracks' },
  hint: {
    de: 'Zieh die grüne Leselinie oder nimm den Regler. Der Streifen ist die abgerollte Codescheibe.',
    en: 'Drag the green reading line or use the slider. The strip is the code disc, unrolled.',
  },
  height: 430,
  build(st) {
    const { D, C, t } = st;
    // region plan (760 × 430)
    //   top: position label y 40 · strip x 76..716, four tracks y 56..176 (30 px each), names right-aligned at x 66
    //        reading line y 48..182 · cell numbers y 198 (highlight 184..203) · colour key y 224
    //   bottom left 24..400: headings y 252 · bit boxes x 24..194, y 262..296, names y 314
    //        decoded number x 225.., true number x 325.. · error y 346 · comment y 368 · code words y 398
    //   bottom right: plot x 450..736, y 268..376, tick labels to y 391, axis title y 407
    const BITS = 4, CELLS = 2 ** BITS;
    const X0 = 76, CELL = 40, Y0 = 56, TH = 30;
    const X = (pos) => X0 + pos * CELL;

    const stairs = new Map(); // staircase points per setting, computed once
    const stairOf = (code, shifted) => {
      const key = `${code}${shifted}`;
      if (!stairs.has(key)) {
        stairs.set(key, readingSteps(code, shifted ? SENSOR_OFFSETS : ALIGNED).flatMap((s) => [[s.x0, s.value], [s.x1, s.value]]));
      }
      return stairs.get(key);
    };
    const ideal = stairOf('binary', false);

    let pos = 7.9, sweeping = false, drag = false;
    const posS = st.slider({
      label: { de: 'Position', en: 'Position' }, min: 0, max: CELLS, step: 0.01, value: pos,
      on: (v) => { pos = v; sweeping = false; },
    });
    const codeS = st.select({
      label: { de: 'Code', en: 'Code' }, value: 'binary',
      options: [{ v: 'binary', label: { de: 'Binär', en: 'Binary' } }, { v: 'gray', label: 'Gray' }],
    });
    const offS = st.toggle({ label: { de: 'Sensoren versetzt', en: 'Sensors misaligned' }, value: false });
    st.button({ de: 'Langsam von 6 bis 9 fahren', en: 'Move slowly from 6 to 9' }, () => { pos = 6; sweeping = true; st.play(); });

    const moveTo = (px) => {
      pos = clamp(Math.round(((px - X0) / CELL) * 100) / 100, 0, CELLS);
      posS.set(pos);
      sweeping = false;
    };
    st.pointer({
      down(px, py) { drag = py < 235; if (drag) moveTo(px); },
      move(px, py, held) { if (drag && held) moveTo(px); },
      up() { drag = false; },
    });

    st.loop((dt) => {
      if (sweeping) {
        pos = Math.min(9, pos + 0.3 * dt);
        posS.set(Math.round(pos * 100) / 100);
        if (pos >= 9) sweeping = false;
      }
      const code = codeS.value, shifted = offS.value;
      const offsets = shifted ? SENSOR_OFFSETS : ALIGNED;
      const r = readStrip(pos, code, offsets);
      const wrong = Math.abs(r.error) > 1;
      const letter = code === 'gray' ? 'g' : 'b';

      D.clear();
      // --- code strip
      D.rect(X(r.truth), Y0 + BITS * TH + 8, CELL, 19, { fill: C.hi });
      D.rect(X0, Y0, CELLS * CELL, BITS * TH, { fill: C.panel });
      for (let c = 0; c < CELLS; c++) {
        const word = bitsOf(code === 'gray' ? toGray(c) : c, BITS);
        word.forEach((bit, k) => { if (bit) D.rect(X(c), Y0 + k * TH, CELL, TH, { fill: C.U }); });
        D.text(String(c), X(c) + CELL / 2, Y0 + BITS * TH + 22, { size: 12.5, align: 'center', bold: c === r.truth });
      }
      for (let k = 0; k <= BITS; k++) D.line(X0, Y0 + k * TH, X(CELLS), Y0 + k * TH, C.ink, 1);
      for (let c = 0; c <= CELLS; c++) D.line(X(c), Y0, X(c), Y0 + BITS * TH, C.faint, 1);
      for (let k = 0; k < BITS; k++) D.text(`${letter}_${BITS - 1 - k}`, 66, Y0 + (k + 0.5) * TH, { size: 14, bold: true, align: 'right', base: 'middle' });
      D.text(t({ de: 'blau = 1 · hell/leer = 0 · grüne Punkte = Sensoren', en: 'blue = 1 · empty = 0 · green dots = sensors' }), X0, 226, { size: 12, col: C.dim });

      // --- reading line and one sensor per track
      D.line(X(pos), Y0 - 8, X(pos), Y0 + BITS * TH + 6, C.w, 2.5);
      offsets.forEach((off, k) => D.circle(X(pos + off), Y0 + (k + 0.5) * TH, 6, { fill: C.w, stroke: C.panel, lw: 2 }));
      D.text(`${t({ de: 'Position', en: 'position' })} ${st.fix(pos, 2)}`, clamp(X(pos), 90, 680), 40, { size: 14, bold: true, col: C.w, align: 'center' });

      // --- what the sensors deliver
      D.text(t({ de: 'gelesene Bits', en: 'bits read' }), 24, 252, { size: 12.5, col: C.dim });
      r.bits.forEach((bit, k) => {
        const x = 24 + k * 44;
        D.rect(x, 262, 38, 34, { fill: C.panel });
        D.rect(x, 262, 38, 34, { fill: bit ? C.U : C.panel, stroke: C.U, lw: 2, r: 4 });
        D.text(String(bit), x + 19, 279, { size: 19, bold: true, align: 'center', base: 'middle', col: bit ? C.white : C.ink });
        D.text(`${letter}_${BITS - 1 - k}`, x + 19, 313, { size: 12.5, col: C.dim, align: 'center' });
      });
      D.text(t({ de: 'erkannte Zahl', en: 'decoded' }), 225, 252, { size: 12.5, col: C.dim });
      D.text(String(r.value), 225, 292, { size: 32, bold: true, col: wrong ? C.bad : C.ink });
      D.text(t({ de: 'wahre Zahl', en: 'true number' }), 325, 252, { size: 12.5, col: C.dim });
      D.text(String(r.truth), 325, 292, { size: 32, bold: true });
      const err = `${r.error > 0 ? '+' : ''}${st.fix(r.error, 0)}`;
      D.text(`${t({ de: 'Fehler', en: 'Error' })}: ${err}`, 24, 346, { size: 17, bold: true, col: wrong ? C.bad : C.ink });
      const comment = wrong ? t({ de: 'Falsch: weit neben der wahren Zahl.', en: 'Wrong: far away from the true number.' })
        : r.error !== 0 ? t({ de: 'Nur der Nachbar. Das ist harmlos.', en: 'Only the neighbour. That is harmless.' })
          : t({ de: 'Richtig gelesen.', en: 'Read correctly.' });
      D.text(comment, 24, 368, { size: 13 });
      const word = (v) => bitsOf(v, BITS).join('');
      D.text(`${t({ de: 'Zahl', en: 'number' })} ${r.truth}:  ${t({ de: 'binär', en: 'binary' })} ${word(r.truth)} · Gray ${word(toGray(r.truth))}`, 24, 398, { size: 13, col: C.dim });

      // --- decoded number over the position
      const m = D.map({ x: 450, y: 268, w: 286, h: 108, x0: 0, x1: CELLS, y0: 0, y1: 16 });
      D.axes(m, { xt: [0, 4, 8, 12, 16], yt: [0, 4, 8, 12, 16], yl: t({ de: 'erkannte Zahl', en: 'decoded number' }), xl: t({ de: 'Position', en: 'position' }) });
      D.vline(m, pos, C.w);
      D.series(m, stairOf(code, shifted), C.U, 2.2);
      D.series(m, ideal, C.ink, 1.2, [3, 4]);
      D.dot(m, pos, r.value, wrong ? C.bad : C.U, 5);
      D.legend([[t({ de: 'gelesen', en: 'read' }), C.U], [t({ de: 'wahr', en: 'true' }), C.ink]], 590, 256);

      st.readout(`${t({ de: 'Bits', en: 'bits' })}: <b>${r.bits.join('')}</b> &nbsp;·&nbsp; ${t({ de: 'erkannte Zahl', en: 'decoded number' })}: <b>${r.value}</b> &nbsp;·&nbsp; <span class="w">${t({ de: 'wahre Position', en: 'true position' })}: <b>${st.fix(pos, 2)}</b> (${t({ de: 'Feld', en: 'cell' })} ${r.truth})</span> &nbsp;·&nbsp; ${t({ de: 'Fehler', en: 'error' })}: <b>${err}</b>`);
    });
  },
};

// one row per number 0…15 for the code table
const codeRows = Array.from({ length: 16 }, (_, b) => [String(b), bitsOf(b).join(''), bitsOf(toGray(b)).join('')]);

export default {
  id: 's04',
  blocks: [
    h({ de: 'Winkel messen durch Zählen', en: 'Measuring an angle by counting' }),
    p({
      de: 'Ein <b>Drehgeber</b> sitzt auf der Motorwelle und meldet ihren Winkel. Der <b>Inkrementalgeber</b> hat eine Scheibe mit $N$ Strichen, also abwechselnd durchsichtigen und dunklen Feldern. Auf einer Seite leuchtet eine Lampe. Auf der anderen sitzen Lichtsensoren.',
      en: 'A <b>rotary encoder</b> (Drehgeber) sits on the motor shaft and reports its angle. The <b>incremental encoder</b> has a disc with $N$ lines, so clear and dark fields in turn. A lamp shines on one side. Light sensors sit on the other.',
    }),
    p({
      de: 'Dreht sich die Scheibe, sieht jeder Sensor hell, dunkel, hell, dunkel. Daraus wird ein Rechtecksignal mit 1 und 0. Ein Zähler zählt die Wechsel. Ein <b>Inkrement</b> ist einfach ein Zählschritt.',
      en: 'When the disc turns, each sensor sees light, dark, light, dark. This becomes a square signal of 1 and 0. A counter counts the changes. An <b>increment</b> is simply one counting step.',
    }),
    p({
      de: 'Es gibt drei Signale. <b>A</b> und <b>B</b> sehen dieselben Striche, aber um eine Viertelperiode versetzt. Eine Periode ist ein heller plus ein dunkler Strich. <b>Z</b> kommt nur einmal pro Umdrehung. Das ist die Referenzmarke.',
      en: 'There are three signals. <b>A</b> and <b>B</b> see the same lines, but shifted by a quarter period. One period is one clear plus one dark line. <b>Z</b> comes only once per turn. It is the reference mark (Referenzmarke).',
    }),
    anim(incAnim),
    tryIt({
      de: [
        'Schau auf die Spuren. A wechselt immer kurz vor B. Der Zähler läuft hoch.',
        'Schieb die Drehzahl durch null auf −0,8. Jetzt kommt B vor A, und der Zähler läuft zurück.',
        'Schalte zwischen ×1, ×2 und ×4 um. Ein Schritt ist 30°, 15° oder 7,5° groß.',
        'Drück <b>Strom aus und wieder ein</b>. Der Zähler steht auf 0, die Scheibe aber nicht. Erst bei Z stimmt der Winkel wieder.',
      ],
      en: [
        'Look at the traces. A always changes shortly before B. The counter runs up.',
        'Move the speed through zero to −0.8. Now B comes before A, and the counter runs back.',
        'Switch between ×1, ×2 and ×4. One step is 30°, 15° or 7.5°.',
        'Press <b>Power off and on again</b>. The counter is at 0, but the disc is not. Only at Z is the angle right again.',
      ],
    }),

    h({ de: 'Warum zwei Spuren?', en: 'Why two tracks?' }),
    p({
      de: 'Eine Spur allein zählt nur. Ob die Welle vorwärts oder rückwärts dreht, sieht in einer Spur gleich aus. Erst der Versatz zwischen A und B verrät die Richtung.',
      en: 'One track alone only counts. In a single track, forward and backward look the same. Only the shift between A and B reveals the direction.',
    }),
    table({
      head: { de: ['Schritt', 'vorwärts: A B', 'rückwärts: A B'], en: ['Step', 'forward: A B', 'backward: A B'] },
      rows: [
        ['0', '1 0', '1 0'],
        ['1', '1 1', '0 0'],
        ['2', '0 1', '0 1'],
        ['3', '0 0', '1 1'],
        ['4', { de: '1 0 (von vorn)', en: '1 0 (starts over)' }, { de: '1 0 (von vorn)', en: '1 0 (starts over)' }],
      ],
    }),
    p({
      de: 'In jedem Schritt ändert sich genau ein Signal. Rückwärts ist es dieselbe Liste, von unten nach oben gelesen.',
      en: 'In every step exactly one signal changes. Backward is the same list, read from bottom to top.',
    }),
    p({
      de: 'Eine einfache Regel: Warte, bis A von 0 auf 1 springt. Schau dann auf B. Ist B = 0, dreht die Welle vorwärts. Ist B = 1, dreht sie rückwärts.',
      en: 'A simple rule: wait until A jumps from 0 to 1. Then look at B. If B = 0, the shaft turns forward. If B = 1, it turns backward.',
    }),

    h({ de: 'Einmal, zweimal, viermal zählen', en: 'Counting once, twice, four times' }),
    p({
      de: 'Ein Wechsel im Signal heißt <b>Flanke</b>. In einer Periode gibt es vier Flanken: A steigt, B steigt, A fällt, B fällt. Du entscheidest, welche der Zähler nimmt.',
      en: 'A change in the signal is called an <b>edge</b> (Flanke). One period has four edges: A rises, B rises, A falls, B falls. You decide which ones the counter uses.',
    }),
    table({
      head: {
        de: ['Auswertung', 'gezählt wird', 'Schritte pro Umdrehung', 'bei $N = 500$', 'Winkel pro Schritt'],
        en: ['Counting', 'counted edges', 'Steps per turn', 'for $N = 500$', 'Angle per step'],
      },
      rows: [
        ['×1', { de: 'eine Flanke von A', en: 'one edge of A' }, '$N$', '500', { de: '0,72°', en: '0.72°' }],
        ['×2', { de: 'beide Flanken von A', en: 'both edges of A' }, '$2·N$', '1000', { de: '0,36°', en: '0.36°' }],
        ['×4', { de: 'alle Flanken von A und B', en: 'all edges of A and B' }, '$4·N$', '2000', { de: '0,18°', en: '0.18°' }],
      ],
    }),
    p({
      de: 'Meist nimmt man ×4. Dieselbe Scheibe misst dann viermal so fein, ohne dass sie mehr kostet.',
      en: 'Usually ×4 is used. The same disc then measures four times as finely, at no extra cost.',
    }),
    steps({
      de: [
        'Eine Umdrehung sind 360°.',
        'Eine Umdrehung sind auch $4·N$ Schritte.',
        'Ein Schritt ist also $[[360°|4·N]]$ groß.',
        'Nach $z$ Schritten steht die Welle bei $z$ mal diesem Winkel.',
      ],
      en: [
        'One turn is 360°.',
        'One turn is also $4·N$ steps.',
        'So one step is $[[360°|4·N]]$.',
        'After $z$ steps the shaft stands at $z$ times this angle.',
      ],
    }),
    formula('$Δφ = [[360°|4·N]]$ &emsp;&emsp; $φ = z·Δφ$', {
      de: [['Δφ', 'kleinster messbarer Winkelschritt in Grad („Delta phi“).'], ['N', 'Strichzahl: Striche pro Umdrehung, ohne Einheit.'], ['4', 'vier gezählte Flanken pro Strich (×4).'], ['z', 'Zählerstand seit der Referenzmarke, ohne Einheit.'], ['φ', 'Winkel der Welle in Grad.']],
      en: [['Δφ', 'smallest measurable angle step in degrees (“delta phi”).'], ['N', 'number of lines per turn, no unit.'], ['4', 'four counted edges per line (×4).'], ['z', 'counter value since the reference mark, no unit.'], ['φ', 'angle of the shaft in degrees.']],
    }),
    p({
      de: 'Zahlen: $N = 500$ ergibt $Δφ = 360°/2000 = 0,18°$. Steht der Zähler auf 350, ist der Winkel $350·0,18° = 63°$.',
      en: 'Numbers: $N = 500$ gives $Δφ = 360°/2000 = 0.18°$. If the counter shows 350, the angle is $350·0.18° = 63°$.',
    }),

    h({ de: 'Aus Schritten wird Drehzahl', en: 'From steps to speed' }),
    p({
      de: 'Für die Drehzahl zählst du eine feste Zeit lang mit. Diese Zeit heißt $Δt$. Viele Schritte in kurzer Zeit heißt: Die Welle dreht schnell.',
      en: 'For the speed you count for a fixed time. This time is called $Δt$. Many steps in a short time mean: the shaft turns fast.',
    }),
    steps({
      de: [
        'In der Zeit $Δt$ kommen $z$ Schritte.',
        'Eine Umdrehung hat $4·N$ Schritte. Also waren es $[[z|4·N]]$ Umdrehungen.',
        'Umdrehungen durch Zeit ist die Drehzahl: $n = [[z|4·N·Δt]]$.',
      ],
      en: [
        'In the time $Δt$, $z$ steps arrive.',
        'One turn has $4·N$ steps. So it was $[[z|4·N]]$ turns.',
        'Turns divided by time is the speed: $n = [[z|4·N·Δt]]$.',
      ],
    }),
    formula('$n = [[z|4·N·Δt]]$ &emsp;&emsp; $ω = 2·π·n$', {
      de: [['n', 'Drehzahl in 1/s, also Umdrehungen pro Sekunde. Mal 60 ergibt min⁻¹ (pro Minute).'], ['z', 'gezählte Schritte in der Messzeit, ohne Einheit.'], ['Δt', 'Messzeit in s.'], ['ω', 'Winkelgeschwindigkeit in rad/s. Eine Umdrehung sind $2·π$ rad.']],
      en: [['n', 'speed in 1/s, so turns per second. Times 60 gives min⁻¹ (per minute).'], ['z', 'counted steps in the measuring time, no unit.'], ['Δt', 'measuring time in s.'], ['ω', 'angular velocity in rad/s. One turn is $2·π$ rad.']],
    }),
    example({
      title: { de: 'Drehzahl aus 1000 Schritten', en: 'Speed from 1000 steps' },
      given: {
        de: ['$N = 500$ Striche, Auswertung ×4', '$z = 1000$ Schritte', '$Δt = 10$ ms $= 0,01$ s'],
        en: ['$N = 500$ lines, counting ×4', '$z = 1000$ steps', '$Δt = 10$ ms $= 0.01$ s'],
      },
      steps: {
        de: [
          'Schritte pro Umdrehung: $4·500 = 2000$.',
          'Umdrehungen in der Messzeit: $1000/2000 = 0,5$.',
          'Durch die Zeit teilen: $n = 0,5/0,01 = 50$ 1/s.',
          'Pro Minute: $50·60 = 3000$ min⁻¹.',
          'In rad/s: $ω = 2·π·50 = 314$ rad/s.',
        ],
        en: [
          'Steps per turn: $4·500 = 2000$.',
          'Turns in the measuring time: $1000/2000 = 0.5$.',
          'Divide by the time: $n = 0.5/0.01 = 50$ 1/s.',
          'Per minute: $50·60 = 3000$ min⁻¹.',
          'In rad/s: $ω = 2·π·50 = 314$ rad/s.',
        ],
      },
      result: { de: '$n = 3000$ min⁻¹ oder $ω = 314$ rad/s.', en: '$n = 3000$ min⁻¹ or $ω = 314$ rad/s.' },
    }),
    p({
      de: 'Bei langsamer Drehung wird das grob. Ein einziger Schritt in 10 ms bedeutet hier schon $1/(2000·0,01) = 0,05$ 1/s, also 3 min⁻¹. Feiner geht es nicht, außer du misst länger.',
      en: 'For slow turning this becomes coarse. A single step in 10 ms already means $1/(2000·0.01) = 0.05$ 1/s here, so 3 min⁻¹. It cannot get finer unless you measure longer.',
    }),

    h({ de: 'Nach dem Einschalten ist er blind', en: 'Blind after power-up' }),
    p({
      de: 'Der Inkrementalgeber kennt nur <b>Änderungen</b>. Ist der Strom weg, ist der Zählerstand weg. Vielleicht hat auch jemand die Welle gedreht, und niemand hat gezählt.',
      en: 'The incremental encoder only knows <b>changes</b>. When the power is gone, the count is gone. Perhaps somebody also turned the shaft, and nobody counted.',
    }),
    p({
      de: 'Darum macht die Maschine zuerst eine <b>Referenzfahrt</b>. Sie dreht langsam, bis das Signal Z kommt. Dort wird der Zähler auf null gesetzt. Ab jetzt stimmt der Winkel.',
      en: 'So the machine first makes a <b>homing move</b> (Referenzfahrt). It turns slowly until the signal Z arrives. There the counter is set to zero. From now on the angle is right.',
    }),

    h({ de: 'Der Absolutgeber weiß es sofort', en: 'The absolute encoder knows at once' }),
    p({
      de: 'Der <b>Absolutgeber</b> hat mehrere Spuren nebeneinander, jede mit eigenem Sensor. Jede Spur liefert ein <b>Bit</b>, also 0 oder 1. Alle Bits zusammen sind der Code dieser Stelle. Er ist auch direkt nach dem Einschalten da.',
      en: 'The <b>absolute encoder</b> (Absolutgeber) has several tracks side by side, each with its own sensor. Each track delivers one <b>bit</b>, so 0 or 1. All bits together are the code of this place. It is available right after power-up.',
    }),
    formula('$M = 2^n$', {
      de: [['M', 'Anzahl der Stellen, die sich unterscheiden lassen, ohne Einheit.'], ['n', 'Anzahl der Spuren (Bits). Vorsicht: Hier ist $n$ keine Drehzahl.']],
      en: [['M', 'number of places that can be told apart, no unit.'], ['n', 'number of tracks (bits). Careful: here $n$ is not a speed.']],
    }),
    p({
      de: 'Zahlen: 4 Spuren geben $2·2·2·2 = 16$ Stellen, also $360°/16 = 22,5°$ pro Stelle. 12 Spuren geben 4096 Stellen, also 0,088° pro Stelle. Jede weitere Spur verdoppelt die Zahl.',
      en: 'Numbers: 4 tracks give $2·2·2·2 = 16$ places, so $360°/16 = 22.5°$ per place. 12 tracks give 4096 places, so 0.088° per place. Each extra track doubles the number.',
    }),
    anim(absAnim),
    tryIt({
      de: [
        'Lass den Code auf <b>Binär</b> und die Position auf 7,90. Gelesen wird 0111, das ist 7. Alles stimmt.',
        'Schalte <b>Sensoren versetzt</b> ein. Jetzt liest der Geber 1111, also 15 statt 7!',
        'Schalte auf <b>Gray</b> um. Gelesen wird 8. Das ist nur der Nachbar, also harmlos.',
        'Drück bei beiden Codes <b>Langsam von 6 bis 9 fahren</b>. Achte auf die Zacken in der Kurve rechts.',
      ],
      en: [
        'Leave the code on <b>Binary</b> and the position at 7.90. The bits read 0111, that is 7. All is well.',
        'Switch on <b>Sensors misaligned</b>. Now the encoder reads 1111, so 15 instead of 7!',
        'Switch to <b>Gray</b>. It reads 8. That is only the neighbour, so harmless.',
        'Press <b>Move slowly from 6 to 9</b> with both codes. Watch the spikes in the curve on the right.',
      ],
    }),

    h({ de: 'Das Problem zwischen 7 und 8', en: 'The problem between 7 and 8' }),
    p({
      de: 'Im <b>Binärcode</b> zählen die Stellen von links 8, 4, 2 und 1. So ist 0111 gleich $4 + 2 + 1 = 7$, und 1000 ist 8. Zwischen 7 und 8 müssen also <b>alle vier</b> Bits umspringen.',
      en: 'In <b>binary code</b> the places count 8, 4, 2 and 1 from the left. So 0111 is $4 + 2 + 1 = 7$, and 1000 is 8. Between 7 and 8, <b>all four</b> bits must flip.',
    }),
    p({
      de: 'Kein Mensch baut vier Sensoren perfekt auf eine Linie. Einer schaltet immer etwas früher. Für einen Moment mischen sich alte und neue Bits. Aus 0111 wird 1111, und die Steuerung glaubt an 15.',
      en: 'Nobody can mount four sensors perfectly in one line. One always switches a little earlier. For a moment, old and new bits mix. 0111 becomes 1111, and the controller believes in 15.',
    }),

    h({ de: 'Die Lösung: Gray-Code', en: 'The solution: Gray code' }),
    p({
      de: 'Der <b>Gray-Code</b> ordnet die Muster so, dass sich von Stelle zu Stelle <b>nur ein Bit</b> ändert. Schaltet dieses Bit zu früh oder zu spät, liest du höchstens den Nachbarn.',
      en: 'The <b>Gray code</b> orders the patterns so that <b>only one bit</b> changes from place to place. If this bit switches too early or too late, you read the neighbour at worst.',
    }),
    formula('$g = b$ XOR $(b >> 1)$', {
      de: [['b', 'die Zahl als Binärcode.'], ['b >> 1', 'alle Bits um einen Platz nach rechts schieben. Links kommt eine 0 dazu, rechts fällt ein Bit weg.'], ['XOR', 'Stelle für Stelle vergleichen: ungleich gibt 1, gleich gibt 0.'], ['g', 'die Zahl als Gray-Code.']],
      en: [['b', 'the number in binary code.'], ['b >> 1', 'shift all bits one place to the right. A 0 joins on the left, one bit drops out on the right.'], ['XOR', 'compare place by place: different gives 1, equal gives 0.'], ['g', 'the number in Gray code.']],
    }),
    example({
      title: { de: '7 und 8 von Hand umrechnen', en: 'Converting 7 and 8 by hand' },
      given: { de: ['7 = 0111 (binär)', '8 = 1000 (binär)'], en: ['7 = 0111 (binary)', '8 = 1000 (binary)'] },
      steps: {
        de: [
          '7 nach rechts schieben: Aus 0111 wird 0011.',
          'Vergleichen, 0111 mit 0011: gleich, ungleich, gleich, gleich. Das gibt 0100.',
          '8 nach rechts schieben: Aus 1000 wird 0100.',
          'Vergleichen, 1000 mit 0100: ungleich, ungleich, gleich, gleich. Das gibt 1100.',
          'Beide nebeneinander: 0100 und 1100. Nur das erste Bit ist anders.',
        ],
        en: [
          'Shift 7 to the right: 0111 becomes 0011.',
          'Compare 0111 with 0011: equal, different, equal, equal. This gives 0100.',
          'Shift 8 to the right: 1000 becomes 0100.',
          'Compare 1000 with 0100: different, different, equal, equal. This gives 1100.',
          'Side by side: 0100 and 1100. Only the first bit differs.',
        ],
      },
      result: { de: '7 wird zu 0100, 8 wird zu 1100. Ein Bit Unterschied statt vier.', en: '7 becomes 0100, 8 becomes 1100. One bit of difference instead of four.' },
    }),
    p({
      de: 'Der Rückweg geht von links nach rechts. Das erste Bit bleibt. Jedes weitere Binärbit ist das vorige <b>Ergebnis</b> XOR das nächste Gray-Bit. Aus 1100 wird so 1, 0, 0, 0, also wieder 8.',
      en: 'The way back goes from left to right. The first bit stays. Each further binary bit is the previous <b>result</b> XOR the next Gray bit. So 1100 becomes 1, 0, 0, 0, which is 8 again.',
    }),
    table({
      head: { de: ['Zahl', 'Binär', 'Gray'], en: ['Number', 'Binary', 'Gray'] },
      rows: codeRows,
    }),
    p({
      de: 'Lies die Gray-Spalte von oben nach unten: Immer kippt nur ein Bit. Auch von 15 zurück zu 0 ist es nur eins, 1000 zu 0000. Das passt perfekt zu einer runden Scheibe.',
      en: 'Read the Gray column from top to bottom: only one bit flips each time. Even from 15 back to 0 it is only one, 1000 to 0000. That suits a round disc perfectly.',
    }),

    h({ de: 'Welchen Geber nehmen?', en: 'Which encoder to choose?' }),
    table({
      head: { de: ['', 'Inkrementalgeber', 'Absolutgeber'], en: ['', 'Incremental encoder', 'Absolute encoder'] },
      rows: [
        [{ de: 'nach dem Einschalten', en: 'after power-up' }, { de: 'braucht eine Referenzfahrt', en: 'needs a homing move' }, { de: 'kennt den Winkel sofort', en: 'knows the angle at once' }],
        [{ de: 'Aufbau', en: 'construction' }, { de: 'einfach, drei Signale', en: 'simple, three signals' }, { de: 'aufwendig, viele Spuren', en: 'complex, many tracks' }],
        [{ de: 'verpasste Flanke', en: 'missed edge' }, { de: 'Fehler bleibt bis zur nächsten Referenz', en: 'error stays until the next reference' }, { de: 'kein bleibender Fehler', en: 'no lasting error' }],
        [{ de: 'typischer Einsatz', en: 'typical use' }, { de: 'Drehzahl von Motoren', en: 'speed of motors' }, { de: 'Gelenke von Robotern', en: 'robot joints' }],
      ],
    }),
    note({
      de: [
        'Inkrementalgeber: ×4 gibt $4·N$ Schritte pro Umdrehung. Ein Schritt ist $360°/(4·N)$.',
        'Kommt A vor B, dreht die Welle vorwärts. Kommt B vor A, dreht sie rückwärts.',
        'Absolutgeber: $n$ Spuren geben $2^n$ Stellen. Gray-Code ändert pro Schritt nur ein Bit.',
      ],
      en: [
        'Incremental encoder: ×4 gives $4·N$ steps per turn. One step is $360°/(4·N)$.',
        'If A comes before B, the shaft turns forward. If B comes before A, it turns backward.',
        'Absolute encoder: $n$ tracks give $2^n$ places. Gray code changes only one bit per step.',
      ],
    }),
    quiz([
      {
        q: { de: 'Ein Geber hat $N = 1000$ Striche und wird ×4 ausgewertet. Wie groß ist ein Schritt in Grad?', en: 'An encoder has $N = 1000$ lines and is counted ×4. How large is one step in degrees?' },
        answer: 0.09, unit: '°', decimals: 2,
        why: { de: '$360°/(4·1000) = 0,09°$.', en: '$360°/(4·1000) = 0.09°$.' },
      },
      {
        q: { de: '$N = 250$ Striche, Auswertung ×4. In 20 ms kommen 200 Schritte. Wie groß ist die Drehzahl in min⁻¹?', en: '$N = 250$ lines, counting ×4. 200 steps arrive in 20 ms. What is the speed in min⁻¹?' },
        answer: 600, unit: 'min⁻¹', decimals: 0,
        why: { de: '$200/1000 = 0,2$ Umdrehungen. Durch 0,02 s sind das 10 1/s. Mal 60 ergibt 600.', en: '$200/1000 = 0.2$ turns. Divided by 0.02 s that is 10 1/s. Times 60 gives 600.' },
      },
      {
        q: { de: 'A springt von 0 auf 1. In diesem Moment ist B = 1. Was weißt du?', en: 'A jumps from 0 to 1. At this moment B = 1. What do you know?' },
        options: {
          de: ['Die Welle dreht vorwärts', 'Die Welle dreht rückwärts', 'Die Referenzmarke ist erreicht'],
          en: ['The shaft turns forward', 'The shaft turns backward', 'The reference mark has been reached'],
        },
        correct: 1,
        why: { de: 'B war schon vor A auf 1. Also kommt B zuerst, und das heißt rückwärts.', en: 'B was at 1 before A. So B comes first, and that means backward.' },
      },
      {
        q: { de: 'Wie lautet die Zahl 5 (binär 0101) im Gray-Code?', en: 'What is the number 5 (binary 0101) in Gray code?' },
        options: { de: ['0111', '0110', '1010'], en: ['0111', '0110', '1010'] },
        correct: 0,
        why: { de: 'Verschoben ist es 0010. Und 0101 XOR 0010 ergibt 0111.', en: 'Shifted it is 0010. And 0101 XOR 0010 gives 0111.' },
      },
    ]),
  ],
};
