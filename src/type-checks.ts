// Scaffold for CORE-14, CORE-15 and CORE-16. Not connected. No behaviour yet.
// Task: https://github.com/stellar-readback/readback-core/blob/main/ROADMAP.md#m2-complete-reading
// What belongs here: types that compare our names with the names of the SDK. They make no code.

/** Gives `T`. The type check fails if `T` does not have all keys of `Want` with the correct types. */
export type Satisfies<Want, T extends Want> = T;
