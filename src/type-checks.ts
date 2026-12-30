// Compile-time type checks comparing our names with the names of @stellar/stellar-sdk.

/** Gives `T`. The type check fails if `T` does not have all keys of `Want` with the correct types. */
export type Satisfies<Want, T extends Want> = T;
