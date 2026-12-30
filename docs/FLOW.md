# Readback: how data moves

This file shows how the data of a user moves through the four repos: to other computers, through the permission checks, and through the state of the web page. It describes the code at version 0.1.0. For the parts and their interfaces, see [ARCHITECTURE.md](ARCHITECTURE.md).

- [What leaves the computer](#1-what-leaves-the-computer)
- [Web: from the pasted text to the result](#2-web-from-the-pasted-text-to-the-result)
- [Web: state](#3-web-state)
- [CLI](#4-cli)
- [Label data](#5-label-data)
- [Auth](#6-auth)

## 1. What leaves the computer

Readback has no backend and no database. The only outside party during a reading is the Stellar RPC server.

| Data | To whom | When | Method |
|---|---|---|---|
| ID of each contract in the call and in its permissions | RPC server | A transaction or a permission is read | `getLedgerEntries` |
| Wasm hash of a contract | RPC server | The contract has a Wasm, and its interface is not in memory. Also `readback check` without `--offline` or `--wasm` | `getLedgerEntries` |
| Contract ID and tag of the contract that holds the code | RPC server | The contract points to another contract for its code (CAP-85) | `getLedgerEntries` |
| Contract ID of a token | RPC server | An amount uses a token | `getLedgerEntries` |
| A **new** transaction that core makes. It calls `decimals` or `symbol` of a token, with an account of zeros. It has no data of the person except the token ID | RPC server | The token is not a Stellar asset | `simulateTransaction` |
| Transaction hash | RPC server | Web: the person clicked "yes" to the question. CLI: `--hash` | `getTransaction` |
| Contract ID that the person typed | RPC server | Label editor, or `readback init --contract` | `getLedgerEntries` |
| Internet address, and the usual browser headers | RPC server, and the server of the web page | Each request | HTTPS. With `--rpc-url`, the CLI also permits `http` |
| A normal page request, with no pasted text | Server of the web page | A page opens | `GET` |
| A click on the link to the source code | The site in the review file, for example GitHub | The person clicks. The page sends no referrer | `GET` |

These never leave the computer:

- the pasted transaction, its signatures, its accounts and its amounts. One exception: a contract ID in the call, as in the table
- the pasted permission
- a secret key or recovery words that the web page recognizes
- the text in the label editor. The person can download it as a file

Limits of this promise:

- The web page recognizes a secret by its form. This is a help, not a guarantee.
- The RPC server sees the contracts and the time, so it can possibly connect the request with the later transaction.

In the web app, `connect-src` in the security policy (`next.config.ts` in `readback-web`) permits only the site itself and the servers in `lib/networks.ts`.

## 2. Web: from the pasted text to the result

```mermaid
flowchart TB
  paste["Person changes the text field"] --> classify{"classifyInput<br/>on each change"}
  classify -->|secret| wipe["Clear the field and the result<br/>Show a warning. Send nothing"]
  classify -->|all other kinds| keep["Keep the text in memory<br/>Remove the old result"]
  keep --> submit["Person submits"]
  submit --> kind{"readText:<br/>which kind?"}
  kind -->|empty or unknown| problem["Show a problem. Send nothing"]
  kind -->|64 hex characters| ask{"Ask: is this<br/>a transaction hash?"}
  ask -->|no| wipeHash["Clear the field. Send nothing"]
  ask -->|yes| find["getTransaction with the hash"]
  kind -->|transaction or permission| decode["Core decodes the text<br/>in the browser"]
  find -->|not found| problem2["Show a problem"]
  find -->|found| decode
  decode --> resolve["Core asks the resolver<br/>for each contract and token"]
  resolve --> rpc[("RPC server")]
  rpc --> check["Core compares label file,<br/>interface and arguments"]
  bundle["data/labels.json<br/>part of the page"] --> check
  check --> view["View: explained, or raw with a reason"]
  view --> present["Sentence, fields, cautions,<br/>permissions, raw call"]
  resolve -->|a contract request fails| neterr["Show the network problem<br/>and no call"]
```

- "Contract request fails" does not remove the result. Both apps show the raw call and the network error (B1 in [ARCHITECTURE.md](ARCHITECTURE.md#12-hard-questions)).
- A failed token request gives a raw amount, and a text says that the request failed (B2).
- The three examples use recorded data in `data/examples.json`. They make no RPC request.

The requests for one transaction with one contract call:

```mermaid
sequenceDiagram
  participant P as Person
  participant B as Browser (web and core)
  participant R as RPC server
  P->>B: Paste a transaction and submit
  Note over B: Decode here. The text stays here
  loop Each contract, one time
    B->>R: getLedgerEntries (key of the contract ID)
    R-->>B: Wasm hash, or a Stellar asset
    opt Wasm that is not in memory
      B->>R: getLedgerEntries (key of the Wasm hash)
      R-->>B: Wasm code with the interface
    end
  end
  opt Token that is not a Stellar asset
    B->>R: simulateTransaction (new transaction, decimals)
    B->>R: simulateTransaction (new transaction, symbol)
    R-->>B: Scale and name, marked as unverified
  end
  Note over B: Compare, then make the view
  B-->>P: Sentence, fields, cautions, raw call
```

## 3. Web: state

```mermaid
flowchart LR
  subgraph memory["Memory of the open page"]
    checker["Checker: text, outcome,<br/>example, busy, fromUser"]
    editor["Editor: document, function, contract ID,<br/>messages, live result"]
    settings["Settings: language, network"]
  end
  subgraph disk["Disk of the computer"]
    storage[("localStorage<br/>readback-settings")]
    file["Downloaded label file"]
  end
  settings <--> storage
  settings --> checker
  settings --> editor
  editor -->|person clicks Download| file
```

| State | Where | How long |
|---|---|---|
| Pasted text | React state `text` in `components/Checker.tsx` | Until the person edits or clears it, opens an example or leaves the page. It stays after a submit |
| Result | React state `outcome` in `Checker.tsx` | Until the text changes, a new reading starts or the person leaves the page. A change of the network removes it (E8) |
| Selected example, busy mark, focus mark | React state `example`, `busy`, `fromUser` in `Checker.tsx` | Until the person leaves the page |
| Number of the newest request | React ref `turn` in `Checker.tsx` | Until the person leaves the page. An old answer cannot replace a newer one |
| Label file that the person edits | React state `work` in `components/Editor.tsx` | Until the person opens another contract or leaves the page. There is no saved draft |
| Language and network | `current` in `lib/settings.ts`, and `localStorage` with the key `readback-settings` | Until the person changes them or clears the browser data. If storage is blocked: for this visit |
| Label files, phrases, tokens | Part of the page code, from `data/labels.json` | Until the next build of the web app |
| Page address (URL) | `/`, `/editor` or `/learn` only | It never contains the text, the hash or the settings |

There are no cookies, no `sessionStorage` and no state on a server.

## 4. CLI

```mermaid
flowchart TB
  subgraph show["readback show"]
    s1["Argument"] --> s2{"Form of the text"}
    s2 -->|secret key in any argument| stop["Stop, exit code 2<br/>Send nothing"]
    s2 -->|64 hex, no --hash| stop
    s2 -->|64 hex with --hash| s3["getTransaction"]
    s2 -->|other text| s4["Read phrase pack and label folder"]
    s3 --> s5["Core reads the transaction or permission"]
    s4 --> s5
    s5 <--> r1[("RPC server")]
    s5 --> s6["Print through clean(), or JSON"]
  end
  subgraph checkcmd["readback check"]
    c1["Files and folders"] --> c2["parseDescriptor"]
    c2 --> c3{"Source of the interface"}
    c3 -->|--wasm| c4["Local Wasm file"]
    c3 -->|--offline| c5["None: check the format only"]
    c3 -->|default| c6["getLedgerEntries<br/>with the Wasm hash"]
    c4 --> c7["validateDescriptor"]
    c6 --> c7
    c5 --> c8["Report, exit code 0 or 1"]
    c7 --> c8
  end
  subgraph initcmd["readback init"]
    i1["--wasm file"] --> i3["Interface"]
    i2["--contract ID"] --> i4["getLedgerEntries"] --> i3
    i3 --> i5["Draft with no auth"] --> i6["Terminal, or a new file"]
  end
```

- The search for a secret key is the same for each command. It is the first step, before the CLI reads the options.
- With `--hash`, the CLI also reads the phrase pack and the label folder, before it sends the hash.
- The CLI stores nothing. It writes a file only for `init --out`, and never over an existing file.
- The shell can keep the arguments in its history (E17). An error message does not repeat an argument, except a path that cannot be a secret.

## 5. Label data

```mermaid
flowchart LR
  source["Contract source code"] -->|a person reads it| review
  chain["Wasm on mainnet"] --> spec["specs/hash.json"]
  spec --> descriptor["descriptors/hash.json"]
  review["reviews/hash.json<br/>evidence and status"]
  descriptor --> check{"npm run check"}
  review --> check
  spec --> check
  phrases["phrases/*.json"] --> check
  tokens["tokens.json"] --> check
  check -->|error| fix["CI fails"]
  check -->|correct| bundle["npm run bundle<br/>dist/bundle.json"]
  bundle -->|npm run labels in readback-web| copy["data/labels.json"]
  copy --> build["next build"] --> page["Web page"]
  descriptor -->|a folder with --descriptors| cli["readback show"]
```

- `npm run bundle` does **not** run the check. Run `npm run check` first. CI runs both.
- The copy to the web app is a manual step in a different repo. The web test for an old copy is skipped in CI (B11).
- Core checks the descriptor again for each call. A file that does not fit the contract gives the raw call.

## 6. Auth

**Readback has no user accounts, no login, no session, no token and no API key.** Nobody signs in, and Readback signs nothing.

In this project, "auth" means a **Stellar authorization entry**: a permission in a transaction. It says that an address approves a call and the calls below it. "Auth" is also the key `auth` in a label file. It names the argument with the one address that the contract asks to approve.

How core decides if it explains one permission node (`src/read.ts`):

```mermaid
flowchart TB
  entry["Authorization entry"] --> cred{"Type of credentials"}
  cred -->|source account| who1["Authorizer: account of the operation"]
  cred -->|address V2, or with delegates| who2["Authorizer: address in the credentials"]
  cred -->|old type: address| who3["Authorizer: address in the credentials<br/>Mark: signature does not cover the address"]
  cred -->|unknown type| rawAll["Full tree raw<br/>unsupported_credentials"]
  who1 --> node
  who2 --> node
  who3 --> node
  node["Each node of the tree"] --> rule{"Contract found, and<br/>valid rule for the function?"}
  rule -->|no| raw["Raw node with a reason"]
  rule -->|yes| hasAuth{"Rule sets auth?"}
  hasAuth -->|no| raw1["Raw: no_auth_path"]
  hasAuth -->|yes| args{"Arguments fit<br/>the rule?"}
  args -->|no| raw2["Raw: argument_mismatch"]
  args -->|yes| same{"Address at auth<br/>is the authorizer?"}
  same -->|no| raw3["Raw: not_authorizer"]
  same -->|yes| format{"Each value can<br/>be formatted?"}
  format -->|no| raw
  format -->|yes| described["Explained node"]
```

- For the old type, there is one more rule: if the root node is not explained, core shows the full tree raw, with `legacy_root_not_described`.
- A permission alone (a "preimage", `readAuthPreimage`) uses the same steps with the address in it. The old form names no address, so the tree is always raw, with `legacy_preimage`.
- A permission for a different network throws `wrong_network`. A full transaction does not name its network, so core cannot check it.
- A node that creates a contract is always raw.
- Each node gets its own decision. An explained root can have a raw node below it, and the reverse is possible except for the old type.
- The result has the tree of delegates (E12).
