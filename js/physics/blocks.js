// Block-diagram arithmetic for sheet A07: wiring rules, the integrator and the inner signals of
// the DC motor. All functions are pure, units are SI.

import { clamp } from '../core/draw.js';

/** Two blocks one after the other: the gains multiply. */
export const series = (g1, g2) => g1 * g2;

/** Two blocks side by side, outputs added: the gains add. */
export const parallel = (g1, g2) => g1 + g2;

/**
 * Loop with negative feedback: forward block g, feedback block h.
 * @returns {number} output/input = g / (1 + g·h)
 */
export function feedback(g, h) {
  const den = 1 + g * h;
  if (den === 0) throw new RangeError('feedback: 1 + g·h must not be zero');
  return g / den;
}

/**
 * One step of the integrator 1/s: the output grows by input · dt.
 * @param {number} y output so far
 * @param {number} x input, constant during the step
 * @param {number} dt step in s
 * @param {number} limit the output stays inside −limit … +limit
 */
export const integratorStep = (y, x, dt, limit = Infinity) => clamp(y + x * dt, -limit, limit);

/**
 * All signals between the blocks of the motor diagram.
 * @param {{i: number, w: number}} state current in A, speed in rad/s
 * @param {{U: number, Ml: number}} input voltage in V, load torque in N·m
 * @returns {{uR: number, uI: number, uL: number, dI: number, mM: number, mF: number, mB: number, dW: number}}
 *   voltages in V, dI in A/s, torques in N·m, dW in rad/s²
 */
export function motorSignals(state, input, p) {
  const uR = p.R * state.i;
  const uI = p.ke * state.w;
  const uL = input.U - uR - uI;
  const mM = p.km * state.i;
  const mF = p.Cr * state.w;
  const mB = mM - mF - input.Ml;
  return { uR, uI, uL, dI: uL / p.L, mM, mF, mB, dW: mB / p.J };
}

/** Electrical part with its R loop closed: I / (U − k_e·Ω) = 1/(s·L + R) for a real s. */
export const electricalPart = (p, s) => 1 / (s * p.L + p.R);

/** Mechanical part with its C_r loop closed: Ω / M_M = 1/(s·J + C_r) for a real s. */
export const mechanicalPart = (p, s) => 1 / (s * p.J + p.Cr);

/** Ω(s)/U(s) for a real s and M_L = 0, built from the diagram with the wiring rules. */
export function speedTransfer(p, s) {
  const forward = series(series(electricalPart(p, s), p.km), mechanicalPart(p, s));
  return feedback(forward, p.ke);
}
