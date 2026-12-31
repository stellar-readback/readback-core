# Changes

## 0.1.0 (not released)

- Reads transactions, permissions and single calls, and checks label files.
- Reads transaction conditions (`fee`, `memo`, `time`, `ledgers`, `sequence`, `extraSigners`) for V0, V1 and fee-bump transactions, including all four signer key types.
- Explains classic operations (`payment`, `createAccount`, `changeTrust` including liquidity pool IDs, `setOptions` and `accountMerge`) while keeping raw contents.
- Reads delegate trees on `address_with_delegates` authorization entries.
- Built-in explanations for `transfer`, `approve`, `burn` and `trust` (naming the asset via `{Asset}`) of Stellar assets.
- Counts unlabelled struct/tuple members (`unshownMembers`) and out-of-bounds list fields (`outsideFields`) alongside SEP `omitted` and `unshownItems`.
- Distinguishes failed label/token sources (`descriptor_source_failed`, `Line.tokenFailed`) from missing data.
- Includes `Line.tokenContract`, inline unverified token marks in sentences, `InvocationView.authAddress`, and clarified `state_changed_since` text.
- A resolver for Stellar RPC servers with Wasm hash verification in `fetchWasm` and `fetchNetworkPassphrase`.
- An amount that is 0 or the largest number has `extreme` in its `Line`.
- If only the request for the scale of a token fails, `tokenFailed` is set.
- The message for a text that cannot be decoded says that a part can be missing, or that this version is too old.
- An operation with a value that this version does not know has `unexplainedReason`, and its note gives this reason.
- Batches `getLedgerEntries` contract resolution in `createRpcResolver` (`Resolver.contracts`), enforces a default 200-contract limit (`too_many_contracts`), supports `AbortSignal` cancellation (`ReadbackError("aborted")`), and exports `fetchLatestLedger` from `stellar-readback/rpc`.
- Kept only the four built-in Stellar asset intents in `en.intents` (removed `"Swap tokens"`).
- Added packed tarball verification (`npm run test:package`) and sibling CI checks.
- One bad ledger entry from the RPC server affects only its own contract, and not the full batch.
