// Position and angle sensors: every exported function and every number used in s03 and s04.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../js/physics/position.js';
import s04 from '../js/chapters/s04.js';

const near = (a, b, rel = 1e-9) => assert.ok(Math.abs(a - b) <= Math.abs(b) * rel + 1e-15, `${a} is not close to ${b}`);
const TAU = 2 * Math.PI;
const mid = (q, N) => ((q + 0.5) * TAU) / (4 * N); // angle in the middle of quarter period q

// ---------------------------------------------------------------- potentiometer
test('pot without load', () => {
  assert.equal(P.EXAMPLE_POT.R, 10e3);
  near(P.potIdeal(0.3, 10), 3);
  near(3 / 10 * 50, 15);
});

test('pot with load: formula agrees with the parallel circuit', () => {
  for (const [x, R, Rm] of [[0.5, 10e3, 100e3], [0.2, 10e3, 1e3], [0.9, 5e3, 47e3], [1, 1e3, 1e3]]) {
    const Rp = (x * R * Rm) / (x * R + Rm);
    near(P.potRatio(x, R, Rm), Rp / (R - x * R + Rp));
  }
  assert.equal(P.potRatio(0, 10e3, 1e3), 0);
  assert.equal(P.potRatio(1, 10e3, 1e3), 1);
});

test('pot example and quiz numbers', () => {
  const ua = P.potLoaded(0.5, 10, 10e3, 100e3);
  near(ua, 4.878, 1e-4);
  near(1 + 0.25 * 0.1, 1.025);
  near((5 * 100) / 105, 4.762, 1e-4);
  near((10 * 4.762) / 9.762, 4.878, 1e-4);
  near(5 - ua, 0.122, 1e-3);
  near((5 - ua) / 5, 0.0244, 1e-3);
  near(P.potError(0.5, 10e3, 100e3), -0.0122, 1e-3);
  near(P.potLoaded(0.5, 10, 10e3, 1e3), 1.43, 2e-3);
  near(P.potLoaded(0.5, 10, 10e3, 40e3), 4.71, 1e-3);
  near(1 + 0.25 * (10 / 40), 1.0625);
  near(P.potLoadCurrent(0.5, 10, 10e3, 100e3), ua / 100e3);
});

test('pot: largest error near x = 2/3', () => {
  for (const [ratio, percent] of [[1, 12.2], [10, 1.45], [100, 0.15]]) {
    const w = P.potWorstError(10e3, 10e3 * ratio);
    near(w.x, 2 / 3, 0.04);
    assert.equal(Math.abs(w.err * 100).toFixed(percent < 10 ? 2 : 1), String(percent.toFixed(percent < 10 ? 2 : 1)));
    for (let x = 0; x <= 1; x += 0.01) assert.ok(P.potError(x, 10e3, 10e3 * ratio) >= w.err - 1e-12);
  }
  const f = (x) => x * x * (1 - x);
  assert.deepEqual([0.5, 2 / 3, 0.8].map((x) => f(x).toFixed(3)), ['0.125', '0.148', '0.128']);
  near(P.potError(2 / 3, 1, 1000), -f(2 / 3) / 1000, 1e-3);
});

// ---------------------------------------------------------------- coil and LVDT
test('coil inductance', () => {
  near(P.MU0, 1.257e-6, 1e-3);
  near(P.coilInductance(200, 1e-4, 0.05), 0.1e-3, 0.01);
  near(P.coilInductance(200, 1e-4, 0.05, 50), 5e-3, 0.01);
  near(5.4 - 4.6, 0.8);
});

test('LVDT: secondaries, amplitude, phase, scale factor', () => {
  const { Up, k, stroke } = P.EXAMPLE_LVDT;
  assert.equal(stroke, 0.01);
  const { u1, u2 } = P.lvdtSecondaries(0.5, Up, k);
  near(u1, 1); near(u2, 3);
  assert.deepEqual(P.lvdtOutput(0, Up, k), { amp: 0, phase: null, signed: 0 });
  assert.deepEqual(P.lvdtOutput(0.5, Up, k), { amp: 2, phase: 0, signed: 2 });
  assert.deepEqual(P.lvdtOutput(-0.5, Up, k), { amp: 2, phase: 180, signed: -2 });
  near(P.lvdtOutput(1, Up, k).amp, 4);
  near(P.lvdtOutput(1, Up, k).amp / 10, 0.4); // V per mm
  near(P.lvdtOutput(-0.3, Up, k).signed, -1.2);
  near(1.2 / 0.4, 3); near(2.8 / 0.4, 7);
  near(P.lvdtOutput(2, Up, k).amp, 4); // clamped to the stroke
});

// ---------------------------------------------------------------- incremental encoder
test('A/B sequence of both directions as in the table', () => {
  const seq = (dir) => [0, 1, 2, 3, 4].map((k) => { const s = P.quadSignals(mid(dir * k, 12), 12); return `${s.a} ${s.b}`; });
  assert.deepEqual(seq(1), ['1 0', '1 1', '0 1', '0 0', '1 0']);
  assert.deepEqual(seq(-1), ['1 0', '0 0', '0 1', '1 1', '1 0']);
  const rows = s04.blocks.find((b) => b.type === 'table').rows.map((r) => r.slice(1).map((c) => (c.de || c).slice(0, 3)));
  assert.deepEqual(rows.map((r) => r[0]), seq(1));
  assert.deepEqual(rows.map((r) => r[1]), seq(-1));
});

test('rule: when A rises, B = 0 means forward and B = 1 means backward', () => {
  for (const dir of [1, -1]) {
    for (let q = 0; q < 48; q++) {
      const prev = P.quadSignals(mid(dir * q, 12), 12), next = P.quadSignals(mid(dir * (q + 1), 12), 12);
      if (next.a > prev.a) assert.equal(next.b, dir > 0 ? 0 : 1);
    }
  }
});

test('reference mark comes once per turn', () => {
  let rises = 0;
  for (let q = 0; q < 96; q++) if (P.quadSignals(mid(q + 1, 12), 12).z > P.quadSignals(mid(q, 12), 12).z) rises++;
  assert.equal(rises, 2);
  assert.equal(P.quadrant(mid(-1, 12), 12), -1);
});

test('quadrature step: direction, no change, invalid jump', () => {
  const s = (a, b) => ({ a, b });
  assert.equal(P.quadStep(s(0, 0), s(1, 0)), 1);
  assert.equal(P.quadStep(s(1, 0), s(0, 0)), -1);
  assert.equal(P.quadStep(s(1, 1), s(1, 1)), 0);
  assert.equal(P.quadStep(s(0, 0), s(1, 1)), 0);
  assert.equal(P.quadCount(s(0, 0), s(1, 0), 1), 1);
  assert.equal(P.quadCount(s(1, 1), s(0, 1), 1), 0);
  assert.equal(P.quadCount(s(1, 1), s(0, 1), 2), 1);
  assert.equal(P.quadCount(s(1, 0), s(1, 1), 2), 0);
  assert.equal(P.quadCount(s(1, 0), s(1, 1)), 1);
});

test('decoder: counts per turn, forward and backward, back to zero', () => {
  const N = 12;
  const run = (dec, from, to) => {
    let d = dec;
    const dir = Math.sign(to - from);
    for (let q = from; q !== to; q += dir) d = P.decoderNext(d, mid(q + dir, N), N);
    return d;
  };
  const start = { ...P.decoderStart(mid(0, N), N), homed: true };
  const fwd = run(start, 0, 48);
  assert.deepEqual(fwd.counts, { 1: 12, 2: 24, 4: 48 });
  assert.equal(fwd.step, 1);
  assert.deepEqual(run(fwd, 48, 0).counts, { 1: 0, 2: 0, 4: 0 });
  assert.deepEqual(run(start, 0, -48).counts, { 1: -12, 2: -24, 4: -48 });
  assert.equal(P.decoderNext(start, mid(0, N), N), start); // no edge, same object
  // the angle from the counter is never more than one step below the true angle
  for (const m of [1, 2, 4]) {
    for (let q = -50; q < 60; q++) {
      const c = run(start, 0, q).counts[m];
      const diff = ((mid(q, N) * 360) / TAU) - c * P.angleStepDeg(N, m);
      assert.ok(diff > 0 && diff < P.angleStepDeg(N, m), `mode ${m}, quarter ${q}: ${diff}`);
    }
  }
});

test('decoder: after power-up the reference mark restores the angle', () => {
  const N = 12;
  for (const dir of [1, -1]) {
    let q = 20;
    let d = P.decoderStart(mid(q, N), N);
    assert.equal(d.homed, false);
    for (let k = 0; k < 60; k++) {
      q += dir;
      const before = d.homed;
      d = P.decoderNext(d, mid(q, N), N);
      if (!before && d.homed) assert.equal(((q % 48) + 48) % 48, dir > 0 ? 0 : 47);
      if (d.homed) {
        for (const m of [1, 2, 4]) {
          const diff = (((mid(q, N) * 360) / TAU) % 360 + 360) % 360 - P.countToAngleDeg(d.counts[m], N, m);
          assert.ok(diff > 0 && diff < P.angleStepDeg(N, m));
        }
      }
    }
    assert.equal(d.homed, true);
  }
});

test('encoder numbers of the text, the example and the quiz', () => {
  assert.deepEqual([1, 2, 4].map((m) => P.countsPerRev(500, m)), [500, 1000, 2000]);
  near(P.angleStepDeg(500, 1), 0.72); near(P.angleStepDeg(500, 2), 0.36); near(P.angleStepDeg(500), 0.18);
  assert.deepEqual([1, 2, 4].map((m) => P.angleStepDeg(12, m)), [30, 15, 7.5]);
  near(P.countToAngleDeg(350, 500), 63);
  near(P.countToAngleDeg(-1, 12), 352.5);
  const n = P.speedFromCounts(1000, 500, 0.01);
  near(1000 / P.countsPerRev(500), 0.5);
  near(n, 50); near(P.revsToRpm(n), 3000); near(P.revsToRad(n), 314, 1e-3);
  near(P.speedFromCounts(1, 500, 0.01), 0.05); near(P.revsToRpm(0.05), 3);
  near(P.angleStepDeg(1000), 0.09);
  near(200 / P.countsPerRev(250), 0.2);
  near(P.speedFromCounts(200, 250, 0.02), 10); near(P.revsToRpm(10), 600);
});

// ---------------------------------------------------------------- absolute encoder
test('binary and Gray code', () => {
  assert.equal(P.toGray(7), 0b0100); assert.equal(P.toGray(8), 0b1100); assert.equal(P.toGray(5), 0b0111);
  assert.equal(P.toGray(15), 0b1000); assert.equal(P.toGray(0), 0);
  assert.equal(7 >> 1, 0b0011); assert.equal(8 >> 1, 0b0100); assert.equal(5 >> 1, 0b0010);
  assert.equal(P.fromGray(0b1100), 8);
  const ones = (v) => P.bitsOf(v).reduce((a, b) => a + b, 0);
  for (let b = 0; b < 16; b++) {
    assert.equal(P.fromGray(P.toGray(b)), b);
    assert.equal(P.fromBits(P.bitsOf(b)), b);
    assert.equal(ones(P.toGray(b) ^ P.toGray((b + 1) % 16)), 1);
  }
  assert.equal(ones(7 ^ 8), 4);
  assert.deepEqual(P.bitsOf(7), [0, 1, 1, 1]);
  assert.equal(P.codeWord(7), 7); assert.equal(P.codeWord(7, 'gray'), 4);
  assert.equal(2 ** 4, 16); assert.equal(360 / 16, 22.5); assert.equal(2 ** 12, 4096); near(360 / 4096, 0.088, 2e-3);
});

test('code table of the sheet', () => {
  const { rows } = s04.blocks.filter((b) => b.type === 'table').find((b) => b.rows.length === 16);
  assert.deepEqual(rows[7], ['7', '0111', '0100']);
  assert.deepEqual(rows[8], ['8', '1000', '1100']);
  assert.deepEqual(rows[15], ['15', '1111', '1000']);
});

test('code strip: aligned sensors are right, misaligned ones fail only in binary', () => {
  for (let c = 0; c < 16; c++) for (const code of ['binary', 'gray']) assert.equal(P.readStrip(c + 0.5, code).value, c);
  assert.equal(P.ALIGNED.length, 4);
  assert.deepEqual(P.readStrip(7.9), { bits: [0, 1, 1, 1], word: 7, value: 7, truth: 7, error: 0 });
  const bad = P.readStrip(7.9, 'binary', P.SENSOR_OFFSETS);
  assert.deepEqual(bad.bits, [1, 1, 1, 1]); assert.equal(bad.value, 15); assert.equal(bad.error, 8);
  const good = P.readStrip(7.9, 'gray', P.SENSOR_OFFSETS);
  assert.equal(good.value, 8); assert.equal(good.error, 1);
  assert.equal(P.readStrip(16).value, 15); assert.equal(P.readStrip(0, 'gray', P.SENSOR_OFFSETS).value, 0);
  for (let x = 0; x <= 16; x += 0.01) assert.ok(Math.abs(P.readStrip(x, 'gray', P.SENSOR_OFFSETS).error) <= 1);
});

test('staircase covers the whole strip', () => {
  for (const code of ['binary', 'gray']) {
    const st = P.readingSteps(code, P.SENSOR_OFFSETS);
    assert.equal(st[0].x0, 0); assert.equal(st.at(-1).x1, 16);
    st.slice(1).forEach((s, k) => assert.equal(s.x0, st[k].x1));
    const worst = Math.max(...st.map((s) => Math.abs(s.value - s.truth)));
    assert.equal(worst, code === 'gray' ? 1 : 8);
  }
  assert.ok(P.readingSteps().every((s) => s.value === s.truth));
});
