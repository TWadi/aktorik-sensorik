// Physics and every number of sheet A13 (piezo actuators).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PIEZO_D33 as d, piezoStroke, piezoCharge, piezoVoltage } from '../js/physics/piezo.js';

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} is not ${b} ± ${tol}`);
const um = (n, U) => piezoStroke(n, d, U) * 1e6;
const nC = (F) => piezoCharge(d, F) * 1e9;

test('stroke: layers and voltage', () => {
  near(d * 1e12, 500);
  near(um(1, 100) * 1e3, 50); // nm
  near(um(100, 100), 5); near(um(200, 100), 10);
  assert.ok(um(100, -20) < 0);
  near(um(200, 150), 15); near(um(200, -20), -2); // ends of the dial (−5…15)
  near(70 / um(100, 100), 14);
  near(5e-6 * 1000 * 1e3, 5); // mm/s
  near((d * 150) / 0.1e-3, 1e-3, 3e-4); // strain of a 0.1 mm layer: about one thousandth
});

test('voltage for a stroke is the inverse of the stroke', () => {
  near(piezoVoltage(5e-6, 1, d), 10000, 1e-6);
  near(piezoVoltage(piezoStroke(70, d, 33), 70, d), 33);
});

test('worked example and quiz', () => {
  near(um(1, 120) * 1e3, 60); near(um(150, 120), 9);
  near(um(160, 1) * 1e3, 80); near(piezoVoltage(12e-6, 160, d), 150);
  near(um(80, 100), 4);
  near(nC(20), 10); near(nC(60), 30); near(nC(100), 50);
});
