# Wallet Integration Guide

This guide shows how a Stellar wallet (Freighter, LOBSTR, WalletConnect, or a Soroban smart wallet) can embed `stellar-readback` directly inside `stellar_signXDR` and `stellar_signAuthEntry` signing prompts.

## Drop-in helper

See [`examples/wallet-kit/index.ts`](../examples/wallet-kit/index.ts) for a complete, tested adapter exposing:

- `explainSignXdr(envelopeXdr, signal?)` — Returns a `SignXdrPrompt` with per-operation sentences, cautions, raw lines, `hasUnexplained`, and the full `TransactionView` (including `conditions`).
- `explainSignAuthEntry(preimageXdr, signal?)` — Returns a `SignAuthEntryPrompt` with `authorizer`, `expirationLedger`, `addressNotSigned`, `hasUnexplained`, `sentence`, and `AuthEntryView`.

## Integration checklist for wallets

1. **Always allow viewing `raw`** even when `described: true`.
2. **Switch prompt styling when `hasUnexplained: true`** (for example, an amber warning header) so the signer notices immediately when a contract has no reviewed label or failed validation.
3. **Display `view.conditions`** (fee, memo, time bounds, ledger bounds, extra signers) above the confirm button.
4. **Pass an `AbortSignal`** tied to the signing dialog so closing or rejecting the popup cancels in-flight RPC requests immediately.
5. **Load descriptors from a reviewed-only feed** (for example, `readback-labels`'s `reviewed.json` release asset) and show draft labels only when clearly marked as unreviewed.
