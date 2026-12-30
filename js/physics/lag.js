// First-order lag and p-q formula: the calculations of sheet A08 as pure functions.
// The plant is the motor without inductance, Ω/U = K/(1 + s·τ). SI units (V, A, rad/s, s).

import { speedGain, timeConstants } from './dcmotor.js';

/**
 * p-q formula for s² + p·s + q = 0 with real roots, including every intermediate value.
 * @returns {{half: number, square: number, radicand: number, root: number, s1: number, s2: number}}
 *   half = p/2, square = (p/2)², radicand = (p/2)² − q, root = √radicand, s1 ≥ s2
 */
export function pqRoots(p, q) {
  const half = p / 2;
  const square = half * half;
  const radicand = square - q;
  if (!(radicand >= 0)) throw new RangeError('pqRoots: the roots are complex');
  const root = Math.sqrt(radicand);
  return { half, square, radicand, root, s1: -half + root, s2: -half - root };
}

/** Time constant in s of a real pole in the left half plane. */
export function poleTimeConstant(s) {
  if (!(s < 0)) throw new RangeError('poleTimeConstant: the pole must be negative');
  return -1 / s;
}

/** Speed in rad/s, t seconds after switching on U volts (motor without inductance, no load). */
export const speedAt = (motor, U, t) => speedGain(motor) * U * (1 - Math.exp(-t / timeConstants(motor).tau));

/** Current in A at the same moment: i = (U − k_e·ω)/R. */
export const currentAt = (motor, U, t) => (U - motor.ke * speedAt(motor, U, t)) / motor.R;

/** Time in s until the speed w is reached: t = −τ·ln(1 − ω/(K·U)). */
export function timeToSpeed(motor, U, w) {
  const share = w / (speedGain(motor) * U);
  if (!(share >= 0 && share < 1)) throw new RangeError('timeToSpeed: speed is outside 0 … K·U');
  return -timeConstants(motor).tau * Math.log(1 - share);
}
