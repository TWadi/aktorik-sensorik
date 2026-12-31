// The signal chain (sheet S10): every number used in the texts, tables, examples, prompts and quiz.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  invertingGain, nonInvertingGain, FOLLOWER_GAIN, inAmpGain, inAmpOut, inAmpRgain, chargeAmpOut,
  limitedOut, minusInput, rcCutoff, lowpassGain, lowpassPhase, toDb, toDeg, lowpassTone, toneSum, toneRms,
  signedAlias, aliasFrequency, samplingVerdict, lsb, quantize, codeVoltage, toBinary, flashComparators,
  sarSteps, sarCode,
} from '../js/physics/signalchain.js';

const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} should be ${b} ± ${tol}`);

test('op-amp gains', () => {
  assert.equal(invertingGain(10e3, 100e3), -10);
  near(0.5 * invertingGain(10e3, 100e3), -5, 1e-12);
  near(0.5 / 10e3, 50e-6, 1e-12);
  assert.equal(nonInvertingGain(40e3, 10e3), 5);
  near(0.5 * nonInvertingGain(40e3, 10e3), 2.5, 1e-12);
  assert.equal(nonInvertingGain(90e3, 10e3), 10); // quiz
  assert.equal(FOLLOWER_GAIN, 1);
  assert.equal(nonInvertingGain(0, 10e3), FOLLOWER_GAIN);
});

test('op-amp limit and minus input', () => {
  assert.equal(limitedOut(50, 12), 12);
  assert.equal(limitedOut(-50, 12), -12);
  assert.equal(limitedOut(-5, 12), -5);
  assert.equal(limitedOut(0.5 * invertingGain(1, 100), 12), -12); // prompt: R1 = 1 kΩ, R2 = 100 kΩ
  near(minusInput(0.5, -5, 10e3, 100e3), 0, 1e-12); // inverting: 0 V at the node
  near(minusInput(0, 0.5 * nonInvertingGain(100e3, 10e3), 10e3, 100e3), 0.5, 1e-12); // non-inverting: U_e
  assert.ok(minusInput(0.5, -12, 1e3, 100e3) > 0.3, 'at the limit rule 2 fails');
});

test('instrumentation amplifier: 50.05 Ω for a gain of 1000', () => {
  near(2.5 / 0.0025, 1000, 1e-9);
  near(inAmpRgain(1000, 25e3), 50.05, 5e-3);
  near(inAmpGain(25e3, 50.05), 1000, 0.05);
  near(inAmpOut(2.5, 2.5025, 25e3, inAmpRgain(1000, 25e3)), 2.5, 1e-9);
  near(inAmpOut(1, 1.0025, 25e3, inAmpRgain(1000, 25e3)), 2.5, 1e-9); // common part cancels
  near(inAmpGain(25e3, inAmpRgain(1000, 25e3, 20e3, 10e3), 20e3, 10e3), 1000, 1e-9);
});

test('charge amplifier: 100 pC on 1 nF gives −0.1 V', () => near(chargeAmpOut(100e-12, 1e-9), -0.1, 1e-12));

test('RC low-pass: 159 Hz and the table', () => {
  near(10e3 * 100e-9, 0.001, 1e-15);
  const fc = rcCutoff(10e3, 100e-9);
  near(fc, 159, 0.2);
  near(500 / fc, 3.14, 5e-3);
  near((500 / fc) ** 2, 9.87, 5e-3);
  near(Math.sqrt(10.87), 3.30, 5e-3);
  for (const [f, g, db, ph] of [[15.9, 0.995, 0, -5.7], [fc, 0.707, -3, -45], [500, 0.303, -10.4, -72.3], [1592, 0.1, -20, -84.3]]) {
    near(lowpassGain(f, fc), g, 6e-4);
    near(toDb(lowpassGain(f, fc)), db, 0.05);
    near(toDeg(lowpassPhase(f, fc)), ph, 0.05);
  }
});

test('filter animation: 37 %, 71 % and the range of the plots', () => {
  near(lowpassGain(50, 20), 0.37, 5e-3);
  near(lowpassGain(500, 500), 0.71, 5e-3);
  for (const f of [1130, 1790, 2410, 3070]) assert.ok(lowpassGain(f, 10000) > 0.95); // noise passes at 10 kHz
  assert.ok(2.5 + 0.5 + 0.45 + 0.4 + 0.35 < 5, 'signal plus noise stays inside ±5');
});

test('tones: filtered tone, sum and RMS', () => {
  const tone = lowpassTone({ a: 2, f: 100, ph: 0 }, 100);
  near(tone.a, Math.SQRT2, 1e-12);
  near(tone.ph, -Math.PI / 4, 1e-12);
  assert.equal(tone.f, 100);
  near(toneSum([{ a: 1, f: 1, ph: 0 }, { a: 2, f: 1, ph: 0 }], 0.25), 3, 1e-12);
  near(toneRms([{ a: 3 }, { a: 4 }]), 5 / Math.SQRT2, 1e-12);
});

test('aliasing: text, table and quiz', () => {
  for (const [f, fs, seen] of [[900, 1000, 100], [300, 1000, 300], [700, 1000, 300], [1000, 1000, 0], [2100, 1000, 100], [700, 800, 100], [500, 1000, 500], [900, 2000, 900]]) {
    near(aliasFrequency(f, fs), seen, 1e-9);
  }
  assert.equal(signedAlias(900, 1000), -100);
  assert.equal(signedAlias(1100, 1000), 100);
  for (const [f, fs] of [[900, 1000], [500, 1000], [1000, 300], [130, 100]]) {
    for (let n = 0; n < 12; n++) {
      near(toneSum([{ a: 1, f, ph: 0.6 }], n / fs), toneSum([{ a: 1, f: signedAlias(f, fs), ph: 0.6 }], n / fs), 1e-9);
    }
  }
});

test('sampling theorem', () => {
  assert.equal(samplingVerdict(400, 801), 'ok');
  assert.equal(samplingVerdict(490, 1000), 'ok');
  assert.equal(samplingVerdict(500, 1000), 'edge');
  assert.equal(samplingVerdict(900, 1000), 'alias');
  assert.equal(samplingVerdict(900, 2000), 'ok');
});

test('quantisation: step sizes', () => {
  near(lsb(5, 10) * 1000, 4.88, 5e-3);
  near(lsb(5, 12) * 1000, 1.22, 5e-3);
  near(lsb(5, 10) * 500, 2.44, 5e-3);
  near(lsb(2.56, 8) * 1000, 10, 1e-9); // quiz
  near(lsb(5, 2) * 500, 625, 1e-9);
  near(lsb(5, 8) * 500, 9.8, 0.05);
  assert.equal(2 ** 10, 1024);
  assert.equal(2 ** 4, 16);
});

test('example: 2.0 mV at the bridge becomes 410', () => {
  near(2 / lsb(5, 10), 409.6, 1e-9);
  const code = quantize(2, 5, 10);
  assert.equal(code, 410);
  near(codeVoltage(code, 5, 10), 2.002, 5e-4);
  near((codeVoltage(code, 5, 10) - 2) * 1000, 2, 0.06);
  assert.equal(quantize(0.002, 5, 10), 0); // without the amplifier
});

test('quantiser: limits and ±½ LSB for the wave of the animation', () => {
  assert.equal(quantize(-1, 5, 4), 0);
  assert.equal(quantize(9, 5, 4), 15);
  for (let N = 2; N <= 8; N++) for (let u = 0.7; u <= 4.3; u += 0.01) near(codeVoltage(quantize(u, 5, N), 5, N), u, lsb(5, N) / 2 + 1e-9);
});

test('successive approximation: 3.30 V gives 101010 = 42 = 3.28 V', () => {
  const steps = sarSteps(3.3, 5, 6);
  assert.deepEqual(steps.map((s) => s.keep), [true, false, true, false, true, false]);
  assert.deepEqual(steps.map((s) => s.trial), [2.5, 3.75, 3.125, 3.4375, 3.28125, 3.359375]);
  steps.forEach((s) => { near(s.hi - s.lo, 2 * s.weight, 1e-12); assert.ok(3.3 >= s.lo && 3.3 <= s.hi); });
  assert.equal(sarCode(3.3, 5, 6), 42);
  assert.equal(toBinary(42, 6), '101010');
  near(codeVoltage(42, 5, 6), 3.28, 5e-3);
});

test('successive approximation: always rounds down; 2.45 V and 2.50 V differ in all six bits', () => {
  assert.equal(toBinary(sarCode(2.45, 5, 6), 6), '011111');
  assert.equal(toBinary(sarCode(2.5, 5, 6), 6), '100000');
  assert.equal(sarCode(0, 5, 6), 0);
  assert.equal(sarCode(5, 5, 6), 63);
  for (let u = 0; u < 5; u += 0.05) {
    const error = u - codeVoltage(sarCode(u, 5, 6), 5, 6);
    assert.ok(error >= -1e-9 && error <= lsb(5, 6) + 1e-9);
  }
});

test('flash converter: 255 comparators for 8 bit', () => assert.equal(flashComparators(8), 255));
