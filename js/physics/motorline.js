// Extra formulas around the DC motor's characteristic line (sheet a05). Pure functions, SI units.

import { steadyState, stallTorque, stallCurrent, noLoadSpeed, loadTorqueAt } from './dcmotor.js';

/**
 * Operating point that also covers a load above the stall torque: the motor then stands still
 * and draws the start-up current.
 * @returns {{i: number, w: number, stalled: boolean}} current in A, speed in rad/s
 */
export function operatingPoint(p, U, Ml) {
  if (Ml >= stallTorque(p, U)) return { i: stallCurrent(p, U), w: 0, stalled: true };
  return { ...steadyState(p, U, Ml), stalled: false };
}

/** Voltage in V whose line runs exactly through the point (ω in rad/s, M in N·m). */
export const requiredVoltage = (p, w, M) => ((p.ke * p.km + p.Cr * p.R) * w + p.R * M) / p.km;

/** Can the motor reach the point (ω, M) with at most U volts? */
export const isReachable = (p, U, w, M) => M <= loadTorqueAt(p, U, w);

/**
 * Speed of best efficiency in rad/s (k_e = k_m). With x = ω/ω_0 and c = k_e·ω_0/U the efficiency
 * is proportional to x·(1 − x)/(1 − c·x); its maximum solves 1 − 2·x + c·x² = 0.
 */
export function speedOfMaxEfficiency(p, U) {
  const w0 = noLoadSpeed(p, U);
  const c = (p.ke * w0) / U;
  return (w0 * (1 - Math.sqrt(1 - c))) / c;
}

/** Generator constant k_e in V·s from the data-sheet speed constant k_n in min⁻¹/V. */
export const keFromSpeedConstant = (kn) => 60 / (2 * Math.PI * kn);
