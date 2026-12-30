import type * as xdr from "@stellar/stellar-sdk/xdr";

/** An account that approves for the main account, with any nested delegates below it. */
export interface DelegateView {
  address: string;
  delegates: DelegateView[];
}

function readDelegate(entry: xdr.SorobanDelegateSignature): DelegateView {
  return {
    address: String(entry.address.toJson()),
    delegates: entry.nestedDelegates.map(readDelegate),
  };
}

/** Reads the delegate tree of an `address_with_delegates` authorization entry. */
export function readDelegates(credentials: xdr.SorobanAddressCredentialsWithDelegates): DelegateView[] {
  return credentials.delegates.map(readDelegate);
}
