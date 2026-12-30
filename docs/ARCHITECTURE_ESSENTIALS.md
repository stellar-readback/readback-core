# Architecture essentials

Quick reference for coding agents. Details: [ARCHITECTURE.md](ARCHITECTURE.md). Product rules: [PRD.md](PRD.md). What an agent must not touch: [Constraints.md](Constraints.md). Reasons: [Decision.md](Decision.md). Data flow: [FLOW.md](FLOW.md). Remaining work: [ROADMAP.md](../ROADMAP.md).

Every contribution updates `ROADMAP.md` of its repo in the same pull request.

## Repos ([detail](ARCHITECTURE.md#1-system-overview))

- `readback-core`: library `stellar-readback`. All reading and checking logic. Imports no sibling repo
- `readback-cli`: command `readback` (`init`, `check`, `show`). Uses core
- `readback-labels`: data, schemas, checks. Uses core
- `readback-web`: Next.js app. Uses core, and a copy of the label bundle in `data/labels.json`
- Direction: cli, labels and web depend on core. Core never depends on them
- Siblings link with `file:../readback-core`. Build core first

## Never break these ([detail](ARCHITECTURE.md#7-trust-boundaries-and-network-data))

- No guess. A failed check gives the raw call and a `ReasonCode`
- No label or intent from a label file that failed a check
- `raw` is always complete. `omitted` counts parameters and `unshownItems` counts list items with no label. No count covers struct or tuple members
- Never write "safe", "trusted" or "verified contract"
- On-chain integers are `bigint`. Never convert an amount to `number`
- Never send the pasted transaction to a server
- 64 hex characters can be a private key: web asks first, CLI needs `--hash`
- Secret key or recovery words in web: clear the field, send nothing
- All outside text is untrusted: no HTML injection in web, `clean()` in the CLI
- Secret key in any CLI argument: stop, send nothing. The rules are in web `lib/input.ts` and cli `src/secrets.ts`: change both together
- Never repeat pasted input in an error message. In the CLI, only `pathName()` can repeat a path

## Core ([detail](ARCHITECTURE.md#3-main-interfaces))

- Caller gives `ReadContext` = `networkPassphrase` + `Resolver` + `DescriptorSource`
- Main entry does no network requests. Only `stellar-readback/rpc` uses the network
- Entry points: `readTransaction`, `readAuthPreimage`, `readInvocation`
- `parseDescriptor` checks the document only. `validateDescriptor` checks each function
- One bad function does not reject the other functions of a file
- Strict JSON parser: duplicate keys are an error. Do not use `JSON.parse` for a label file
- Label files bind to a Wasm hash, never to a contract ID
- Stellar assets: four built-in rules in `src/sac.ts`, only if the asset hashes to the contract ID
- `SEP_COMMIT` in `src/types.ts` names the draft that core follows. The SEP decides what is correct

## Permissions ([detail](ARCHITECTURE.md#6-how-core-decides))

- A permission node needs `auth` in its rule, and that address must be the authorizer
- Raw permission nodes use `arg 0`, `arg 1`. Never use interface names there
- Old credentials: if the root is not described, the full entry is raw

## Errors ([detail](ARCHITECTURE.md#8-errors-and-reason-codes))

- Unreadable input: throw `ReadbackError` with a `code`
- Readable but not explainable: `described: false` with a `ReasonCode`. Do not throw
- A new `ReasonCode` needs text in core `en` and in all packs of `readback-labels`
- Core hides resolver errors, so the apps wrap the resolver to find network errors
- CLI exit codes: 0 correct, 1 failed check, 2 incorrect use or network error

## Labels ([detail](ARCHITECTURE.md#4-data-models))

- One Wasm hash gives three files with the same name: `descriptors/`, `reviews/`, `specs/`
- `auth` needs a source link, an `auth_notes` entry and evidence of the build
- Only a person sets `reviewed`. All 14 files are drafts
- Labels are printable ASCII English. Translations are in `phrases/`, with the same keys and placeholders
- After a data change: `npm run bundle` in labels, then `npm run labels` in web

## Web ([detail](ARCHITECTURE.md#24-readback-web))

- All reading is in the browser. No API route, no server action
- A new RPC server goes in `lib/networks.ts`. The security policy uses that list
- Each text is in English, Spanish and French in `lib/messages.ts`

## Known weak points, do not make them worse ([detail](ARCHITECTURE.md#12-hard-questions))

- Do not write "all values have a label": a hidden struct member has no count (E2)
- `omitted` can count list positions that the call does not have (E6)
- Do not hide the raw call after a network error. The apps do this now (B1)
- A failed token or label request must not look like a fact (B2)
- The sentence does not mark an unverified token or a different payer. The fields and cautions must stay (E3, E4)
- Labels are for a Wasm hash. Name the project only for a contract in the review: `labelSource()` in web. The permission list and the CLI have no caution yet (E5)
- Fee, memo and time limits are not in `TransactionView`. Do not say that the result is complete (E1)
- A change in core can break cli, labels and web. Run their tests too (B9)
- Do not connect `curatedTokens` to `tokens.json`: Stellar assets do not need it (O2)

## Stack and state ([detail](ARCHITECTURE.md#5-tech-stack))

- Node 22.18 or later to develop (core and cli run on 22.12), npm, ESM, strict TypeScript 6, Vitest 5, ESLint 10, Next.js 16, React 19, Playwright
- Version 0.1.0: not on npm, not deployed, no outside audit
