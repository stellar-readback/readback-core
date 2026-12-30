# Changes

## 0.1.0 (not released)

- Reads transactions, permissions and single calls, and checks label files.
- Built-in explanations for `transfer`, `approve`, `burn` and `trust` (naming the asset via `{Asset}`) of Stellar assets.
- Counts unlabelled struct/tuple members (`unshownMembers`) and out-of-bounds list fields (`outsideFields`) alongside SEP `omitted` and `unshownItems`.
- Distinguishes failed label/token sources (`descriptor_source_failed`, `Line.tokenFailed`) from missing data.
- Includes `Line.tokenContract`, inline unverified token marks in sentences, `InvocationView.authAddress`, and clarified `state_changed_since` text.
- A resolver for Stellar RPC servers with Wasm hash verification in `fetchWasm` and `fetchNetworkPassphrase`.
