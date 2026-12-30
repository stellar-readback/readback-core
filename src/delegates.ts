// Scaffold for CORE-17. Not connected. No behaviour yet.
// Task: https://github.com/stellar-readback/readback-core/blob/main/ROADMAP.md#m2-complete-reading
// What belongs here: the delegate accounts of a permission with the credentials `address_with_delegates`.
// XDR: `SorobanDelegateSignature` has `address`, `signature` and `nestedDelegates`.

import type * as xdr from "@stellar/stellar-sdk/xdr";

/**
 * An account that approves for the main account.
 *
 * Open questions:
 * - A delegate can have its own delegates. Draft: keep the tree. Is a flat list easier for a person?
 * - The signature can be empty before a person signs. Must the view say which delegates have signed?
 */
export interface DelegateView {
  address: string;
  delegates: DelegateView[];
}

/**
 * Planned function. `AuthEntryView` gets the result. A permission that is signed alone (`readAuthPreimage`) does not
 * have this list, so its view must not say "no delegates".
 */
export type ReadDelegates = (credentials: xdr.SorobanAddressCredentialsWithDelegates) => DelegateView[];
