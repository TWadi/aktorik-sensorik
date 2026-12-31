// Piezo actuator and sensor.
// All functions are pure. Everything is in SI units.

/** Typical soft PZT ceramic: 500 pm/V, which is the same number in pC/N. */
export const PIEZO_D33 = 500e-12;

/** Stroke of a stack of n layers: Δl = n·d_33·U (inverse piezo effect). */
export const piezoStroke = (n, d33, U) => n * d33 * U;

/** Charge of one piezo element under a force: Q = d·F (direct piezo effect). */
export const piezoCharge = (d, F) => d * F;

/** Voltage that a stack of n layers needs for the stroke dl: U = Δl/(n·d_33). */
export const piezoVoltage = (dl, n, d33) => dl / (n * d33);
