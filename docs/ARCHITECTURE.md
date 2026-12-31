# Readback: architecture

This file describes the four repos of Readback as the code is now, at version 0.1.0 (not released). For the product rules, see [PRD.md](PRD.md). For a short list, see [ARCHITECTURE_ESSENTIALS.md](ARCHITECTURE_ESSENTIALS.md). For the reasons, see [Decision.md](Decision.md). For the movement of user data, see [FLOW.md](FLOW.md).

"SEP" means the draft Stellar proposal "Contract Display Descriptors" at the commit in `SEP_COMMIT` ([`src/types.ts`](../src/types.ts)). "Label file" and "descriptor" mean the same thing.

## 1. System overview

Readback has one library and three users of that library. No part has a backend server or a database.

```mermaid
flowchart TB
  subgraph core["readback-core (npm name: stellar-readback)"]
    main["Main entry<br/>read, check, format, phrases"]
    rpcEntry["stellar-readback/rpc<br/>createRpcResolver"]
    rpcEntry --> main
  end
  cli["readback-cli<br/>init, check, show"]
  labels["readback-labels<br/>label files, reviews, phrases, tokens"]
  web["readback-web<br/>Check, Label editor, Learn"]
  server["Stellar RPC server"]

  cli --> main
  cli --> rpcEntry
  labels --> main
  labels --> rpcEntry
  web --> main
  web --> rpcEntry
  labels -. "bundle.json, copied with a script" .-> web
  rpcEntry -- "HTTPS, JSON-RPC" --> server
```

An arrow means "uses", except the dotted arrow, which is a copy of data.

| Repo | Package | Depends on | Published |
|---|---|---|---|
| [`readback-core`](https://github.com/stellar-readback/readback-core) | `stellar-readback` | No sibling | No |
| [`readback-cli`](https://github.com/stellar-readback/readback-cli) | `stellar-readback-cli`, command `readback` | core | No |
| [`readback-labels`](https://github.com/stellar-readback/readback-labels) | `stellar-readback-labels`, `private: true` | core | No |
| [`readback-web`](https://github.com/stellar-readback/readback-web) | `readback-web`, `private: true` | core, and a copy of the label data | No |

Rules for the direction:

- Core never imports a sibling repo.
- The CLI does not contain label files. A person gives a folder with `--descriptors`.
- The web app does not read `readback-labels` when it runs. It has a copy in `data/labels.json`.
- Each repo links to core with `file:../readback-core`, so the repos must be in one parent folder.

## 2. Components

### 2.1 `readback-core`

| File | Responsibility |
|---|---|
| [`src/index.ts`](../src/index.ts) | The public exports of the main entry |
| [`src/types.ts`](../src/types.ts) | Public types, `SEP_COMMIT`, `ReadbackError` |
| [`src/json.ts`](../src/json.ts) | A strict JSON parser. It rejects duplicate keys and more than 500 levels |
| [`src/descriptor.ts`](../src/descriptor.ts) | `parseDescriptor`, `validateDescriptor`, `validateStructure`. Compiles a function descriptor against the interface |
| [`src/spec.ts`](../src/spec.ts) | Reads the `contractspecv0` section of a Wasm file, indexes it, and follows one path step through the types |
| [`src/values.ts`](../src/values.ts) | Raw text of a value, following a path through values, the type check, and the facts about extreme numbers |
| [`src/sac.ts`](../src/sac.ts) | Proves a Stellar asset by its hash. Holds the four built-in rules |
| [`src/formats.ts`](../src/formats.ts) | Exact text for amounts, percentages, times and durations |
| [`src/phrases.ts`](../src/phrases.ts) | `PhrasePack`, the small `en` pack, `sentenceParts`, `toSentence` |
| [`src/read.ts`](../src/read.ts) | `readTransaction`, `readAuthPreimage`, `readInvocation`. Decides if a call is described |
| [`src/rpc.ts`](../src/rpc.ts) | The second entry point. Reads contracts, tokens and transactions from an RPC server |

The main entry makes no network request. Only `src/rpc.ts` does. `src/index.ts` does not export it.

These modules hold one part of the result each. `src/read.ts` puts the parts together:

| File | Model | Purpose |
|---|---|---|
| [`src/operations/`](../src/operations) | `ExplainedOperation` | Payment, new account, trustline, settings and merge. One file for each operation |
| [`src/conditions.ts`](../src/conditions.ts) | `TransactionConditions` | Fee, memo, time limits, ledger limits, sequence rules and extra signers |
| [`src/signers.ts`](../src/signers.ts) | `SignerKeyView` | The four types of signer key |
| [`src/delegates.ts`](../src/delegates.ts) | `DelegateView` | A tree of delegate accounts |
| [`src/gaps.ts`](../src/gaps.ts) | `LabelGaps` | The four counts of what labels do not show |
| [`src/sources.ts`](../src/sources.ts) | `SourceAnswer` | "Nothing found" and "failed" are different |

The other repos have scaffold files for planned work. See "Planned" in `docs/project_structure.md` of each repo.

### 2.2 `readback-cli`

| File | Responsibility |
|---|---|
| [`src/main.ts`](https://github.com/stellar-readback/readback-cli/blob/main/src/main.ts) | Reads the arguments, selects the command, sets the exit code |
| [`src/init.ts`](https://github.com/stellar-readback/readback-cli/blob/main/src/init.ts) | Makes a draft label file. Never sets `auth`, never overwrites a file |
| [`src/check.ts`](https://github.com/stellar-readback/readback-cli/blob/main/src/check.ts) | Checks files against the network, a Wasm file, or only the format (`--offline`) |
| [`src/show.ts`](https://github.com/stellar-readback/readback-cli/blob/main/src/show.ts) | Prints a transaction or one permission as text or JSON |
| [`src/arguments.ts`](https://github.com/stellar-readback/readback-cli/blob/main/src/arguments.ts) | Reads the options. Its messages never repeat an argument |
| [`src/secrets.ts`](https://github.com/stellar-readback/readback-cli/blob/main/src/secrets.ts) | Finds a secret key in the arguments. The rules are the same as in `lib/input.ts` of the web app |
| [`src/paths.ts`](https://github.com/stellar-readback/readback-cli/blob/main/src/paths.ts) | Decides if a message can repeat a path |
| [`src/network.ts`](https://github.com/stellar-readback/readback-cli/blob/main/src/network.ts) | The two networks and `--rpc-url` |
| [`src/files.ts`](https://github.com/stellar-readback/readback-cli/blob/main/src/files.ts) | Reads files, and finds `.json` files in folders |
| [`src/text.ts`](https://github.com/stellar-readback/readback-cli/blob/main/src/text.ts) | `clean` for untrusted text, `out`, `note`, `UsageError` |
| [`action.yml`](https://github.com/stellar-readback/readback-cli/blob/main/action.yml) | GitHub Action that runs `check` with the CLI from npm. It cannot work before the npm release |

Each command stops before it reads files or uses the network if one argument has a secret key. `show` also stops if the input is 64 hex characters without `--hash`. An error message does not repeat an incorrect argument. A path is the exception, but only if it cannot be a secret.

### 2.3 `readback-labels`

| Path | Contents |
|---|---|
| `descriptors/<wasm hash>.json` | One label file for one Wasm hash |
| `reviews/<wasm hash>.json` | The evidence and the status of that file |
| `specs/<wasm hash>.json` | The contract interface, as base64 XDR entries |
| `phrases/{en,es,fr}.json` | The phrase packs |
| [`tokens.json`](https://github.com/stellar-readback/readback-labels/blob/main/tokens.json) | 6 known mainnet tokens. All are Stellar assets |
| [`schema/`](https://github.com/stellar-readback/readback-labels/tree/main/schema) | JSON Schemas for the five kinds of file |
| [`scripts/check.ts`](https://github.com/stellar-readback/readback-labels/blob/main/scripts/check.ts) | Checks all files. `--online` also compares the interfaces with mainnet |
| [`scripts/bundle.ts`](https://github.com/stellar-readback/readback-labels/blob/main/scripts/bundle.ts) | Makes `dist/bundle.json` |
| [`scripts/data.ts`](https://github.com/stellar-readback/readback-labels/blob/main/scripts/data.ts) | File helpers and the types of the data |

There are 22 label files. All have the status `draft`. In 9 of them, some functions set `auth`.

### 2.4 `readback-web`

A Next.js app with three pages. The browser does all the reading. There is no API route and no server action.

| Path | Responsibility |
|---|---|
| [`app/page.tsx`](https://github.com/stellar-readback/readback-web/blob/main/app/page.tsx), [`app/editor/page.tsx`](https://github.com/stellar-readback/readback-web/blob/main/app/editor/page.tsx), [`app/learn/page.tsx`](https://github.com/stellar-readback/readback-web/blob/main/app/learn/page.tsx) | The pages Check, Label editor and Learn |
| [`components/Checker.tsx`](https://github.com/stellar-readback/readback-web/blob/main/components/Checker.tsx) | The input, the question about a hash, the examples, the focus |
| [`components/Result.tsx`](https://github.com/stellar-readback/readback-web/blob/main/components/Result.tsx), [`components/Call.tsx`](https://github.com/stellar-readback/readback-web/blob/main/components/Call.tsx) | The result: sentence, fields, gaps, permissions, raw call |
| [`components/Editor.tsx`](https://github.com/stellar-readback/readback-web/blob/main/components/Editor.tsx) | The label editor |
| [`components/Frame.tsx`](https://github.com/stellar-readback/readback-web/blob/main/components/Frame.tsx), [`components/Lessons.tsx`](https://github.com/stellar-readback/readback-web/blob/main/components/Lessons.tsx) | The page frame, and the Learn text |
| [`lib/input.ts`](https://github.com/stellar-readback/readback-web/blob/main/lib/input.ts) | `classifyInput`: finds what a person pasted, and finds secrets |
| [`lib/reader.ts`](https://github.com/stellar-readback/readback-web/blob/main/lib/reader.ts) | `readText` and `readExample`. Joins core, the resolver and the label data |
| [`lib/label-source.ts`](https://github.com/stellar-readback/readback-web/blob/main/lib/label-source.ts) | What the page can say about the source of the labels: this contract, or the same code in another contract |
| [`lib/present.ts`](https://github.com/stellar-readback/readback-web/blob/main/lib/present.ts) | Short addresses, translated values, and the list of what the reader must know (`gaps`) |
| [`lib/draft.ts`](https://github.com/stellar-readback/readback-web/blob/main/lib/draft.ts) | Editor logic and sample values for the live result |
| [`lib/labels.ts`](https://github.com/stellar-readback/readback-web/blob/main/lib/labels.ts), [`lib/examples.ts`](https://github.com/stellar-readback/readback-web/blob/main/lib/examples.ts) | Typed access to `data/labels.json` and `data/examples.json` |
| [`lib/messages.ts`](https://github.com/stellar-readback/readback-web/blob/main/lib/messages.ts) | All text of the page in three languages |
| [`lib/settings.ts`](https://github.com/stellar-readback/readback-web/blob/main/lib/settings.ts) | Language and network. These are the only things in browser storage |
| [`lib/networks.ts`](https://github.com/stellar-readback/readback-web/blob/main/lib/networks.ts) | The RPC servers. The security policy in [`next.config.ts`](https://github.com/stellar-readback/readback-web/blob/main/next.config.ts) uses this list |

## 3. Main interfaces

The caller gives core three things in a `ReadContext`. Thus core can work with an RPC server, with recorded data, or with the data of a wallet.

```ts
interface ReadContext {
  networkPassphrase: string;
  resolver: Resolver;
  descriptors: DescriptorSource;
}

interface Resolver {
  contract(id: string): Promise<ContractInfo>;
  token(id: string): Promise<TokenMetadata[]>; // zero or more sources for one token
}

interface DescriptorSource {
  find(wasmHash: string): Promise<string | null>; // the raw JSON text, or null
}

type ContractInfo =
  | { kind: "wasm"; wasmHash: string; spec: xdr.ScSpecEntry[] | null }
  | { kind: "stellar_asset"; asset: string } // "native" or "CODE:ISSUER"
  | { kind: "unresolved"; reason: ReasonCode };

interface TokenMetadata {
  decimals: number | null;
  symbol: string | null;
  source: "curated" | "contract";
}
```

`find` returns text and not an object, because core must see duplicate keys. The web app is an exception: its bundle has objects, so it makes text again with `JSON.stringify`. Duplicate keys must be found before the bundle. The label check does this.

Main entry, `stellar-readback`:

| Export | Purpose |
|---|---|
| `readTransaction(envelopeXdr, ctx)` | Gives a `TransactionView` |
| `readAuthPreimage(preimageXdr, ctx)` | Gives an `AuthEntryView` for one permission |
| `readInvocation(call, ctx)` | Gives an `InvocationView` for one call |
| `parseDescriptor(text)` | Checks the document. Does not check each function |
| `validateDescriptor(document, spec)` | Checks each function against the interface |
| `validateStructure(document)` | Checks what is possible without an interface |
| `toSentence(view, pack)`, `sentenceParts(view, pack)` | The sentence as text, or in parts for a user interface |
| `en`, type `PhrasePack` | The English pack with 5 intents |
| `formatAmount`, `formatPercent`, `formatTimestamp`, `formatDuration` | Exact formats |
| `specFromWasm(wasm)`, `wasmHash(wasm)` | The interface and the hash of a Wasm file |
| `assetContractId(asset, networkPassphrase)` | The contract ID of a Stellar asset |
| `SEP_COMMIT`, `ReadbackError`, and the types | See [data models](#4-data-models) |

Second entry, `stellar-readback/rpc`:

| Export | Purpose |
|---|---|
| `createRpcResolver(options)` | Makes a `Resolver`. Options: `rpcUrl`, `networkPassphrase`, `asOfLedger?`, `curatedTokens?`, `fetch?` |
| `findTransaction(options, hash)` | Finds a recent transaction by hash |
| `fetchWasm(options, hash)` | The code for a Wasm hash, or null |
| `rpcRequest(options, method, params)` | One JSON-RPC request with a limit of 15 seconds |
| Types `RpcOptions`, `CuratedToken`, `Lookup` | |

The CLI and the web app do not pass `curatedTokens` now. The web app uses `tokens.json` only to show the home domain of an issuer, and to mark an asset that has the code of a known token but a different issuer.

## 4. Data models

### 4.1 Descriptor (label file)

Source: [`src/types.ts`](../src/types.ts) and [`schema/descriptor.schema.json`](https://github.com/stellar-readback/readback-labels/blob/main/schema/descriptor.schema.json).

```ts
type PathStep = string | number;
type TokenRef = { self: true } | { path: PathStep[] };
type FormatName = "amount" | "timestamp" | "duration" | "percent" | "bool" | "enum";

interface FieldDescriptor {
  path: PathStep[];                // the first step is the name of an input
  label: string;
  format?: FormatName;             // no format: the raw value
  token?: TokenRef;                // only for "amount"
  decimals?: number;               // only for "percent", 0 to 38
  true?: string;                   // only for "bool"
  false?: string;                  // only for "bool"
  values?: Record<string, string>; // only for "enum"
}

interface FunctionDescriptor {
  intent: string;
  auth?: PathStep[];
  fields?: FieldDescriptor[];
}

interface DescriptorDocument {
  version: 1;
  wasm_hashes: string[]; // 64 lowercase hex characters each
  functions: Record<string, FunctionDescriptor>;
  [key: string]: unknown;
}
```

- `intent`, labels and words are printable ASCII.
- An unknown key at the top level is ignored. An unknown key in a function or a field makes that function invalid.
- A format needs its own keys and permits no key of another format.
- A descriptor names no contract ID and no network.
- `readback-labels` adds one rule: one file for each Wasm hash.

### 4.2 Review

Source: [`schema/review.schema.json`](https://github.com/stellar-readback/readback-labels/blob/main/schema/review.schema.json). All keys are required.

| Key | Type |
|---|---|
| `wasm_hash` | 64 lowercase hex characters |
| `name` | text |
| `network` | `"mainnet"` or `"testnet"` |
| `contracts` | list of contract IDs, one or more |
| `status` | `"draft"` or `"reviewed"` |
| `reviewers` | list of names. It must not be empty when the status is `reviewed` |
| `date` | `YYYY-MM-DD` |
| `source.url` | `https://` link or null |
| `source.evidence` | `kind`, `url` (or null) and `note` |
| `spec_check` | `result` (only `"pass"`) and `method` |
| `auth_notes` | for each function that sets `auth`, what the source code shows |
| `no_auth_note` | text or null |
| `notes` | list of text |

`source.evidence.kind` is `attestation`, `listed_by_project`, `reproduced_build`, `not_proven` or `no_public_source`. With the last two, the check refuses `auth`. With `reproduced_build`, `source.evidence.build` has the commit, the versions, the commands and the hash of the result ([D30](Decision.md#d30-a-repeated-build-is-evidence-for-auth)).

### 4.3 Phrase pack

Source: [`src/phrases.ts`](../src/phrases.ts) and [`schema/phrases.schema.json`](https://github.com/stellar-readback/readback-labels/blob/main/schema/phrases.schema.json).

```ts
interface PhrasePack {
  locale: string;
  name: string;
  reviewed: boolean;
  intents: Record<string, { title: string; sentence?: string; more?: string }>; // key: the English intent
  labels: Record<string, string>;                                // key: the English label
  reasons: Record<ReasonCode, string>;
}
```

A sentence has placeholders with the English label: `Swap {You pay} for at least {Min. received}`. If a placeholder has no field, the result is the title. If the pack does not have the intent, the result is the English intent.

The packs in `readback-labels` have 24 intents, 70 labels and 17 reasons each. All have `reviewed: false`. The check demands the same keys and placeholders in each language. It also demands that the intents of core `en` are the same in `phrases/en.json`.

### 4.4 Token list, spec file and bundle

```ts
// tokens.json
interface TokenList { network: string; tokens: Token[] } // the schema permits only "mainnet"
interface Token {
  contract: string;
  symbol: string;
  decimals: number;
  asset?: string;       // if set, it must hash to `contract`
  home_domain?: string;
  source: string;       // https:// link
}

// specs/<wasm hash>.json
interface Spec { wasm_hash: string; entries: string[] } // base64 XDR of each ScSpecEntry
```

`dist/bundle.json` has this form. The web app stores it as `data/labels.json`:

```text
{
  version: 1,
  labels:  { [wasmHash]: { descriptor, review, spec: string[] } },
  phrases: { [locale]: PhrasePack },
  tokens:  Token[]
}
```

### 4.5 Views

Source: [`src/types.ts`](../src/types.ts). `readback show --json` prints a `TransactionView` or an `AuthEntryView`.

```ts
interface Line {
  label: string;
  value: string;
  unverified?: boolean; // the token contract gave its own name or scale
  unscaled?: boolean;   // the scale is not known, so the amount is a raw integer
  tokenFailed?: boolean;   // the scale is not known, because the request failed
  tokenContract?: string;  // the contract ID of the token of an amount
  extreme?: "zero" | "largest"; // the amount is 0, or the largest number of its type
}

type InvocationView = {
  contract: string;
  functionName: string;
  raw: Line[];
  assetLabel?: string; // "XLM" or "CODE:ISSUER", only when the hash is correct
} & (
  | {
      described: true; intent: string; fields: Line[]; omitted: number;
      unshownItems?: number; unshownMembers?: number; outsideFields?: number;
      authAddress?: string; // the address at the `auth` path of the rule
    }
  | { described: false; reason: ReasonCode; reasonText: string }
);

interface CreationView { kind: "creation"; raw: Line[] }
interface AuthNodeView { invocation: InvocationView | CreationView; children: AuthNodeView[] }

interface AuthEntryView {
  credentials: "source_account" | "address" | "address_v2" | "address_with_delegates" | "legacy_preimage" | "unknown";
  authorizer: string | null;
  expirationLedger: number | null;
  addressNotSigned: boolean; // true for the old type of permission
  delegates?: DelegateView[];
  root: AuthNodeView;
}

interface OperationView {
  index: number;
  type: string; // the XDR name, for example "payment"
  source: string | null;
  invocation?: InvocationView;
  explanation?: ExplainedOperation; // for five classic operations
  auth: AuthEntryView[];
  note?: string; // for an operation that Readback does not explain
  unexplainedReason?: "unknown_value"; // Readback knows the type, but not a value in it
  raw?: Line[];  // the contents of an operation that is not a contract call
}

interface TransactionView {
  source: string;
  feeSource?: string;
  conditions: TransactionConditions; // src/conditions.ts
  operations: OperationView[];
}
```

- `omitted` counts the parameters that no field uses, plus the fields that point outside a list.
- `unshownItems` counts items of a list when a label shows some items of it.
- `unshownMembers` counts the other members of a struct or a tuple when a label shows one member.
- `outsideFields` is the part of `omitted` for fields that point outside a list. `omitted` minus `outsideFields` is the number of parameters with no label.

### 4.6 Web result

Source: [`lib/reader.ts`](https://github.com/stellar-readback/readback-web/blob/main/lib/reader.ts) and [`lib/input.ts`](https://github.com/stellar-readback/readback-web/blob/main/lib/input.ts).

```ts
type InputKind = "transaction" | "auth_preimage" | "hash" | "secret" | "empty" | "too_long" | "unknown";

type Problem =
  | Exclude<InputKind, "transaction" | "auth_preimage">
  | "not_found" | "network" | "wrong_network" | "unreadable";

interface Reading {
  transaction?: TransactionView;
  entry?: AuthEntryView;
  past?: { successful: boolean; ledger: number }; // for a transaction that already ran
  sources: Map<string, Review>;                   // the review of each contract with a label file
}

type Outcome = { ok: true; reading: Reading } | { ok: false; problem: Problem };
```

The problem `hash` is a question, not an error. The page asks if the text is a transaction hash. `readText` sends it only when `sendHash` is true.

## 5. Tech stack

The table gives the range in `package.json` and the version in `package-lock.json`.

| Tool | Range | Locked | Used in |
|---|---|---|---|
| Node.js | `>=22.12.0` to use core and cli, `>=22.18.0` for labels and web | CI uses 22 | All. To develop in any repo: 22.18 or later |
| `@stellar/stellar-sdk` | `^17.5.0` | 17.5.0 | All |
| `@noble/hashes` | `^2.0.0` | 2.5.1 | core |
| `ajv` | `^8.21.0` | 8.21.0 | labels |
| `next` | `^16.5.3` | 16.5.3 | web |
| `react`, `react-dom` | `^19.3.1` | 19.3.1 | web |
| `@fontsource/b612`, `@fontsource/b612-mono` | `^6.0.0` | See the lock file | web |
| `typescript` | `~6.0.0` | 6.0.3 | All |
| `vitest` | `^5.1.2` | 5.1.2 | All |
| `eslint` | `^10.17.0` | 10.17.0 | All |
| `typescript-eslint` | `^8.79.0` | 8.79.0 | All |
| `@playwright/test` | `^1.66.1` | 1.66.1 | web |
| `@axe-core/playwright` | `^4.10.0` | 4.14.1 | web |

All packages are ES modules with strict TypeScript. The package manager is npm. The CLI reads its arguments with `node:util`. The web app uses plain CSS in `app/globals.css`, with no style library.

## 6. How core decides

For one contract call, `src/read.ts` does these steps. The first step that fails gives the reason.

1. Resolve the contract: a Wasm hash, a Stellar asset, or not found.
2. For a Stellar asset: check that the asset hashes to the contract ID, then use a built-in rule.
3. For a Wasm: find the label file, check the document, check that it lists the hash, and find the function.
4. Check the function descriptor against the interface.
5. For a permission: check that the rule sets `auth`.
6. Compare the arguments with the paths and types.
7. For a permission: check that the address at `auth` is the authorizer.
8. Format each field. For example, a token with two scales, an incorrect symbol or an unlisted number stops here.

If all steps pass, the view has `described: true`. If not, core makes a raw view and uses nothing from the label file.

- Raw lines of the host call use the parameter names of the interface. Raw lines of a permission use `arg 0`, `arg 1`, because a contract can ask for approval of different arguments than its own.
- In an old type of permission (`address`), if the root call is not described, core shows the full entry raw.
- `readAuthPreimage` never describes an old preimage, because it does not name the account.
- The signed data is the same for "address V2" and "address with delegates". `readAuthPreimage` gives `address_v2` for both.
- One read asks for each contract, document and token only one time.

## 7. Trust boundaries and network data

| Input | Treated as | Protection |
|---|---|---|
| Pasted text | Untrusted and possibly secret | Decoded on the computer of the person. Error messages for a transaction do not repeat it |
| Label file | A statement by its author | Strict parser, check against the interface, ASCII only, raw call always available |
| Contract interface | Data from the contract | Used only to check paths and to name raw values |
| Token name and scale | Untrusted | The field and the sentence have a mark. Two different scales stop the explanation. ASCII only, cut at 32 characters |
| Stellar asset name | A claim | Must hash to the contract ID |
| RPC server | The source of ledger data | **Not proven.** Core checks that the returned Wasm has the requested hash. A false server can give a false contract state |
| Phrase pack | Data from the caller | A value cannot add a placeholder. The CLI prints it through `clean()` |

What goes to the RPC server:

| Method | Data | When |
|---|---|---|
| `getLedgerEntries` | Ledger keys with a contract ID or a Wasm hash | To resolve a contract and get its code |
| `simulateTransaction` | A new transaction that core makes. It calls `decimals` or `symbol` of a token, with a source account of zeros | For the token of an amount, if it is not a Stellar asset |
| `getTransaction` | A transaction hash | Only after the person says that the text is a hash |

- The pasted transaction, its accounts and its amounts do not go to the server. One type of argument does: a contract address that a label file names as a token. Tests in core, the CLI and the web app check the requests.
- The server also sees the internet address of the person.
- Web: the content security policy permits connections only to the site and to the servers in `lib/networks.ts`. The policy permits inline scripts and styles.
- CLI: `--rpc-url` accepts `http` and `https`.
- The built-in examples use no network.

## 8. Errors and reason codes

There are two kinds of failure.

**Core cannot read the input.** It throws `ReadbackError` with a `code`:

| Code | Cause |
|---|---|
| `empty_input` | There is no text |
| `bad_xdr` | The text is not complete base64 XDR |
| `unsupported_preimage` | The preimage is not a contract permission |
| `wrong_network` | The permission is for a different network |
| `bad_hash` | The text is not 64 hex characters |
| `rpc_error` | The server gave no usable answer |

**Core can read the call but cannot explain it.** It gives `described: false` with a `ReasonCode`:

| Reason | Cause |
|---|---|
| `no_descriptor` | No label file for this hash, no entry for this function, or the source of the label files failed |
| `invalid_descriptor` | The document or the function descriptor has an error |
| `contract_unresolved` | The contract or its code hash was not found, or the resolver failed |
| `state_changed_since` | The ledger entry of the contract was written in a later ledger than the transaction. The code can be the same: see [B4](#121-what-would-break) |
| `spec_missing` | The Wasm has no readable interface |
| `argument_mismatch` | The values do not fit the paths or types |
| `decimals_disagree` | Two sources give different scales for one token |
| `bad_symbol` | The token name has characters that are not permitted |
| `bad_timestamp` | The time is not a possible date |
| `enum_unlisted` | The number has no word in the label file |
| `asset_mismatch` | The asset does not hash to the contract ID. A wrong network gives the same result |
| `sac_function_not_covered` | No built-in rule for this function of a Stellar asset |
| `no_auth_path` | The rule does not set `auth`, so it cannot explain a permission |
| `not_authorizer` | The address at `auth` is not the account that gives permission |
| `legacy_root_not_described` | An old permission whose root call is not explained |
| `legacy_preimage` | An old permission that does not name the account |
| `unsupported_credentials` | An unknown type of permission |

Network errors need care. Core catches an error from the resolver and gives `contract_unresolved`, because it does not know the cause. The CLI and the web app wrap the resolver, record the error, and show a network error in place of the result. They do this for `contract` only. If a token request fails, core shows raw units. If `DescriptorSource.find` fails, core gives `no_descriptor`. In both cases, no error reaches the reader.

| App | Result of a failure |
|---|---|
| CLI | Exit code 1 for a failed check, 2 for incorrect use or a network error. No stack trace |
| Web | One `Problem`, with a text in each language |

## 9. Testing

| Repo | Unit | Integration | Browser |
|---|---|---|---|
| core | Each rule, by section of the SEP | The 23 public test cases of the draft standard ([notice](../tests/fixtures/NOTICE.md)) | |
| cli | Commands and exit codes. They run `dist/main.js`, so build first | `init`, `check` and `show` with a local fake RPC server | |
| labels | The check script finds each type of error | Core describes a sample call of each function in each language | |
| web | Input kinds, cautions, source rules | Examples, label copy, messages in each language | Playwright: desktop, 320 px and dark, all in Chromium |

- Vitest and Playwright run with no live network.
- `readback-cli` and `readback-web` tests import helpers from `readback-core/tests/helpers`. A change there can break their tests.
- The web test that compares `data/labels.json` with the bundle is skipped if `readback-labels/dist/bundle.json` is not there.
- Not covered: Firefox, WebKit, screen readers, and label files with real mainnet transactions.

## 10. Build and CI

| Repo | `npm run build` | Other scripts |
|---|---|---|
| core | `tsc` to `dist/` | |
| cli | `tsc` to `dist/` | |
| labels | `dist/bundle.json` | `npm run check`, `npm run bundle` |
| web | `next build` | `npm run labels`, `npm run examples`, `npm run test:e2e` |

All repos have `typecheck`, `lint`, `test:unit`, `test:integration` and `test`.

Each repo has one workflow, [`.github/workflows/ci.yml`](../.github/workflows/ci.yml). It runs on a pull request and on a push to `main`:

1. Check out the repo. For cli, labels and web, also check out `readback-core` from the same GitHub owner into a sibling folder, and build it.
2. Run `npm ci`, `build`, `typecheck`, `lint` and the tests.
3. labels: also run `npm run check`, without `--online`.
4. web: also install Chromium and run the browser tests.

The workflow uses the newest `main` of the other repos, not a fixed version. If a sibling has an open pull request from a branch with the same name, the workflow uses that branch. The CI of core also runs the tests of the siblings.

To update the labels in the web app: run `npm run bundle` in `readback-labels`, then `npm run labels` in `readback-web`, then commit the changed `data/labels.json`.

## 11. Release state

| Item | State on 30 December 2026 |
|---|---|
| Version | 0.1.0 in all four repos, not released. There are no tags |
| npm | Not published |
| Web page | Not deployed. The repo has no deployment configuration |
| CI on GitHub | Set up. No run is complete yet |
| Label files | 14 drafts. No person has reviewed one |
| Translations | Not reviewed |
| Outside audit | None |

Before core and the CLI can go to npm, the CLI must change its dependency from `file:../readback-core` to a version number.

## 12. Hard questions

This section lists what is weak in the design now. We attacked the code on 30 December 2026 with made-up data and a fake RPC server. No test used the live network.

- **Confirmed**: we ran it and saw this result.
- **Read in code**: we only read the code.
- **Not tested**: a risk that we did not check.

In the evidence, `core/`, `cli/`, `labels/` and `web/` are the four repos. Each table starts with the most severe item. For the effect on a user, see [PRD.md](PRD.md#10-hard-questions).

### 12.1 What would break

| ID | Severity | What breaks | Evidence | Proposed action |
|---|---|---|---|---|
| B1 | Solved | **One failed contract request removes the full result.** The CLI stops with exit code 2 and prints no call. The web app gives the problem `network`. The raw values were in the pasted text, so they need no network | Confirmed. `cli/src/show.ts`, `web/lib/reader.ts` | Done. Both apps show the raw call and the network error together. The CLI still ends with exit code 2 |
| B2 | Solved | **Some errors look like facts.** If the token request fails, the amount is a raw number, the exit code is 0 and there is no error. If the label source fails, the reason is `no_descriptor` | Confirmed. `core/src/read.ts` (`token`, `document`) | Done. The reason `descriptor_source_failed` and the mark `tokenFailed` name the failure (`core/src/sources.ts`). Also when only the request for the scale fails |
| B3 | High, for a release | **The CLI does not start when it comes from its npm package.** The package keeps `file:../readback-core`, so Node.js cannot find `stellar-readback` | Confirmed with `npm pack` and a clean install. `cli/package.json` | Publish core first. Then use a version number, and test the packed file in CI |
| B16 | Solved | **The CLI could repeat a secret key.** An error message repeated the text of an incorrect argument. A CI log can keep it | Tests with made-up keys in each place: `cli/tests/unit/secrets.test.ts` | Done. The CLI looks for a key in all arguments before it does anything (`cli/src/secrets.ts`). A message repeats a path only if it cannot be a secret (`cli/src/paths.ts`). A key inside a label file is [CLI-26](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| B4 | Solved | **An old transaction loses its explanation too often.** Core compares the ledger of the full contract entry. A contract that only writes its own stored data also counts as "changed". The text then says that the contract changed | Confirmed with a fake server. The number of real contracts with this problem is not tested. `core/src/rpc.ts` (`changedSince`) | Done. The text says that the data changed, and that the code may have changed too. The rule is as strict as before, because core cannot see which part changed |
| B5 | Solved | **A server for the wrong network gives no error.** With `--rpc-url` for testnet and the default network, a correct asset gives `asset_mismatch`. The reader can think that the asset is false. A label file is used with no caution | Confirmed. `cli/src/network.ts`. No code calls `getNetwork` | Done. The CLI calls `fetchNetworkPassphrase` for each `--rpc-url`, and stops if the network is different |
| B6 | Medium | **An upgrade removes the explanation.** A label file fits one Wasm hash. The web app also needs a new build to get a new file | Read in code. `core/src/read.ts`, `web/lib/labels.ts` | Run `npm run check -- --online` on a schedule. It already warns about an upgrade |
| B7 | Solved | **Core does not check the code that the server gives.** The Wasm can have a different hash than the requested hash. The check would find a broken server. It would not stop a false server, which can also give a false hash for the contract | Confirmed. `core/src/rpc.ts` (`fetchWasm`) | Done. `fetchWasm` compares the hash. The server is still a source of facts: it can also give a false hash for the contract |
| B8 | Solved | **Many requests, one after the other.** A permission with 200 different contracts made 202 requests. Each one can wait 15 seconds. There is no retry, no limit and no cancel button. One refused request then gives B1 | Requests: confirmed. Limits of real servers: not tested. `core/src/read.ts`, `core/src/rpc.ts` | Done in core (`CORE-18`): `createRpcResolver.contracts` batches `getLedgerEntries` (up to 200 keys per request), `readTransaction`/`readAuthPreimage` enforce `maxContracts` (default 200, returning `too_many_contracts`), and `AbortSignal` cancels in-flight reading. Web cancel UI is [WEB-21](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| B9 | Solved | **One change in core can break three repos.** The CI of cli, labels and web uses the newest `main` of core. Tests in cli and web also import `core/tests/helpers`. The CI of core does not see the damage | Read in code. `.github/workflows/ci.yml` in each repo | Done (`CORE-19`): `readback-core` CI checks out and tests `readback-cli`, `readback-labels`, and `readback-web` in a `siblings` job with `contents: read` |
| B10 | Documented | **The draft standard changes.** Core follows one commit. A change can touch the parser, 14 label files, the schemas, the editor and the views | Read in code. `SEP_COMMIT` in `core/src/types.ts` | Upgrade procedure documented in [section 13](#13-upgrading-to-a-new-version-of-the-draft-standard) (`CORE-24`). Do not promise a stable format before the standard is final |
| B11 | Low | **The label copy in the web app can become old.** The test for this is skipped in CI. The two files are the same now | Confirmed with a new bundle. `web/tests/integration/labels.test.ts` | Make the bundle in the web CI |
| B12 | Solved | **A new network protocol can make a good transaction unreadable.** The SDK decodes the text. An unknown form probably gives `bad_xdr`, which says that the text is not complete | Not tested. `core/src/read.ts` (`decode`) | Done. The message says that a part can be missing, or that this version is too old |
| B13 | Solved | **The SDK fixes `axios` at exactly 1.20.0.** Core does not use it for requests, but each user installs it. We cannot update it alone | Read in code. `package-lock.json` | Done. `.github/dependabot.yml` watches weekly npm updates (including `@stellar/stellar-sdk`) and GitHub Actions updates (D27) |
| B14 | Solved | **A phrase pack with no title stops the CLI** in the middle of the output, with "Unexpected error" | Confirmed. `cli/src/show.ts` (`readPack`) | Done. The CLI checks the form of the pack (`cli/src/phrase-pack.ts`) |
| B15 | Solved | **A very long text can stop the page for some seconds.** One million letters "S" took 4.3 seconds in the secret check. 5 MB of normal base64 took 0.05 seconds | Confirmed. `web/lib/input.ts` | Done. The page refuses a text that is too long before it looks for a secret |

### 12.2 Edge cases we miss

| ID | Severity | Case | Evidence | Proposed action |
|---|---|---|---|---|
| E1 | Solved | **Fee, memo and time limits.** Two transactions that differ only in one of these give the same result. This includes the fee of a fee-bump transaction, where the fee is the only thing that the payer decides | Confirmed. `core/src/read.ts` (`readTransaction`) | Done. `TransactionView.conditions` has them (`core/src/conditions.ts`), and both apps show them |
| E2 | Solved | **A hidden member of a struct or a tuple.** If a label shows the amount and not the receiver, `omitted` is 0 and `unshownItems` is not set. The web page then says that it found a label for each value | Confirmed. `core/src/values.ts` (`unshownItems`), `web/lib/present.ts` | Done. `unshownMembers` counts them (`core/src/gaps.ts`), and both apps give a caution |
| E3 | Partly solved | **The sentence does not say whose money it is.** "Swap 100 XLM for at least 24 USDC" is the same when the account in the call is not the account of the transaction. The same is true for the sender of a transfer. The fields show the account, but there is no caution | Confirmed. `labels/phrases/en.json`, `web/lib/present.ts` | Partly solved. `authAddress` gives the payer, and both apps give a caution when it is not the source. There is no caution about the receiver, because no label says which field is the receiver |
| E4 | Solved | **An unverified token looks normal in the sentence.** The mark is only below it. The name can have words and spaces, so a token can add words to the sentence. The contract ID of the token is only in the raw call | Confirmed. `core/src/phrases.ts`, `core/src/read.ts` (`amount`) | Done. The sentence has the mark and the short contract ID. The full ID is in `tokenContract`. A name can still have spaces, because the standard permits them |
| E5 | Solved | **The same code in a different contract.** The standard connects a label file to the code. Another contract with the same code gets the same labels, but its settings and its owner can be different | Confirmed. `core/src/read.ts` (`ruleFor`) | Done. The web page and the CLI name the project only for a contract in the review file, and give a caution for each other contract |
| E6 | Solved | **A false count.** A label file for a lending pool has fields for 8 actions. For a call with 1 action, `omitted` is 14, and the web page says "14 values have no label". All values had a label. False cautions teach people to ignore cautions | Confirmed. `core/src/read.ts` (`describe`). The standard demands this count | Done. `outsideFields` gives the number of these fields, and the apps do not count them as values |
| E7 | Solved | **"Add trustline" does not name the asset.** The sentence is "Let … hold this asset". On the web page, the asset is only in the closed raw call | Confirmed. `web/components/Call.tsx` (`Strip`) | Done. The sentence and the fields name the asset |
| E8 | Solved | **No network name in the web result.** If the person changes the network, the old result stays on the page | Confirmed. `web/components/Checker.tsx`, `web/components/Result.tsx` | Done. The result shows the network, and a change of the network removes the result |
| E9 | Partly solved | **Extreme values have no caution.** Examples: a minimum of 0 in a swap, the largest possible allowance as a number of 39 digits, a time limit in 1970, an end date as a ledger number | Confirmed. `core/src/formats.ts`, `web/lib/present.ts` | Partly solved. `Line.extreme` says that an amount is 0 or the largest number. Both apps say so, and also when a time is in the past. An end ledger has no fact yet ([WEB-23](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers)) |
| E10 | Solved | **Different actions have one title.** 16 of 24 intents have no sentence. To borrow and to supply both give "Use a lending pool" | Read in code. `labels/phrases/en.json` | Done. Each of the 16 intents has a sentence in three languages. No person has reviewed the sentences |
| E11 | Solved | **"Draft" is missing for some calls.** The web page shows it for the main call, but not in the permission list. The CLI never shows it | Web: confirmed. CLI: read in code. `web/components/Call.tsx` (`Node`), `cli/src/show.ts` | Done. Each described call shows it, also in the permission list and in the CLI |
| E12 | Solved | **Delegate accounts are not in the result.** Core reads the main account of `address_with_delegates` and drops the list of delegates | Confirmed. `core/src/read.ts` (`entry`) | Done. `AuthEntryView.delegates` has the tree, and both apps show it |
| E13 | Solved | **Known names are only 6.** The caution for "same name, different issuer" works only for the codes in `tokens.json` | Read in code. `web/lib/labels.ts` (`sameCode`) | Done. If the issuer is not in the list, the sentence shows it in a short form |
| E14 | Solved | **Two fields with the same label.** The check accepts them. The sentence uses the first one | Confirmed. `core/src/phrases.ts` (`sentenceParts`) | Done. `npm run check` of labels refuses equal labels in one function |
| E15 | Low | **Types that a label cannot reach:** an optional amount, a 256-bit amount, a value in a map, and a value in an enum with data | Confirmed. `core/src/spec.ts`, `core/src/descriptor.ts` | Report this to the authors of the standard |
| E16 | Low | **`transfer_from` of a Stellar asset** is always raw, because the standard has four built-in rules | Confirmed. `core/src/sac.ts` | Report this to the authors of the standard |
| E17 | Low | **The CLI takes the transaction only as an argument.** It stays in the history of the terminal. A large transaction can be too long for one argument | Not tested. `cli/src/main.ts` | Read from standard input too |
| E18 | Low | **The contract changes after the reading.** RPC gives the current state. Also, for a change in the same ledger as an old transaction, the order is not known | Read in code. `core/src/rpc.ts` | Keep as a known limit |
| E19 | Low | **A contract whose data is archived.** It possibly gives `contract_unresolved`, which sounds like "it does not exist" | Not tested. `core/src/rpc.ts` | Test it, then correct the text |
| E20 | Solved | **The old V0 form has no test.** It gives the same view as V1 | Confirmed. `core/src/read.ts` | Done. A test reads a V0 transaction |

We also tried these cases, and the code was correct:

- 100 operations took 4 ms. The SDK permits no more.
- 400 levels of permissions took 6 ms. A list with 100,000 items took 0.13 seconds. A label file with 20,000 fields took 0.14 seconds. We did not test how a browser shows such results.
- In each language, no two intents have the same sentence or title.
- Blocked browser storage: the app catches the error and keeps the choice for this visit (read in code).

### 12.3 What is overengineered

| ID | Part | Verdict | Why | Cost of the change |
|---|---|---|---|---|
| O1 | Four repos | **Keep, by decision of the project owner** | One product has 4 CI files, 3 `file:` links, a manual data copy and tests that import from a sibling. A merge of core, CLI and web would be simpler. But the project owner wants separate repos, so that each part has its own scope, issues and contributors. Do not propose a merge again without a new reason | We accept the cost, and we decrease it with the actions of B3, B9 and B11 |
| O2 | `curatedTokens` in core | **Delay** | No app uses it. All 6 entries of `tokens.json` are Stellar assets. Core proves those by hash and never asks for their token data, so the list would change nothing | None. Connect it when the list has the first other token |
| O3 | `tokens.json` | **Simplify** | The web app needs only the asset and the home domain. `decimals` is not used | Small: change the schema and 6 entries |
| O4 | Two English phrase packs | **Solved in core** | Core `en` has 4 built-in SAC intents (`CORE-23` removed "Swap tokens"). CLI full English pack is [CLI-16](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) | Small |
| O5 | Interfaces in `data/labels.json` | **Simplify** | They are 155 KB of 224 KB. The Check page needs them only for one example. The full file is 55 KB after compression | Small: put the interfaces in a file for the editor only |
| O6 | Descriptor schema and parser | **Simplify** | The JSON Schema and `parseDescriptor` hold the same rules two times. They can become different | Small: keep the schema for editors, and test that both give the same answer |
| O7 | All browser tests in three modes | **Simplify** | Each test runs in desktop, 320 px and dark. Dark mode cannot change the logic. Firefox and WebKit have no test | Small: run only the access tests in all modes, and use the time for a second browser |
| O8 | Label editor and Learn page | **Delay** new functions | The editor does the same work as `init` and `check` of the CLI. No person outside the project has used it. The main page has more important gaps | None |
| O9 | `percent`, `duration` and `bool` formats | **Keep** | None of the 14 label files uses them, but the standard demands them. They are a few lines | |

These parts look too large, but they are not:

| ID | Part | Why we keep it |
|---|---|---|
| O10 | The JSON parser in core | `JSON.parse` accepts a duplicate key without an error. Two apps could then show different text for one file. It is 150 lines |
| O11 | Three files for each contract | They have different owners. The descriptor has the exact form of the standard. The review is the evidence of a person. The interface permits a check with no network |
| O12 | 17 reason codes | Each one tells a wallet something different. B2 needs one more |
| O13 | All types of permission, also delegates and the old type | A wallet can receive each type. Without the code, Readback would show a wrong account or nothing |
| O14 | The question before a hash is sent | It is one more click. It prevents the loss of a private key |

## 13. Upgrading to a new version of the draft standard

Readback follows one pinned commit of the draft Stellar standard ("Contract Display Descriptors"), recorded in `SEP_COMMIT` in `src/types.ts`. Changing `SEP_COMMIT` requires human approval (`CORE-F7`). When the upstream draft changes, follow these steps in order across the four repos:

1. **Diff the draft against `SEP_COMMIT`:** Compare the new upstream commit against `SEP_COMMIT` in `src/types.ts` (specification text, JSON schema, and conformance test fixtures). List every changed rule: descriptor schema keys, path syntax, value formats, built-in Stellar asset rules, authorization checks, reason codes, and gap counts.
2. **Update `readback-core` first:**
   - Replace `tests/fixtures/public-cases/` with the new upstream conformance fixtures (human-approved under `CORE-F1`) and run `npm run test:integration` so `tests/integration/conformance.test.ts` exposes every behavioral drift.
   - Update `SEP_COMMIT` (`src/types.ts`), parser and structural validation (`src/descriptor.ts`), path/type checks (`src/spec.ts`, `src/values.ts`, `src/gaps.ts`), formatting (`src/formats.ts`), built-in rules (`src/sac.ts`), evaluation (`src/read.ts`), and English reasons/intents (`src/phrases.ts`).
   - Run `npm run build && npm run typecheck && npm run lint && npm test && npm run test:package`.
3. **Update `readback-labels`:**
   - Update `schema/descriptor.schema.json` (human-approved under `LABELS-F9`) and verify `tests/unit/schema.test.ts` confirms exact parity with `parseDescriptor` and `validateStructure`.
   - Migrate affected `descriptors/*.json` files to the new format. If the draft bumps `version` (for example `version: 2`), keep old-version files rejected or migrated atomically — never silently accept an ambiguous field. Note any migrated files in `reviews/*.json` and reset `status` to `"draft"` if semantics changed so a human reviewer re-checks them.
   - Sync `phrases/{en,es,fr}.json` with any new or changed `ReasonCode` or built-in intent in core.
   - Run `npm run check && npm run build && npm run typecheck && npm run lint && npm test` (including `recordings.test.ts`).
4. **Update `readback-cli` and `readback-web`:**
   - In `readback-cli`: update `init` / `check` / `read` formatting and any bundled phrase pack or new `ReasonCode` handling.
   - In `readback-web`: update `components/Editor.tsx` and `lib/draft.ts` if descriptor fields or formats changed, run `npm run labels` to regenerate `data/labels.json` and `data/interfaces.json`, and run `npm run build && npm run typecheck && npm run lint && npm test && npm run test:e2e`.
5. **What happens to existing label files:** Files authored against an older draft version fail `parseDescriptor` / `validateDescriptor` closed (returning raw calls with `invalid_descriptor`) rather than guessing. Until the standard is final, version `0.1.x` does not guarantee backward compatibility across draft commits.
