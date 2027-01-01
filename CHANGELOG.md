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
- Explains path payments and offers: `pathPaymentStrictSend`, `pathPaymentStrictReceive`, `manageSellOffer`, `manageBuyOffer` and `createPassiveSellOffer`.
- `contract_source_failed`: a network failure no longer says that the code of the contract could not be found. A label source and a phrase pack need this new reason.
- The largest 64-bit unsigned number has `extreme: "largest"`, because lending pools use it to ask for "all". `PhrasePack.largest` replaces its digits in a sentence.
- `more` in a phrase repeats for each action, so the sentence of a lending pool call shows all actions, not only the first one.
- Added a reusable conformance test kit (`kit/`) and `npm run conformance` script to run `tests/fixtures/public-cases` against any JavaScript or TypeScript reader and report `pass`, `fail`, or `not_supported`.
- Deduplicated abort-error handling in `src/read.ts` (`#26`) and added single-retry with `Retry-After` (up to 3s) on HTTP 429/502/503/504 in `src/rpc.ts` (`#25`).
- Added classic operation readers for `manageData`, `createClaimableBalance`, `claimClaimableBalance`, `setTrustLineFlags`, `clawback`, `beginSponsoringFutureReserves`, `endSponsoringFutureReserves`, `revokeSponsorship`, `liquidityPoolDeposit`, `liquidityPoolWithdraw`, `extendFootprintTtl`, `restoreFootprint`, and `bumpSequence` (`#18`–`#24`).
- Simpler rules for contributors: one block of setup commands, and no change of `ROADMAP.md` in a pull request.
