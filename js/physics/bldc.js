// BLDC motor with block commutation.
// All functions are pure. A name ending in "Deg" is an angle in degrees; everything else is SI.

const RAD = Math.PI / 180;
const SQRT3 = Math.sqrt(3);
const mod = (v, m) => ((v % m) + m) % m;

//
// Electrical angle θ = p·φ (p pole pairs, φ mechanical rotor angle). θ = 0° is the start of
// step 1. Step k (sector k − 1) covers the 60° from 60°·(k − 1) to 60°·k.
//
//   per phase:  U = R·i + L·di/dt + u_bemf,   u_bemf = k_e·ω·sin(θ − offset)
//   torque:     M = Σ k_m·i_X·sin(θ − offset_X)      (X = A, B, C)
//
// The offsets are chosen so that a phase carries current while its back-EMF is near the peak.
// The zero crossing of the phase that is switched off then lies in the middle of the step.

export const PHASES = Object.freeze(['A', 'B', 'C']);

/** Block commutation table. Entry k is step k + 1: +1 = phase to plus, −1 = to minus, 0 = off. */
export const COMMUTATION = Object.freeze([
  Object.freeze({ A: 1, B: -1, C: 0 }),
  Object.freeze({ A: 1, B: 0, C: -1 }),
  Object.freeze({ A: 0, B: 1, C: -1 }),
  Object.freeze({ A: -1, B: 1, C: 0 }),
  Object.freeze({ A: -1, B: 0, C: 1 }),
  Object.freeze({ A: 0, B: -1, C: 1 }),
]);

/** Phase offsets of the sinusoidal back-EMF in degrees: u_X ∝ sin(θ − offset_X). */
export const BEMF_OFFSET_DEG = Object.freeze({ A: -30, B: 90, C: 210 });

/**
 * Magnetic axis of each phase in the same frame as θ: with current into the plus side the phase
 * pulls the north pole of the rotor to this angle. Torque ∝ sin(axis − θ) = sin(θ − offset).
 */
export const PHASE_AXIS_DEG = Object.freeze({ A: 150, B: 270, C: 30 });

/** Positions of the three Hall sensors (120° spacing): high while the north pole is within ±90°. */
export const HALL_POS_DEG = Object.freeze([90, 210, 330]);

/** Slow motion of the animation: one second on the screen is 1/100 s in the motor. */
export const SLOW_MOTION = 100;

/**
 * Small demo BLDC with a fan wheel (strong viscous friction). Per-phase values, star connection:
 * two phases in series give 5 Ω and a stall current of 2.4 A at 12 V, like the example DC motor.
 */
export const BLDC_DEMO = Object.freeze({ R: 2.5, ke: 0.014, km: 0.014, J: 0.5e-6, Cr: 1.25e-4, p: 1 });

/** Electrical angle in degrees for a mechanical angle and p pole pairs. */
export const electricalAngle = (mechDeg, p) => p * mechDeg;

/** Commutation steps per mechanical revolution: six per electrical revolution. */
export const commutationsPerRev = (p) => 6 * p;

/** Commutation steps per second at n revolutions per second. */
export const commutationRate = (p, revPerSec) => 6 * p * revPerSec;

/** Electrical frequency in Hz (also the frequency of one Hall signal) at n revolutions per second. */
export const electricalFrequency = (p, revPerSec) => p * revPerSec;

/** Sector 0…5 (step number − 1) for an electrical angle in degrees. */
export const sectorOf = (angleElDeg) => Math.floor(mod(angleElDeg, 360) / 60) % 6;

/**
 * Signals of the three Hall sensors. Each is high (1) for 180° electrical.
 * With 120° between the sensors the six codes are 101, 100, 110, 010, 011, 001.
 * With 60° between them 000 and 111 appear as well.
 * @returns {[number, number, number]} [h1, h2, h3]
 */
export function hallCode(angleElDeg, spacingDeg = 120) {
  return [0, 1, 2].map((k) => (mod(angleElDeg - k * spacingDeg, 360) < 180 ? 1 : 0));
}

const HALL_KEYS = [0, 1, 2, 3, 4, 5].map((s) => hallCode(s * 60 + 30).join(''));

/** What the electronics does: Hall code (120° spacing) -> sector 0…5. Invalid codes give −1. */
export const sectorFromHall = (code) => HALL_KEYS.indexOf(code.join(''));

/** Phase states of a sector as a new object { A, B, C } with +1, −1 or 0. */
export const phaseStates = (sector) => ({ ...COMMUTATION[mod(sector, 6)] });

/** The phase that carries no current in a sector: 'A', 'B' or 'C'. */
export const offPhase = (sector) => PHASES.find((X) => COMMUTATION[mod(sector, 6)][X] === 0);

/**
 * Direction of the stator field in a sector, as an electrical angle in degrees (same frame as
 * the rotor angle θ). It jumps by 60° at every commutation.
 */
export const statorAngle = (sector) => mod(120 + 60 * mod(sector, 6), 360);

/** Angle by which the stator field leads the rotor, wrapped to −180°…180°. */
export const leadAngle = (fieldDeg, angleElDeg) => mod(fieldDeg - angleElDeg + 180, 360) - 180;

/** Torque as a fraction of its maximum when the stator field leads the rotor by leadDeg. */
export const alignTorque = (leadDeg) => Math.sin(leadDeg * RAD);

/** Back-EMF of one phase divided by k_e·ω: a sine over the electrical angle. */
export const backEmfShape = (phase, angleElDeg) => Math.sin((angleElDeg - BEMF_OFFSET_DEG[phase]) * RAD);

/** Sum of the three phase torques in a sector, divided by k_m·i. Equals √3·sin(lead). */
export function phaseTorqueSum(sector, angleElDeg) {
  const s = COMMUTATION[mod(sector, 6)];
  return PHASES.reduce((sum, X) => sum + s[X] * backEmfShape(X, angleElDeg), 0);
}

/** Electrical angle (degrees) at which the back-EMF of the off phase crosses zero: mid step. */
export const zeroCrossingAngle = (sector) => 60 * mod(sector, 6) + 30;

/** Current through the two energised phases in series, inductance neglected: i = (U − u_bemf)/(2R). */
export const bldcCurrent = (U, w, leadDeg, P) => (U - SQRT3 * P.ke * w * Math.sin(leadDeg * RAD)) / (2 * P.R);

/** Torque of the two energised phases: M = √3·k_m·i·sin(lead). */
export const bldcTorque = (i, leadDeg, P) => SQRT3 * P.km * i * Math.sin(leadDeg * RAD);

/**
 * Speed at which the mean motor torque balances friction and a brake torque (block commutation,
 * lead between 60° and 120°). Zero when the motor cannot turn the load.
 */
export function bldcMeanSpeed(U, Ml, P) {
  const K = SQRT3 * P.ke, Km = SQRT3 * P.km;
  const meanSin = 3 / Math.PI, meanSin2 = 0.5 + (3 * SQRT3) / (4 * Math.PI);
  const w = ((Km * meanSin * U) / (2 * P.R) - Ml) / ((Km * K * meanSin2) / (2 * P.R) + P.Cr);
  return Math.max(0, w);
}

/**
 * Speed after a small time step dt for a rotor with inertia J that feels the torque `drive`
 * (everything except the brake) and a brake torque. The brake opposes the motion, holds the
 * rotor at standstill while the drive is weaker, and never pushes it backwards.
 */
export function brakedSpeed(w, drive, brake, J, dt) {
  const b = Math.max(0, brake);
  let net = drive;
  if (w === 0) net = Math.abs(drive) <= b ? 0 : drive - Math.sign(drive) * b;
  else net -= Math.sign(w) * b;
  const next = w + (net / J) * dt;
  return w !== 0 && Math.sign(next) !== Math.sign(w) ? 0 : next;
}

/**
 * One small time step of the BLDC rotor (semi-implicit Euler, use dt ≤ 0.1 ms).
 *   J·dω/dt = M(i, lead) − C_r·ω − brake,   dφ/dt = ω
 * The load is a brake: see brakedSpeed.
 * @param {{phi: number, w: number}} state mechanical angle in rad, speed in rad/s
 * @param {{U: number, Ml: number, fieldDeg: number}} input voltage, brake torque ≥ 0, stator field angle (electrical)
 * @returns {{phi: number, w: number, i: number, M: number}} new state with current and motor torque
 */
export function stepBldc(state, input, P, dt) {
  const lead = leadAngle(input.fieldDeg, (P.p * state.phi) / RAD);
  const i = bldcCurrent(input.U, state.w, lead, P);
  const M = bldcTorque(i, lead, P);
  if (!(dt > 0)) return { phi: state.phi, w: state.w, i, M };
  const w = brakedSpeed(state.w, M - P.Cr * state.w, input.Ml, P.J, dt);
  return { phi: state.phi + w * dt, w, i, M };
}
