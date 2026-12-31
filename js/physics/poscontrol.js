// Position control: extra helpers for sheet A10. The control laws themselves live in design.js.
// All functions are pure. SI units (rad, rad/s, A, N·m); angles on the dial are in degrees.

import { positionCurrent, stepPositionLoop } from './design.js';

export const toDeg = (rad) => (rad * 180) / Math.PI;
export const toRad = (deg) => (deg * Math.PI) / 180;

/** Controller values of the cascade for a chosen damping D and natural frequency w0 (rad/s). */
export function designCascade(p, D, w0) {
  const Kw = (2 * D * w0 * p.J - p.Cr) / p.km;
  return { Kw, Kphi: (w0 * w0 * p.J) / (p.km * Kw) };
}

/** Rule of thumb: after 3/(D·ω0) seconds only about 5 % of the swing is left (valid for D < 1). */
export const calmTime = ({ w0, D }) => 3 / (D * w0);

/** Total gain from position error to current, in A/rad. */
export const errorGain = (ctrl) => (ctrl.kind === 'cascade' ? ctrl.Kw * ctrl.Kphi : ctrl.KP);

/** Remaining position error in rad while a constant load torque Ml pulls: the current must hold it. */
export const loadError = (p, ctrl, Ml) => Ml / (p.km * errorGain(ctrl));

/**
 * Run the position loop for `time` seconds in steps of at most `h`.
 * @returns {{state: {i: number, w: number, phi: number}, iPeak: number}} iPeak = the current with
 *   the largest size inside this interval, sign included
 */
export function runPosition(state, ctrl, phiSet, p, time, o = {}, h = 5e-4) {
  if (!(time > 0)) return { state: { ...state }, iPeak: state.i };
  const n = Math.ceil(time / h);
  let s = state, iPeak = 0;
  for (let k = 0; k < n; k++) {
    s = stepPositionLoop(s, ctrl, phiSet, p, time / n, o);
    if (Math.abs(s.i) > Math.abs(iPeak)) iPeak = s.i;
  }
  return { state: s, iPeak };
}

/** What the motor is doing: 'rest', 'drive' (current pushes the motion) or 'brake' (current opposes it). */
export function motionPhase(state, error, eps = { angle: 0.02, speed: 0.3 }) {
  if (Math.abs(error) < eps.angle && Math.abs(state.w) < eps.speed) return 'rest';
  return state.i * state.w < 0 ? 'brake' : 'drive';
}

/** Signals of the cascade block diagram at this instant (angles in rad). */
export function cascadeSignals(state, ctrl, phiSet, iMax = Infinity) {
  const e = phiSet - state.phi;
  const wSet = ctrl.Kphi * e;
  return { phiSet, e, wSet, ew: wSet - state.w, i: positionCurrent(ctrl, e, state.w, iMax).i, w: state.w, phi: state.phi };
}

/** Angle in degrees (0…360, clockwise from the top) of a canvas point seen from the dial centre. */
export function dialAngle(x, y, cx, cy) {
  const deg = toDeg(Math.atan2(x - cx, cy - y));
  return deg < 0 ? deg + 360 : deg;
}

/** Shortest signed way from dial angle a to dial angle b, in degrees (−180 … 180). */
export const shortestTurn = (a, b) => ((((b - a + 180) % 360) + 360) % 360) - 180;

/** Plot range for an angle trace: whole multiples of 90°, always showing 0…360°. */
export function angleRange(values) {
  const lo = Math.floor(Math.min(0, ...values) / 90) * 90;
  const hi = Math.ceil(Math.max(360, ...values) / 90) * 90;
  let step = 90;
  while ((hi - lo) / step > 5) step *= 2;
  const ticks = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push(v === 0 ? 0 : v);
  return { lo, hi, ticks };
}

/** Smallest scale from the list that still shows the value (the last one if none does). */
export const pickScale = (value, scales) => scales.find((s) => Math.abs(value) <= s) ?? scales[scales.length - 1];
