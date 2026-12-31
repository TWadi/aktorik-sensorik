// S02 — Strain gauge and Wheatstone bridge.

import { h, p, anim, formula, tryIt, note, steps, example, quiz, table } from '../core/dsl.js';
import { STRAIN_GAUGE, gaugeDeltaR, bridgeOut, bridgeApprox, bridgeResistors } from '../physics/bridge.js';

const bridgeAnim = {
  id: 's02-bridge',
  title: { de: 'Biegebalken mit DMS und Brückenschaltung', en: 'Bending beam with strain gauges and bridge circuit' },
  hint: {
    de: 'Die Biegung ist stark übertrieben gezeichnet. Rot heißt gedehnt, violett heißt gestaucht.',
    en: 'The bending is drawn strongly exaggerated. Red means stretched, violet means compressed.',
  },
  height: 420,
  build(st) {
    const { D, C, t } = st;
    const { R, k } = STRAIN_GAUGE;
    let flow = 0;
    const kind = st.select({
      label: { de: 'Aktive DMS', en: 'Active gauges' }, value: 'quarter',
      options: [
        { v: 'quarter', label: { de: '1 · Viertelbrücke', en: '1 · quarter bridge' } },
        { v: 'half', label: { de: '2 · Halbbrücke', en: '2 · half bridge' } },
        { v: 'full', label: { de: '4 · Vollbrücke', en: '4 · full bridge' } },
      ],
    });
    const epsS = st.slider({ label: { de: 'Dehnung $ε$', en: 'Strain $ε$' }, min: 0, max: 2000, step: 50, value: 1000, unit: 'µm/m' });
    const ueS = st.slider({ label: { de: 'Speisung $U_e$', en: 'Supply $U_e$' }, min: 1, max: 10, step: 0.5, value: 5, unit: 'V' });

    // bridge corner points
    const T = [560, 62], B = [560, 318], A = [452, 190], Bn = [668, 190];
    const supply = [T, [560, 38], [392, 38], [392, 342], [560, 342], B];
    const gaugeCol = (sign) => (sign > 0 ? C.bad : sign < 0 ? C.M : null);
    const mark = (sign) => (sign > 0 ? ' +' : sign < 0 ? ' −' : '');

    st.loop((dt) => {
      const eps = epsS.value * 1e-6, Ue = ueS.value;
      const dR = gaugeDeltaR(R, k, eps);
      const [R1, R2, R3, R4] = bridgeResistors(kind.value, R, dR);
      const signs = [R1 - R, R2 - R, R3 - R, R4 - R].map(Math.sign);
      const ua = bridgeOut(R1, R2, R3, R4, Ue);
      const approx = bridgeApprox(R1 - R, R2 - R, R3 - R, R4 - R, R, Ue);
      flow += Ue * 9 * dt;

      D.clear();
      // --- bending beam (cantilever), deflection exaggerated
      const x0 = 52, len = 250, yMid = 120, thick = 18;
      const tip = (eps / 2e-3) * 46;
      const defl = (x) => { const s = (x - x0) / len; return tip * (1.5 * s * s - 0.5 * s * s * s); };
      const slope = (x) => { const s = (x - x0) / len; return (tip * (3 * s - 1.5 * s * s)) / len; };
      const edge = (off) => Array.from({ length: 26 }, (_, n) => {
        const x = x0 + (len * n) / 25;
        return [x - Math.sin(Math.atan(slope(x))) * off, yMid + defl(x) + off];
      });
      D.hatch(26, 60, 26, 120);
      D.line(52, 60, 52, 180, C.ink, 2.5);
      D.poly([...edge(-thick / 2), ...edge(thick / 2).reverse()], C.ink, 2, { close: true, fill: C.fe });
      const gauge = (xa, xb, top, sign, name) => {
        const off = top ? -thick / 2 - 4 : thick / 2 + 4;
        const pts = [xa, xb].map((x) => [x, yMid + defl(x) + off]);
        D.line(pts[0][0], pts[0][1], pts[1][0], pts[1][1], gaugeCol(sign) || C.dim, 7);
        D.text(`${name}${mark(sign)}`, (xa + xb) / 2, pts[0][1] + (top ? -12 : 21), { size: 12.5, align: 'center', bold: true, col: gaugeCol(sign) || C.dim });
      };
      gauge(70, 118, true, signs[0], 'R_1');
      if (kind.value !== 'quarter') gauge(70, 118, false, signs[1], 'R_2');
      if (kind.value === 'full') { gauge(136, 184, true, signs[2], 'R_3'); gauge(136, 184, false, signs[3], 'R_4'); }
      const tx = x0 + len - 6, ty = yMid + defl(tx);
      D.arrow(tx, ty - 62, tx, ty - thick / 2 - 3, C.ink, 2.5);
      D.text('F', tx + 9, ty - 44, { size: 15, bold: true });
      D.text(t({ de: 'oben: gedehnt', en: 'top: stretched' }), 200, 70, { size: 12, col: C.bad });
      D.text(t({ de: 'unten: gestaucht', en: 'bottom: compressed' }), 62, 214, { size: 12, col: C.M });

      // --- output meter
      D.gauge(120, 330, 56, ua / 0.025, { signed: true, col: C.U, label: 'U_a' });
      D.text(st.si(ua, 'V'), 205, 326, { size: 20, bold: true, col: C.U });
      D.text(t({ de: 'Zeiger: ±25 mV', en: 'needle: ±25 mV' }), 205, 348, { size: 12, col: C.dim });

      // --- bridge circuit
      D.wire(supply);
      D.source(392, 190, 16, { label: 'U_e', labelCol: C.U });
      D.flow([[392, 174], [392, 38], [560, 38], T, A, B, [560, 342], [392, 342], [392, 206]], flow, { gap: 30 });
      D.flow([T, Bn, B], flow, { gap: 30 });
      const arm = (P1, P2, name, sign, side) => D.resistor(P1[0], P1[1], P2[0], P2[1], {
        label: `${name}${mark(sign)}`, side, labelOff: 30,
        fill: gaugeCol(sign) || C.panel, labelCol: gaugeCol(sign) || C.ink,
      });
      arm(T, A, 'R_1', signs[0], -1);
      arm(A, B, 'R_2', signs[1], -1);
      arm(T, Bn, 'R_4', signs[3], 1);
      arm(Bn, B, 'R_3', signs[2], 1);
      D.line(A[0], A[1], Bn[0], Bn[1], C.ink, 2);
      D.meter(560, 190, 17, 'V', { col: C.U });
      D.node(...T); D.node(...B); D.node(...A); D.node(...Bn);
      D.uArrow(Bn[0] - 26, 216, A[0] + 26, 216, 'U_a', C.U, { off: 14 });

      const err = ua !== 0 ? ((approx - ua) / ua) * 100 : 0;
      st.readout(`$ΔR = R·k·ε$ = <b>${st.num(dR, 3)} Ω</b> ${t({ de: 'von', en: 'of' })} ${R} Ω &nbsp;·&nbsp; <span class="U">$U_a$ = <b>${st.si(ua, 'V', 4)}</b></span> &nbsp;·&nbsp; ${t({ de: 'Näherung', en: 'approximation' })}: ${st.si(approx, 'V', 4)} (${t({ de: 'Abweichung', en: 'deviation' })} ${st.fix(err, 2)} %)`);
    });
  },
};

export default {
  id: 's02',
  blocks: [
    h({ de: 'Der Dehnungsmessstreifen', en: 'The strain gauge' }),
    p({
      de: 'Ein <b>Dehnungsmessstreifen</b> (DMS) ist ein dünner Leiter auf einer Folie. Du klebst ihn fest auf ein Bauteil. Wird das Bauteil gedehnt, wird der Leiter länger und dünner. Sein Widerstand steigt.',
      en: 'A <b>strain gauge</b> (Dehnungsmessstreifen, DMS) is a thin conductor on a foil. You glue it firmly onto a part. When the part is stretched, the conductor gets longer and thinner. Its resistance rises.',
    }),
    p({
      de: 'Die <b>Dehnung</b> $ε$ („Epsilon“) sagt, um welchen Teil seiner Länge etwas wächst: $ε = Δl/l$. Ein 1 m langer Stab wird 1 mm länger. Dann ist $ε = 0,001$, also 0,1 % oder 1000 µm/m.',
      en: 'The <b>strain</b> (Dehnung) $ε$ (“epsilon”) says by what part of its length something grows: $ε = Δl/l$. A bar of 1 m gets 1 mm longer. Then $ε = 0.001$, so 0.1 % or 1000 µm/m.',
    }),
    formula('$[[ΔR|R]] = k·ε$', {
      de: [['R', 'Widerstand des DMS ohne Dehnung, in Ω (Ohm).'], ['ΔR', 'So viel ändert sich der Widerstand, in Ω. Das $Δ$ („Delta“) heißt „Änderung“.'], ['ε', 'Dehnung $Δl/l$, ohne Einheit. $l$ ist die Länge, $Δl$ ihre Änderung.'], ['k', 'k-Faktor des DMS, ohne Einheit. Bei Metall etwa 2.']],
      en: [['R', 'resistance of the gauge without strain, in Ω (ohm).'], ['ΔR', 'how much the resistance changes, in Ω. The $Δ$ (“delta”) means “change”.'], ['ε', 'strain $Δl/l$, no unit. $l$ is the length, $Δl$ its change.'], ['k', 'gauge factor (k-Faktor), no unit. About 2 for metal.']],
    }),
    p({
      de: 'Zahlen: $R = 350 Ω$, $k = 2$ und $ε = 0,001$ ergeben $ΔR = 350·2·0,001 = 0,7 Ω$. Das sind nur 0,2 %. Vier Widerstände in einer <b>Brücke</b> machen daraus eine gut messbare Spannung $U_a$. $U_e$ ist die Speisespannung.',
      en: 'Numbers: $R = 350 Ω$, $k = 2$ and $ε = 0.001$ give $ΔR = 350·2·0.001 = 0.7 Ω$. That is only 0.2 %. Four resistors in a <b>bridge</b> turn this into a voltage $U_a$ that is easy to measure. $U_e$ is the supply voltage.',
    }),
    anim(bridgeAnim),
    tryIt({
      de: [
        'Schieb die Dehnung auf 0. Die Brücke ist abgeglichen, $U_a = 0$.',
        'Stell 1000 µm/m ein und schalte von Viertel- auf Halb- auf Vollbrücke. $U_a$ verdoppelt sich jedes Mal.',
        'Achte bei der Viertelbrücke auf die Abweichung. Bei Halb- und Vollbrücke ist sie null.',
        'Verdopple $U_e$ von 5 V auf 10 V. Auch $U_a$ verdoppelt sich.',
      ],
      en: [
        'Move the strain to 0. The bridge is balanced, $U_a = 0$.',
        'Set 1000 µm/m and switch from quarter to half to full bridge. $U_a$ doubles each time.',
        'Watch the deviation of the quarter bridge. For half and full bridge it is zero.',
        'Double $U_e$ from 5 V to 10 V. $U_a$ doubles too.',
      ],
    }),

    h({ de: 'Woher kommt $ΔR$?', en: 'Where does $ΔR$ come from?' }),
    p({
      de: 'Strom hat es in einem langen, dünnen Leiter schwer. In einem kurzen, dicken fließt er leicht. Genau das sagt diese Formel:',
      en: 'Current has a hard time in a long, thin conductor. In a short, thick one it flows easily. This formula says exactly that:',
    }),
    formula('$R = [[ρ·l|A]]$', {
      de: [['ρ', 'spezifischer Widerstand („Rho“) in Ω·mm²/m. Er gehört zum Material.'], ['l', 'Länge des Leiters in m. Länger heißt mehr Widerstand.'], ['A', 'Querschnittsfläche in mm². Dünner heißt mehr Widerstand.']],
      en: [['ρ', 'resistivity (“rho”) in Ω·mm²/m. It belongs to the material.'], ['l', 'length of the conductor in m. Longer means more resistance.'], ['A', 'cross-section area in mm². Thinner means more resistance.']],
    }),
    p({
      de: 'Zahlen: $ρ = 0,5$ Ω·mm²/m, $l = 0,07$ m und $A = 0,0001$ mm² ergeben $R = 0,5·0,07/0,0001 = 350 Ω$.',
      en: 'Numbers: $ρ = 0.5$ Ω·mm²/m, $l = 0.07$ m and $A = 0.0001$ mm² give $R = 0.5·0.07/0.0001 = 350 Ω$.',
    }),
    p({
      de: 'Jetzt dehnen wir den Leiter um 0,1 %. Vereinfacht gilt: Sein Volumen bleibt gleich.',
      en: 'Now we stretch the conductor by 0.1 %. As a simplification, its volume stays the same.',
    }),
    steps({
      de: [
        'Die Länge $l$ wächst um 0,1 %. Allein dadurch steigt $R$ um 0,1 %.',
        'Gleiches Volumen, aber länger: Der Leiter muss dünner werden. $A$ sinkt um 0,1 %.',
        'Allein dadurch steigt $R$ noch einmal um 0,1 %.',
        'Zusammen: 0,1 % + 0,1 % = 0,2 %. Das ist das Doppelte der Dehnung.',
      ],
      en: [
        'The length $l$ grows by 0.1 %. This alone raises $R$ by 0.1 %.',
        'Same volume but longer: the conductor must become thinner. $A$ drops by 0.1 %.',
        'This alone raises $R$ by another 0.1 %.',
        'Together: 0.1 % + 0.1 % = 0.2 %. That is twice the strain.',
      ],
    }),
    p({
      de: 'Der <b>k-Faktor</b> ist genau dieses „Doppelte“. Er sagt, wie viel Prozent $R$ steigt, wenn die Länge um ein Prozent wächst. Der Hersteller misst ihn und druckt ihn auf die Packung.',
      en: 'The <b>gauge factor</b> $k$ is exactly this “twice”. It says by how many percent $R$ rises when the length grows by one percent. The manufacturer measures it and prints it on the pack.',
    }),
    p({
      de: 'Wird der DMS <b>gestaucht</b>, läuft alles rückwärts. Er wird kürzer und dicker, $ε$ und $ΔR$ sind negativ. Bei $ε = −0,001$ bleiben $350 − 0,7 = 349,3 Ω$.',
      en: 'If the gauge is <b>compressed</b> (gestaucht), everything runs backwards. It gets shorter and thicker, $ε$ and $ΔR$ are negative. For $ε = −0.001$, $350 − 0.7 = 349.3 Ω$ are left.',
    }),

    h({ de: 'Ein Einsatz: der Drucksensor', en: 'One use: the pressure sensor' }),
    p({
      de: 'In vielen Drucksensoren sitzt eine <b>Membran</b>. Das ist eine dünne Platte, die am Rand fest eingespannt ist. Drückt von unten ein Gas oder Öl, wölbt sie sich nach oben.',
      en: 'Many pressure sensors contain a <b>membrane</b> (Membran). That is a thin plate clamped at its rim. When a gas or oil presses from below, it bulges upwards.',
    }),
    p({
      de: 'Oben auf der Membran kleben vier DMS. In der <b>Mitte</b> wird die Oberfläche gedehnt. Nahe am <b>Rand</b> wird sie gestaucht. Also wachsen zwei Widerstände, und zwei schrumpfen.',
      en: 'Four gauges are glued on top of the membrane. In the <b>middle</b> the surface is stretched. Close to the <b>rim</b> it is compressed. So two resistances grow and two shrink.',
    }),
    p({
      de: 'Bei kleiner Wölbung ist die Dehnung proportional zum Druck. Gehört zu 10 bar die Dehnung 0,001, dann gehört zu 5 bar die Dehnung 0,0005. Kraftsensoren und Waagen arbeiten genauso, nur mit einem Biegebalken.',
      en: 'For small bulging, the strain is proportional to the pressure. If 10 bar gives a strain of 0.001, then 5 bar gives 0.0005. Force sensors and scales work the same way, only with a bending beam.',
    }),

    h({ de: 'Erst ein Teiler', en: 'First one divider' }),
    p({
      de: 'Eine Brücke besteht aus zwei <b>Spannungsteilern</b>. Fangen wir mit einem an: $R_1$ oben und $R_2$ unten, in Reihe an der Speisespannung $U_e$. Wie viel Spannung liegt an $R_1$?',
      en: 'A bridge consists of two <b>voltage dividers</b> (Spannungsteiler). Let us start with one: $R_1$ on top and $R_2$ below, in series at the supply voltage $U_e$. How much voltage is across $R_1$?',
    }),
    steps({
      de: [
        'In Reihe addieren sich die Widerstände: $R_1 + R_2$.',
        'Durch beide fließt derselbe Strom: $I = [[U_e|R_1 + R_2]]$.',
        'Ohmsches Gesetz an $R_1$: $U_1 = R_1·I$.',
        '$I$ einsetzen: $U_1 = U_e·[[R_1|R_1 + R_2]]$.',
      ],
      en: [
        'In series the resistances add up: $R_1 + R_2$.',
        'The same current flows through both: $I = [[U_e|R_1 + R_2]]$.',
        'Ohm’s law at $R_1$: $U_1 = R_1·I$.',
        'Insert $I$: $U_1 = U_e·[[R_1|R_1 + R_2]]$.',
      ],
    }),
    formula('$U_1 = U_e·[[R_1|R_1 + R_2]]$', {
      de: [['U_1', 'Spannung an $R_1$ in V.'], ['U_e', 'Speisespannung (Eingang) in V.'], ['R_1/(R_1 + R_2)', 'der Anteil von $R_1$ am ganzen Widerstand, ohne Einheit.']],
      en: [['U_1', 'voltage across $R_1$ in V.'], ['U_e', 'supply voltage (input) in V.'], ['R_1/(R_1 + R_2)', 'the share of $R_1$ in the whole resistance, no unit.']],
    }),
    p({
      de: 'Zahlen mit $U_e = 5$ V: Sind beide 350 Ω, ist $U_1 = 2,5$ V. Wächst $R_1$ auf 350,7 Ω, wird $U_1 = 5·350,7/700,7 = 2,5025$ V.',
      en: 'Numbers with $U_e = 5$ V: if both are 350 Ω, $U_1 = 2.5$ V. If $R_1$ grows to 350.7 Ω, we get $U_1 = 5·350.7/700.7 = 2.5025$ V.',
    }),
    p({
      de: 'Das ist unpraktisch: Auf großen 2,5 V sitzt eine Änderung von nur 2,5 mV. Es wäre schön, die festen 2,5 V <b>abzuziehen</b>. Genau das macht der zweite Teiler.',
      en: 'That is awkward: a change of only 2.5 mV sits on top of a large 2.5 V. It would be nice to <b>subtract</b> the fixed 2.5 V. The second divider does exactly that.',
    }),

    h({ de: 'Zwei Teiler ergeben die Brücke', en: 'Two dividers make the bridge' }),
    p({
      de: 'Links liegen $R_1$ oben und $R_2$ unten. Rechts liegen $R_4$ oben und $R_3$ unten. Gemessen wird die Spannung $U_a$ zwischen den beiden Mittelpunkten. Das ist die <b>Wheatstone-Brücke</b>.',
      en: 'On the left are $R_1$ on top and $R_2$ below. On the right are $R_4$ on top and $R_3$ below. You measure the voltage $U_a$ between the two mid points. This is the <b>Wheatstone bridge</b>.',
    }),
    steps({
      de: [
        'Linker Teiler: $U_1 = U_e·[[R_1|R_1 + R_2]]$.',
        'Rechter Teiler, genauso: $U_4 = U_e·[[R_4|R_3 + R_4]]$. Das ist die Spannung an $R_4$.',
        '$U_1$ und $U_4$ beginnen an derselben oberen Ecke. Zwischen den Mittelpunkten bleibt der Unterschied: $U_a = U_1 − U_4$.',
        'Einsetzen: $U_a = U_e·[[R_1|R_1 + R_2]] − U_e·[[R_4|R_3 + R_4]]$.',
        'Beide Seiten durch $U_e$ teilen. Fertig.',
      ],
      en: [
        'Left divider: $U_1 = U_e·[[R_1|R_1 + R_2]]$.',
        'Right divider, the same way: $U_4 = U_e·[[R_4|R_3 + R_4]]$. That is the voltage across $R_4$.',
        '$U_1$ and $U_4$ start at the same top corner. Between the mid points the difference remains: $U_a = U_1 − U_4$.',
        'Insert: $U_a = U_e·[[R_1|R_1 + R_2]] − U_e·[[R_4|R_3 + R_4]]$.',
        'Divide both sides by $U_e$. Done.',
      ],
    }),
    formula('$[[U_a|U_e]] = [[R_1|R_1 + R_2]] − [[R_4|R_3 + R_4]]$', {
      de: [['U_a', 'Brückenspannung (Ausgang) in V.'], ['R_1, R_2', 'linker Teiler (oben, unten) in Ω.'], ['R_4, R_3', 'rechter Teiler (oben, unten) in Ω.']],
      en: [['U_a', 'bridge voltage (output) in V.'], ['R_1, R_2', 'left divider (top, bottom) in Ω.'], ['R_4, R_3', 'right divider (top, bottom) in Ω.']],
    }),
    p({
      de: 'Zahlen: Nur $R_1$ hat 350,7 Ω, die anderen haben 350 Ω. Links liegen 2,5025 V an, rechts 2,5 V. Der Unterschied ist $U_a ≈ 0,0025$ V = 2,5 mV. Die großen 2,5 V sind weg.',
      en: 'Numbers: only $R_1$ has 350.7 Ω, the others have 350 Ω. The left side gives 2.5025 V, the right side 2.5 V. The difference is $U_a ≈ 0.0025$ V = 2.5 mV. The large 2.5 V are gone.',
    }),

    h({ de: 'Wann ist die Brücke abgeglichen?', en: 'When is the bridge balanced?' }),
    p({
      de: '<b>Abgeglichen</b> heißt: $U_a = 0$. Dann teilen beide Seiten gleich.',
      en: '<b>Balanced</b> (abgeglichen) means $U_a = 0$. Then both sides divide in the same way.',
    }),
    steps({
      de: [
        'Beide Brüche müssen gleich sein: $[[R_1|R_1 + R_2]] = [[R_4|R_3 + R_4]]$.',
        'Mit beiden Nennern malnehmen: $R_1·(R_3 + R_4) = R_4·(R_1 + R_2)$.',
        'Klammern auflösen: $R_1·R_3 + R_1·R_4 = R_1·R_4 + R_2·R_4$.',
        '$R_1·R_4$ steht auf beiden Seiten. Abziehen: $R_1·R_3 = R_2·R_4$.',
      ],
      en: [
        'Both fractions must be equal: $[[R_1|R_1 + R_2]] = [[R_4|R_3 + R_4]]$.',
        'Multiply by both denominators: $R_1·(R_3 + R_4) = R_4·(R_1 + R_2)$.',
        'Multiply out the brackets: $R_1·R_3 + R_1·R_4 = R_1·R_4 + R_2·R_4$.',
        '$R_1·R_4$ is on both sides. Subtract it: $R_1·R_3 = R_2·R_4$.',
      ],
    }),
    formula('$R_1·R_3 = R_2·R_4$', {
      de: [['R_1, R_3', 'liegen sich in der Brücke schräg gegenüber.'], ['R_2, R_4', 'liegen sich ebenfalls schräg gegenüber.']],
      en: [['R_1, R_3', 'are diagonally opposite in the bridge.'], ['R_2, R_4', 'are also diagonally opposite.']],
    }),
    p({
      de: 'Zahlen: $R_1 = 100 Ω$, $R_2 = 200 Ω$, $R_3 = 300 Ω$, $R_4 = 150 Ω$. Dann ist $100·300 = 30000$ und $200·150 = 30000$. Abgeglichen, obwohl alle vier verschieden sind.',
      en: 'Numbers: $R_1 = 100 Ω$, $R_2 = 200 Ω$, $R_3 = 300 Ω$, $R_4 = 150 Ω$. Then $100·300 = 30000$ and $200·150 = 30000$. Balanced, although all four are different.',
    }),

    h({ de: 'Die Näherung für kleine Änderungen', en: 'The approximation for small changes' }),
    p({
      de: 'Die genaue Formel ist umständlich. DMS ändern sich aber nur ganz wenig. Darum geht es einfacher. Wir starten mit der <b>Viertelbrücke</b>: Nur $R_1$ ist aktiv, also $R_1 = R + ΔR$. Die anderen drei haben den Wert $R$.',
      en: 'The exact formula is clumsy. But strain gauges change only very little. So there is an easier way. We start with the <b>quarter bridge</b> (Viertelbrücke): only $R_1$ is active, so $R_1 = R + ΔR$. The other three have the value $R$.',
    }),
    steps({
      de: [
        'Einsetzen: $[[U_a|U_e]] = [[R + ΔR|2·R + ΔR]] − [[1|2]]$.',
        'Die $[[1|2]]$ auf denselben Nenner bringen: $[[1|2]] = [[R + ΔR/2|2·R + ΔR]]$.',
        'Zähler abziehen: $R + ΔR − R − ΔR/2 = ΔR/2$.',
        'Also: $[[U_a|U_e]] = [[ΔR/2|2·R + ΔR]]$.',
        'Oben und unten mal 2: $[[U_a|U_e]] = [[ΔR|4·R + 2·ΔR]]$. Das ist noch exakt.',
        'Größen vergleichen: $4·R = 1400 Ω$, aber $2·ΔR$ nur $1,4 Ω$. Das lassen wir weg.',
        'Ergebnis: $[[U_a|U_e]] ≈ [[ΔR|4·R]]$.',
      ],
      en: [
        'Insert: $[[U_a|U_e]] = [[R + ΔR|2·R + ΔR]] − [[1|2]]$.',
        'Bring the $[[1|2]]$ to the same denominator: $[[1|2]] = [[R + ΔR/2|2·R + ΔR]]$.',
        'Subtract the numerators: $R + ΔR − R − ΔR/2 = ΔR/2$.',
        'So: $[[U_a|U_e]] = [[ΔR/2|2·R + ΔR]]$.',
        'Top and bottom times 2: $[[U_a|U_e]] = [[ΔR|4·R + 2·ΔR]]$. This is still exact.',
        'Compare the sizes: $4·R = 1400 Ω$, but $2·ΔR$ is only $1.4 Ω$. We leave it out.',
        'Result: $[[U_a|U_e]] ≈ [[ΔR|4·R]]$.',
      ],
    }),
    p({
      de: 'Zahlen: $ΔR = 0,7 Ω$ und $R = 350 Ω$ ergeben $0,7/1400 = 0,0005$. Mal 5 V sind das 2,5 mV.',
      en: 'Numbers: $ΔR = 0.7 Ω$ and $R = 350 Ω$ give $0.7/1400 = 0.0005$. Times 5 V that is 2.5 mV.',
    }),
    p({
      de: 'Die anderen Plätze wirken genauso stark. Nur das <b>Vorzeichen</b> wechselt:',
      en: 'The other positions act just as strongly. Only the <b>sign</b> changes:',
    }),
    steps({
      de: [
        '$R_1$ wächst: $U_1$ steigt, also steigt $U_a$. <b>Plus.</b>',
        '$R_2$ wächst: Für $R_1$ bleibt weniger, $U_1$ sinkt. <b>Minus.</b>',
        '$R_3$ wächst: Für $R_4$ bleibt weniger, $U_4$ sinkt. $U_4$ wird abgezogen, also steigt $U_a$. <b>Plus.</b>',
        '$R_4$ wächst: $U_4$ steigt und wird abgezogen. <b>Minus.</b>',
      ],
      en: [
        '$R_1$ grows: $U_1$ rises, so $U_a$ rises. <b>Plus.</b>',
        '$R_2$ grows: less is left for $R_1$, $U_1$ drops. <b>Minus.</b>',
        '$R_3$ grows: less is left for $R_4$, $U_4$ drops. $U_4$ is subtracted, so $U_a$ rises. <b>Plus.</b>',
        '$R_4$ grows: $U_4$ rises and is subtracted. <b>Minus.</b>',
      ],
    }),
    formula('$[[U_a|U_e]] ≈ [[1|4]]·[[ΔR_1 − ΔR_2 + ΔR_3 − ΔR_4|R]]$', {
      de: [['ΔR_1 … ΔR_4', 'Änderung jedes einzelnen Widerstands in Ω, mit Vorzeichen.'], ['R', 'Grundwert aller vier Widerstände in Ω.'], ['+ − + −', 'Nachbarn wirken gegeneinander, Gegenüberliegende miteinander.']],
      en: [['ΔR_1 … ΔR_4', 'change of each single resistor in Ω, with its sign.'], ['R', 'base value of all four resistors in Ω.'], ['+ − + −', 'neighbours act against each other, opposite ones act together.']],
    }),

    h({ de: 'Viertel-, Halb- und Vollbrücke', en: 'Quarter, half and full bridge' }),
    p({
      de: 'Jetzt setzen wir nur noch Vorzeichen ein. Gedehnt heißt $+ΔR$, gestaucht heißt $−ΔR$.',
      en: 'Now we only insert signs. Stretched means $+ΔR$, compressed means $−ΔR$.',
    }),
    steps({
      de: [
        '<b>Viertel:</b> Nur $R_1$ gedehnt. In der Klammer steht $ΔR$. Ein Viertel davon: $[[1|4]]·[[ΔR|R]]$.',
        '<b>Halb:</b> $R_1$ gedehnt, $R_2$ gestaucht. Es gilt $ΔR − (−ΔR) = 2·ΔR$. Ein Viertel davon: $[[1|2]]·[[ΔR|R]]$.',
        '<b>Voll:</b> $R_1$ und $R_3$ gedehnt, $R_2$ und $R_4$ gestaucht. Die Summe ist $4·ΔR$. Ein Viertel davon: $[[ΔR|R]]$.',
        'Zum Schluss überall $[[ΔR|R]] = k·ε$ einsetzen.',
      ],
      en: [
        '<b>Quarter:</b> only $R_1$ stretched. The bracket holds $ΔR$. A quarter of it: $[[1|4]]·[[ΔR|R]]$.',
        '<b>Half:</b> $R_1$ stretched, $R_2$ compressed. We get $ΔR − (−ΔR) = 2·ΔR$. A quarter of it: $[[1|2]]·[[ΔR|R]]$.',
        '<b>Full:</b> $R_1$ and $R_3$ stretched, $R_2$ and $R_4$ compressed. The sum is $4·ΔR$. A quarter of it: $[[ΔR|R]]$.',
        'Finally insert $[[ΔR|R]] = k·ε$ everywhere.',
      ],
    }),
    table({
      head: {
        de: ['Schaltung', 'Aktive DMS', '$U_a / U_e$', '$U_a$ bei $k = 2$, $ε = 0,001$, $U_e = 5$ V'],
        en: ['Circuit', 'Active gauges', '$U_a / U_e$', '$U_a$ for $k = 2$, $ε = 0.001$, $U_e = 5$ V'],
      },
      rows: [
        [{ de: 'Viertelbrücke', en: 'Quarter bridge' }, '1', '$≈ [[1|4]]·k·ε$', { de: '2,5 mV', en: '2.5 mV' }],
        [{ de: 'Halbbrücke', en: 'Half bridge' }, '2', '$= [[1|2]]·k·ε$', '5 mV'],
        [{ de: 'Vollbrücke', en: 'Full bridge' }, '4', '$= k·ε$', '10 mV'],
      ],
    }),
    p({
      de: 'Warum steht bei Halb- und Vollbrücke ein echtes Gleichheitszeichen? Dort wächst einer im Teiler genau so viel, wie der andere schrumpft. Die Summe $R_1 + R_2$ bleibt $2·R$. Es gibt nichts wegzulassen.',
      en: 'Why is there a true equals sign for half and full bridge? There, one resistor in the divider grows exactly as much as the other shrinks. The sum $R_1 + R_2$ stays $2·R$. There is nothing to leave out.',
    }),

    h({ de: 'Temperatur hebt sich auf', en: 'Temperature cancels out' }),
    p({
      de: 'Auch Wärme ändert den Widerstand. Nehmen wir an, jeder DMS wird durch Wärme um 1 Ω größer. Das ist mehr als unser Signal von 0,7 Ω! Ein einzelner DMS würde eine Dehnung von $1/(350·2) = 0,00143$ vortäuschen.',
      en: 'Heat changes the resistance too. Let us assume heat makes every gauge larger by 1 Ω. That is more than our signal of 0.7 Ω! A single gauge would pretend a strain of $1/(350·2) = 0.00143$.',
    }),
    steps({
      de: [
        'Nur Wärme, Vollbrücke: $ΔR_1 − ΔR_2 + ΔR_3 − ΔR_4 = 1 − 1 + 1 − 1 = 0$. Kein Fehlsignal.',
        'Wärme und Dehnung: $R_1 = R_3 = 350 + 1 + 0,7 = 351,7 Ω$.',
        'Und $R_2 = R_4 = 350 + 1 − 0,7 = 350,3 Ω$.',
        'Beide Nenner sind gleich: $351,7 + 350,3 = 702 Ω$.',
        'Ausgang: $U_a = 5·[[351,7 − 350,3|702]] = 9,97$ mV.',
        'Ohne Wärme waren es 10 mV. Es fehlen nur 0,3 %.',
      ],
      en: [
        'Heat only, full bridge: $ΔR_1 − ΔR_2 + ΔR_3 − ΔR_4 = 1 − 1 + 1 − 1 = 0$. No false signal.',
        'Heat and strain: $R_1 = R_3 = 350 + 1 + 0.7 = 351.7 Ω$.',
        'And $R_2 = R_4 = 350 + 1 − 0.7 = 350.3 Ω$.',
        'Both denominators are equal: $351.7 + 350.3 = 702 Ω$.',
        'Output: $U_a = 5·[[351.7 − 350.3|702]] = 9.97$ mV.',
        'Without heat it was 10 mV. Only 0.3 % are missing.',
      ],
    }),
    p({
      de: 'Die Viertelbrücke hat diesen Schutz nicht von allein. Ein Trick hilft: Für $R_2$ nimmst du einen zweiten DMS. Er sitzt auf demselben warmen Material, wird aber nicht gedehnt.',
      en: 'The quarter bridge does not have this protection by itself. A trick helps: use a second gauge for $R_2$. It sits on the same warm material but is not stretched.',
    }),
    note({
      de: [
        'Dehnung ändert den Widerstand: $ΔR/R = k·ε$, bei Metall mit $k ≈ 2$.',
        'Gedehnte und gestauchte DMS gehören auf benachbarte Plätze. Dann addieren sich ihre Wirkungen.',
        'Viertel, Halb, Voll: $[[1|4]]$, $[[1|2]]$, $1$ mal $k·ε·U_e$. Die Vollbrücke ist exakt linear.',
        'Temperatur ändert alle vier Widerstände gleich. In der Brücke hebt sich das auf.',
      ],
      en: [
        'Strain changes the resistance: $ΔR/R = k·ε$, with $k ≈ 2$ for metal.',
        'Stretched and compressed gauges belong on neighbouring positions. Then their effects add up.',
        'Quarter, half, full: $[[1|4]]$, $[[1|2]]$, $1$ times $k·ε·U_e$. The full bridge is exactly linear.',
        'Temperature changes all four resistors equally. In the bridge this cancels out.',
      ],
    }),
    example({
      title: { de: 'Viertelbrücke: Näherung gegen exakt', en: 'Quarter bridge: approximation against exact' },
      given: { de: ['$R = 350 Ω$', '$k = 2$', '$ε = 0,001$', '$U_e = 5$ V'], en: ['$R = 350 Ω$', '$k = 2$', '$ε = 0.001$', '$U_e = 5$ V'] },
      steps: {
        de: [
          'Widerstandsänderung: $ΔR = 350·2·0,001 = 0,7 Ω$.',
          'Näherung: $U_a ≈ [[5|4]]·[[0,7|350]] = 2,5$ mV.',
          'Exakt: $U_a = 5·([[350,7|700,7]] − [[1|2]]) = 2,4975$ mV.',
        ],
        en: [
          'Change of resistance: $ΔR = 350·2·0.001 = 0.7 Ω$.',
          'Approximation: $U_a ≈ [[5|4]]·[[0.7|350]] = 2.5$ mV.',
          'Exact: $U_a = 5·([[350.7|700.7]] − [[1|2]]) = 2.4975$ mV.',
        ],
      },
      result: { de: '$U_a ≈ 2,5$ mV. Die Näherung liegt nur 0,1 % daneben.', en: '$U_a ≈ 2.5$ mV. The approximation is only 0.1 % off.' },
    }),
    example({
      title: { de: 'Drucksensor mit Vollbrücke und Verstärker', en: 'Pressure sensor with full bridge and amplifier' },
      given: {
        de: ['Vollbrücke, $R = 350 Ω$, $k = 2$', '$ε = 0,0005$ bei vollem Druck', '$U_e = 5$ V', 'gewünscht: 2,5 V bei vollem Druck'],
        en: ['full bridge, $R = 350 Ω$, $k = 2$', '$ε = 0.0005$ at full pressure', '$U_e = 5$ V', 'wanted: 2.5 V at full pressure'],
      },
      steps: {
        de: [
          'Jeder DMS ändert sich um $ΔR = 350·2·0,0005 = 0,35 Ω$.',
          'Vollbrücke: $U_a = k·ε·U_e = 2·0,0005·5 = 0,005$ V = 5 mV.',
          'Die <b>Verstärkung</b> $G$ sagt, wie viel Mal größer der Ausgang wird. Sie hat keine Einheit.',
          '$G = [[2,5|0,005]] = 500$.',
          'Probe bei halbem Druck: $ε = 0,00025$, also $U_a = 2,5$ mV. Verstärkt sind das $500·0,0025 = 1,25$ V.',
        ],
        en: [
          'Each gauge changes by $ΔR = 350·2·0.0005 = 0.35 Ω$.',
          'Full bridge: $U_a = k·ε·U_e = 2·0.0005·5 = 0.005$ V = 5 mV.',
          'The <b>gain</b> (Verstärkung) $G$ says how many times larger the output becomes. It has no unit.',
          '$G = [[2.5|0.005]] = 500$.',
          'Check at half pressure: $ε = 0.00025$, so $U_a = 2.5$ mV. Amplified this is $500·0.0025 = 1.25$ V.',
        ],
      },
      result: { de: 'Der Verstärker braucht $G = 500$. Welche Schaltung das kann, zeigt Blatt S10.', en: 'The amplifier needs $G = 500$. Sheet S10 shows which circuit can do that.' },
    }),
    quiz([
      {
        q: { de: 'Vollbrücke mit $k = 2$, $ε = 0,0005$ und $U_e = 10$ V. Wie groß ist $U_a$ in mV?', en: 'Full bridge with $k = 2$, $ε = 0.0005$ and $U_e = 10$ V. How large is $U_a$ in mV?' },
        answer: 10, unit: 'mV', decimals: 0,
        why: { de: '$U_a = k·ε·U_e = 2·0,0005·10 = 0,01$ V.', en: '$U_a = k·ε·U_e = 2·0.0005·10 = 0.01$ V.' },
      },
      {
        q: { de: 'Du setzt zwei gedehnte DMS auf $R_1$ und $R_2$. Was misst du?', en: 'You put two stretched gauges on $R_1$ and $R_2$. What do you measure?' },
        options: { de: ['Doppeltes Signal', 'Null', 'Halbes Signal'], en: ['Double signal', 'Zero', 'Half signal'] },
        correct: 1,
        why: { de: '$R_1$ und $R_2$ sind Nachbarn. Gleiche Änderungen heben sich dort auf.', en: '$R_1$ and $R_2$ are neighbours. Equal changes cancel there.' },
      },
      {
        q: { de: 'Eine Brücke hat $R_1 = 120 Ω$, $R_2 = 240 Ω$ und $R_3 = 200 Ω$. Mit welchem $R_4$ ist sie abgeglichen?', en: 'A bridge has $R_1 = 120 Ω$, $R_2 = 240 Ω$ and $R_3 = 200 Ω$. With which $R_4$ is it balanced?' },
        answer: 100, unit: 'Ω', decimals: 0,
        why: { de: 'Aus $R_1·R_3 = R_2·R_4$ folgt $R_4 = 120·200/240$.', en: 'From $R_1·R_3 = R_2·R_4$ follows $R_4 = 120·200/240$.' },
      },
      {
        q: { de: 'Eine Viertelbrücke liefert 2,5 mV. Ein Wandler braucht 2,5 V. Welche Verstärkung $G$ ist nötig?', en: 'A quarter bridge delivers 2.5 mV. A converter needs 2.5 V. Which gain $G$ is needed?' },
        answer: 1000, unit: '', decimals: 0,
        why: { de: '$G = 2,5/0,0025 = 1000$.', en: '$G = 2.5/0.0025 = 1000$.' },
      },
    ]),
  ],
};
