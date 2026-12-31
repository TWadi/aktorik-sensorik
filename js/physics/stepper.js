// Stepper motor.
// All functions are pure. A name ending in "Deg" is an angle in degrees; everything else is SI.
//
// Two-phase motor with p_r rotor pole pairs. Phase A pulls the rotor to θ = 0, phase B to a
// quarter of a pole pitch further. Electrical angle of the stator field: γ = atan2(i_B, i_A).
// The rotor rests where p_r·θ = γ.

const RAD = Math.PI / 180;
const mod = (v, m) => ((v % m) + m) % m;

/** Phase currents [i_A, i_B] (as +1, −1, 0) for each drive mode, in stepping order. */
export const STEP_SEQUENCES = Object.freeze({
  full: Object.freeze([[1, 1], [-1, 1], [-1, -1], [1, -1]]),
  wave: Object.freeze([[1, 0], [0, 1], [-1, 0], [0, -1]]),
  half: Object.freeze([[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]]),
});

/** Typical NEMA-17 hybrid stepper (datasheet values). */
export const NEMA17 = Object.freeze({ stepAngleDeg: 1.8, I: 1.7, R: 1.5, L: 2.8e-3, MH: 0.4 });

/**
 * Coarse demo stepper for the animation: 5 rotor pole pairs (18° full step), the holding torque
 * of the NEMA-17 and a heavy rotor, so that it rings at about 4 Hz (slow motion).
 * D is the viscous damping in N·m·s/rad.
 */
export const STEPPER_DEMO = Object.freeze({ pr: 5, MH: 0.4, J: 3.2e-3, D: 0.032 });

/** Step angle in degrees for a number of steps per revolution. */
export const stepAngle = (stepsPerRev) => 360 / stepsPerRev;

/** Steps per revolution for a step angle in degrees. */
export const stepsPerRev = (alphaDeg) => 360 / alphaDeg;

/** Full-step angle in degrees of a two-phase motor with p_r rotor pole pairs. */
export const fullStepAngle = (pr) => 90 / pr;

/** Speed in revolutions per second for a step rate f (steps/s) and a step angle in degrees. */
export const speedFromStepRate = (f, alphaDeg) => (f * alphaDeg) / 360;

/** Step rate in steps/s that gives n revolutions per second: f = n·360°/α. */
export const stepRateForSpeed = (n, alphaDeg) => (n * 360) / alphaDeg;

/** Phase currents [i_A, i_B] for step number `index` (any integer) in a drive mode. */
export function phaseCurrents(mode, index) {
  const seq = STEP_SEQUENCES[mode];
  return [...seq[mod(index, seq.length)]];
}

/** Electrical angle of the stator field in degrees (−180…180) for the two phase currents. */
export const fieldAngleDeg = (iA, iB) => Math.atan2(iB, iA) / RAD;

/** Holding torque relative to "two phases on": 1 with two phases, 1/√2 with one. */
export const holdingFactor = (iA, iB) => Math.hypot(iA, iB) / Math.SQRT2;

/**
 * Rest position of the rotor (mechanical degrees, not wrapped) for step number `index`.
 * full: two phases on · wave: one phase on · half: alternating, half the angle.
 */
export function equilibriumAngle(mode, index, pr) {
  const el = mode === 'full' ? 45 + 90 * index : mode === 'wave' ? 90 * index : 45 * index;
  return el / pr;
}

/** Restoring torque that pulls the rotor to its target: M = −M_H·sin(p_r·(θ − θ_target)). */
export const stepperTorque = (thetaDeg, targetDeg, MH, pr) => -MH * Math.sin(pr * (thetaDeg - targetDeg) * RAD);

/** Ringing frequency of small swings around a step position in Hz (two phases on). */
export const stepperRingHz = (P) => Math.sqrt((P.pr * P.MH) / P.J) / (2 * Math.PI);

/**
 * Lost steps: the rotor can only rest in positions that are whole pole pitches (4 full steps)
 * away from the commanded one. Returns the offset in steps of size stepDeg (positive = behind).
 */
export function lostSteps(commandDeg, thetaDeg, pr, stepDeg) {
  const pitch = 360 / pr;
  const cycles = Math.round((commandDeg - thetaDeg) / pitch);
  return cycles === 0 ? 0 : Math.round((cycles * pitch) / stepDeg);
}

/**
 * Commanded minus actual steps, as shown to the reader (positive = rotor behind).
 * While the rotor moves, only whole lost pole pitches count: a small lag is normal. At rest the
 * real gap counts, except the small lag that the load friction causes (less than 60° electrical).
 */
export function stepDifference(commandDeg, thetaDeg, pr, stepDeg, resting) {
  const lost = lostSteps(commandDeg, thetaDeg, pr, stepDeg);
  if (!resting) return lost;
  const lag = commandDeg - thetaDeg, pitch = 360 / pr;
  const rest = lag - pitch * Math.round(lag / pitch);
  return Math.abs(rest) < pitch / 6 ? lost : Math.round(lag / stepDeg);
}

/**
 * New speed after dt under a driving torque and a brake (dry friction) of size `brake` ≥ 0.
 * The brake only opposes the motion: it can stop the rotor and hold it, but never turn it round.
 */
export function brakedSpeed(w, drive, brake, J, dt) {
  const free = w + (drive / J) * dt;
  const loss = (Math.max(0, brake) / J) * dt;
  return Math.abs(free) <= loss ? 0 : free - Math.sign(free) * loss;
}

/**
 * One small time step of the stepper rotor (semi-implicit Euler, use dt ≤ 2 ms).
 *   J·dω/dt = −factor·M_H·sin(p_r·(θ − θ_target)) − D·ω − brake
 * The load is a brake (friction): see brakedSpeed.
 * @param {{theta: number, w: number}} state mechanical angle in rad, speed in rad/s
 * @param {{target: number, factor: number, Ml: number}} input target angle in rad,
 *        holding factor (see holdingFactor), brake torque ≥ 0
 * @returns {{theta: number, w: number}}
 */
export function stepStepper(state, input, P, dt) {
  if (!(dt > 0)) return { ...state };
  const drive = -input.factor * P.MH * Math.sin(P.pr * (state.theta - input.target)) - P.D * state.w;
  const w = brakedSpeed(state.w, drive, input.Ml, P.J, dt);
  return { theta: state.theta + w * dt, w };
}

/** Voltage that drives the rated current through the winding at standstill: U = R·I. */
export const windingVoltage = (R, I) => R * I;

/** Electrical time constant of a winding: τ = L/R. */
export const windingTimeConstant = (L, R) => L / R;

/** Time until a winding, switched to the voltage U, carries the current I (needs U > R·I). */
export const currentRiseTime = (U, I, R, L) => -windingTimeConstant(L, R) * Math.log(1 - (R * I) / U);
