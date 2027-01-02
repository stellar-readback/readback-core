# External Security Review & Wallet Integration Audit RFP

This document defines the scope, threat model, funding paths, and scheduling steps for an external security review of **Stellar Readback** prior to major wallet integrations (Freighter, LOBSTR, smart wallets, and hardware signers).

---

## 1. Audit Scope

| Repository | In-Scope Files | Security Purpose |
|---|---|---|
| `readback-core` | `src/read.ts`, `src/descriptor.ts`, `src/json.ts`, `src/spec.ts`, `src/values.ts`, `src/sac.ts`, `src/formats.ts`, `src/phrases.ts`, `src/rpc.ts` | Fail-closed decoding, strict JSON parsing, SAC hash proof, `auth` path verification, exact amount/percent formatting, RPC verification |
| `readback-cli` | `src/secrets.ts`, `src/paths.ts`, `src/text.ts`, `src/network.ts` | Secret-key rejection before I/O or RPC, terminal output sanitization, RPC network passphrase verification |
| `readback-web` | `lib/input.ts`, `lib/reader.ts`, `next.config.ts` | Local secret-key clearing, explicit 64-hex hash confirmation, strict Content Security Policy (`connect-src`) |

### Out of scope

- Upstream `@stellar/stellar-sdk` internals (except how Readback calls and validates its outputs).
- Individual draft label wording in `readback-labels` (covered separately by [`REVIEW_POLICY.md`](https://github.com/stellar-readback/readback-labels/blob/main/REVIEW_POLICY.md)).

---

## 2. Six Priority Threat Models to Test

1. **Misleading explanation (false `described: true`):** Any path where a malformed descriptor, duplicate JSON key, mismatched argument type, or unlisted enum renders a sentence instead of falling back to raw.
2. **Authorization (`auth`) bypass:** Any case where `readAuthPreimage` or nested `SorobanAuthorizationEntry` trees attribute permission to the wrong authorizer or hide sub-invocations.
3. **Stellar Asset Contract (SAC) & token spoofing:** Bypassing `assetContractId` hash checks, injecting control characters or misleading spaces into token symbols, or masking disagreeing token decimals.
4. **Parser denial-of-service:** Deeply nested XDR/JSON payloads or pathological regex backtracking in secret-key detection (`lib/input.ts`, `src/secrets.ts`).
5. **Secret leakage:** Any error message, URL parameter, or RPC request that echoes a pasted transaction envelope or secret key.
6. **RPC integrity:** Verifying Wasm SHA-256 hashes (`fetchWasm`), `asOfLedger` state-change detection (`state_changed_since`), and `WasmSpecCache` immutability.

---

## 3. How to Schedule & Fund the Review

### Step 1: Freeze an audit commit

1. Ensure `npm run build`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run conformance`, and `npm run fuzz` pass on `main`.
2. Record the exact commit SHAs of `readback-core`, `readback-cli`, and `readback-web`.
3. Open a tracking issue using the **Schedule External Security Review** issue form (`.github/ISSUE_TEMPLATE/security-audit.yml`).

### Step 2: Apply for Stellar ecosystem audit funding (recommended)

- **Stellar Community Fund (SCF) Security Audit Bank:** Stellar projects with working public code and wallet integration interest can apply through the Stellar Development Foundation's SCF Audit Bank, which subsidizes audits with vetted Stellar/Soroban security firms.
- **Target audit firms with Stellar / Soroban experience:**
  - OtterSec
  - Runtime Verification
  - Certora
  - OpenZeppelin
  - Trail of Bits
  - Veridise

### Step 3: Send the RFP inquiry

Use this template when contacting an audit firm or submitting an SCF Audit Bank request:

```text
Subject: Security Review RFP — Stellar Readback (Clear Signing Library for Soroban Wallets)

Project: Stellar Readback (https://github.com/stellar-readback)
Target release: v0.1.0 (frozen commit SHAs attached)
Codebase size: ~3,500 LOC strict TypeScript (readback-core, readback-cli, readback-web)
Test suite: 1,600+ unit/integration/E2E tests, 23/23 SEP conformance cases, deterministic XDR/JSON fuzzer
Requested focus: Fail-closed decoding, Soroban auth tree verification, SAC/token spoofing, parser DoS, and secret-key guardrails (full scope in docs/security-audit-rfp.md).
Goal: Unblock production integration into Stellar wallets (Freighter, LOBSTR, smart wallets).
Timeline: 1–2 week focused review, followed by public report publication in the repository.
```

### Step 4: Remediation and publication

1. Track every finding privately via GitHub Security Advisories until fixed.
2. Add regression unit tests for every fixed finding.
3. Publish the final audit report PDF/link in `SECURITY.md` and `README.md` before announcing major wallet integrations.
