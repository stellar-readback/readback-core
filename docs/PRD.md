# Readback: product requirements

This file says what Readback is, who it is for, and what it must do. It covers all four repos. For how it is built, see [ARCHITECTURE.md](ARCHITECTURE.md).

State of this file: version 0.1.0 of the code, which is not released.

## 1. What we build

Readback shows a person in plain words what a Stellar contract call does, before they sign it:

> Swap 100 XLM for at least 24 USDC

A developer writes a **label file** (a descriptor) for a contract. Readback compares the label file with the real contract. If each check is correct, Readback shows the labels. If one check fails, it shows the raw call and the reason.

| Part | For |
|---|---|
| [`readback-core`](https://github.com/stellar-readback/readback-core) | Programs that must read a call |
| [`readback-cli`](https://github.com/stellar-readback/readback-cli) | People who write and check label files |
| [`readback-labels`](https://github.com/stellar-readback/readback-labels) | The label files, their evidence and the translations |
| [`readback-web`](https://github.com/stellar-readback/readback-web) | People who want to read one transaction |

## 2. The problem

- A contract call has names and raw numbers. `amount = 1000000000` does not tell a person that they send 100 USDC.
- The interface of a contract gives the name and type of each value. It does not say which token an amount uses, or that a number is a date.
- A person who cannot read the call must sign without knowledge, or stop without knowledge.
- A wrong explanation is worse than no explanation. Thus "we do not know" must be a normal and clear result.

Readback follows a **draft** standard, the Stellar proposal ["Contract Display Descriptors"](https://github.com/overcat/stellar-protocol/blob/19e64bc5f3f48b5ee204181e1745c24640f58653/ecosystem/sep_contractdisplaydescriptors.md), at one fixed commit. In this file, "SEP" means that draft.

## 3. Who it is for

### 3.1 A person who must decide if they sign

This person can have no technical knowledge. They need to:

- paste a transaction and read one clear sentence for each contract call
- see the amount, the token and the receiver
- see clearly what is not explained
- read in their language, on a phone or with only a keyboard
- know that the page does not send the pasted transaction away

### 3.2 A contract developer

They need to:

- get a first label file from a contract, and not start from an empty file
- find a wrong name or a wrong type before a user sees it
- run the same check in CI
- see the result with sample values

### 3.3 A developer of a wallet or a tool

They need to:

- call one function with a transaction and get data that they can show
- choose their own source for contracts, tokens and label files
- know for each value if it is not verified, not scaled or not labelled
- get a fixed reason code when a call is not explained

### 3.4 A reviewer or a translator

They need to:

- see the evidence for a label file in one place
- compare the labels with the source code at one fixed commit
- correct a word or a translation without code
- record their name when, and only when, they did the review

## 4. Requirements

Status words:

- **Built**: the code does it, and a test in the repo covers it, unless the note says something else.
- **Partly built**: some of it works. The note says what is missing.
- **Planned**: it does not exist yet.

### 4.1 Read a transaction

| # | Readback must | Status |
|---|---|---|
| R1 | Read a transaction from base64 XDR: the old form (V0), the current form (V1) and a fee-bump transaction | Built. We tried the V0 form one time and it was correct, but no test covers it |
| R2 | Read one permission that a wallet must sign alone (an authorization preimage) | Built |
| R3 | Explain a contract call only if the label file is valid, lists the Wasm hash, fits the contract interface and fits the values of the call | Built |
| R4 | If a check fails, show no label or intent from the label file. Show the raw call and one of 17 reason codes | Built |
| R5 | Give the raw values of every contract call, also when the call is explained | Built. After a network error, both apps show the raw call and the error |
| R6 | Explain `transfer`, `approve`, `burn` and `trust` of a Stellar asset with no label file, only if the asset hashes to the contract ID | Built |
| R7 | Show the full tree of permissions. Explain a permission only if its rule sets `auth` and the address there is the account that gives permission | Built. The tree includes the delegate accounts |
| R8 | Mark an old type of permission, in which the signature does not cover the account address | Built |
| R9 | Show exact token amounts. Mark a name or scale that comes from the token contract itself. Mark an amount with no known scale | Built. The field and the sentence have the mark, and the full contract ID of an unverified token is beside it |
| R10 | Use a list of known tokens for names and scales, before the data of the token contract | Partly built. Core accepts `curatedTokens`, but the CLI and the web app do not pass a list. The list has only Stellar assets, which core proves without it, so it would change nothing now |
| R11 | Count the values that have no label | Built. Core counts parameters, list items, and members of a struct or a tuple. Fields that point outside a list have their own number |
| R12 | For a transaction that already ran: say if it failed, and explain no contract that changed in a later ledger | Built, but too strict. A contract that only wrote new data also counts as changed |
| R13 | Show the raw contents and a note for operations that are not contract calls | Built |
| R14 | Explain payments and new accounts | Built |
| R15 | Explain trustlines, account settings and account merges | Built |

### 4.2 Words and languages

| # | Readback must | Status |
|---|---|---|
| R16 | Make one sentence for each explained call from a phrase pack. A value must not be able to add a placeholder | Built. No person has reviewed the sentences |
| R17 | Show the web page in English, Spanish and French | Built. No person has reviewed the translations |
| R18 | Show all output of `readback show` in the selected language | Built. The error messages and `--help` are in English |
| R19 | Have each phrase pack checked by a person who knows the language | Planned: [Spanish](https://github.com/stellar-readback/readback-labels/issues/7), [French](https://github.com/stellar-readback/readback-labels/issues/8). The English pack also has `reviewed: false` |

### 4.3 Write and check label files

| # | Readback must | Status |
|---|---|---|
| R20 | Make a draft label file from a contract ID or a Wasm file. The draft never sets `auth` | Built |
| R21 | Check label files against the contract interface, with exit codes and JSON output for other tools | Built |
| R22 | Check label files in GitHub Actions with one step | Partly built. `action.yml` exists, but it gets the CLI from npm, and the CLI is not there |
| R23 | Edit labels in a form, show a live result with sample values, and download the file only when it has no errors | Built |
| R24 | Refuse a label file that sets `auth` without a source link, a note and evidence that the Wasm comes from that source | Built, in the check of `readback-labels` |

### 4.4 Label data

| # | Readback must | Status |
|---|---|---|
| R25 | Give label files for mainnet contracts, each with a review file and the stored interface | Built: 19 files. All are drafts |
| R26 | Have each label file compared with the source code by a person who did not write it | Planned. No file is reviewed. First issues: [1](https://github.com/stellar-readback/readback-labels/issues/1), [2](https://github.com/stellar-readback/readback-labels/issues/2), [3](https://github.com/stellar-readback/readback-labels/issues/3) |
| R27 | Test label files with recorded mainnet transactions | Planned: [labels issue 6](https://github.com/stellar-readback/readback-labels/issues/6). Tests now use sample values |
| R28 | Tell the reader when the labels are a draft | Built. Both apps say it for each described call. Question 2 is still open: hide or mark a draft |

### 4.5 The web page

| # | Readback must | Status |
|---|---|---|
| R29 | Accept a transaction, one permission or a transaction hash | Built |
| R30 | Show three examples with no network | Built |
| R31 | Show the sentence first, then the fields, the unknown parts, the permissions and the raw call | Built |
| R32 | Work with only a keyboard, at 320 px width, in light and dark, with no error from the automatic accessibility test | Built. The tests use Chromium only |
| R33 | Work in Firefox and WebKit | Planned: not tested yet, [web issue 1](https://github.com/stellar-readback/readback-web/issues/1) |
| R34 | Be clear to a person who uses a screen reader | Planned: not tested yet, [web issue 3](https://github.com/stellar-readback/readback-web/issues/3) |
| R35 | Prove in CI that the label copy in the web app is the current label data | Partly built. The test exists, but the web CI skips it: [web issue 2](https://github.com/stellar-readback/readback-web/issues/2) |

### 4.6 Release

| # | Readback must | Status |
|---|---|---|
| R36 | Be available from npm (`stellar-readback` and `stellar-readback-cli`) | Planned |
| R37 | Have a public web page | Planned. You can run it on your computer |

## 5. Safety requirements

These rules are more important than a feature. A change that breaks one of them is a defect.

| # | Rule | Status |
|---|---|---|
| S1 | Never use the words "safe", "trusted" or "verified contract" for a contract, a label or a call. A label is a statement by its author | Partly built. Tests check the phrases and the web messages. The label check refuses these words in label files. The name of an unverified token can still contain them |
| S2 | Never guess. If a check is not certain, the result is the raw call and a reason | Built |
| S3 | Never hide a value. The full raw call is always available, and values with no label are counted | Built. The raw call is always available, and the counts have no known gap |
| S4 | Treat label files, token names, network data and pasted text as untrusted. The web app puts no HTML text into the page. The CLI makes control characters visible | Built |
| S5 | Use `bigint` for on-chain integers. No amount goes through a floating-point number | Built |
| S6 | Never send the pasted transaction to a server. The web app has no server route that could receive it | Built |
| S7 | Never ask for a secret. The web page clears a secret key or recovery words and sends nothing | Built. This is a help, not a guarantee |
| S8 | A text of 64 hex characters can be a transaction hash or a private key. Never send it before the person says that it is a hash | Built. The web page asks. The CLI needs `--hash` |
| S9 | The CLI stops when the input is a secret key or recovery words, and never prints them | Built. The CLI looks in all arguments, in standard input and in the label files. It does not repeat the text |
| S10 | A network error must not look like a fact about the contract | Built. A failed request for a contract, a token or a label file has its own text. The CLI stops if the RPC server is for a different network |
| S11 | Set `auth` only after the source code was read, with evidence that the Wasm comes from it. Only a person can set `reviewed` | Partly built. The check demands the link, the note and the evidence kind. It cannot prove who read the code |

## 6. Non-goals

Readback does not:

- say if a contract, a person or an offer is honest
- give a risk score, or advice to sign or not to sign
- simulate a transaction or predict its result
- sign, send or store a transaction
- connect to a wallet or ask for an account
- explain a contract with no label file by guessing from names
- run its own registry on the network
- replace a security audit of a contract

## 7. How we measure success

We have no usage numbers. The packages are not published, the page is not public, and the web app has no analytics.

Facts that we can count now:

| Measure | Now | Goal |
|---|---|---|
| Public test cases of the draft standard that agree with core | 23 of 23 | All, after each change of the standard |
| Label files with status `reviewed` | 0 of 19 | All |
| Phrase packs with `reviewed: true` | 0 of 3 | All |
| Label files with a recorded mainnet transaction as a test | 14 of 19 (5 noted in `reviews/` with no recent direct call) | All for which a transaction exists |
| Real mainnet contract calls explained (pre-sign, current state) | 438 of 634 (69.1%), across 3 of 19 unique contracts (2026-12-31 sample) | Higher as more label files are added |
| Historical mainnet calls hitting `state_changed_since` (B4) | 452 of 634 (71.3%); 433 of 438 explained calls lost (2026-12-31 sample) | Measured; wording clarified in CORE-10 |
| Known cases of a wrong explanation | No wrong value. Section 10 lists explanations that can mislead | None open. Each one gets a test |

### Mainnet call coverage and B4 measurement (2026-12-31)

- **Date:** 2026-12-31
- **Sample:** 25 mainnet ledgers spaced every 500 ledgers from ledger `66272650` to `66284650` (~42 minutes to ~17.5 hours behind tip `66285150`), containing 4,689 successful transactions and **634 top-level Soroban contract invocations** across **19 unique contracts** (0 RPC errors).
- **Method:** Fetched all successful transaction envelopes for each sampled ledger from Horizon (`https://horizon.stellar.org/ledgers/<seq>/transactions?limit=200`) and evaluated every transaction with `readTransaction` from `readback-core`, the 14 descriptors in `readback-labels/descriptors/`, and `createRpcResolver` against `https://mainnet.sorobanrpc.com`:
  1. **Current-state pass (no `asOfLedger`, simulating pre-sign wallet reading):** **438 of 634 (69.1%)** described — **434** via the 14 label files and **4** via built-in Stellar Asset Contract rules — covering **3 of 19** unique contracts. **196 of 634 (30.9%)** returned raw, all with `ReasonCode` `no_descriptor` (0 for every other reason code).
  2. **Historical pass (`asOfLedger = tx.ledger`, measuring B4 on executed transactions):** **452 of 634 (71.3%)** returned `state_changed_since` (including **433 of the 438** calls that were explained in current-state mode, i.e., **98.9%** of explained calls), **177 of 634 (27.9%)** returned `no_descriptor`, and **5 of 634 (0.8%)** remained described. Active contracts update their instance storage frequently, bumping `lastModifiedLedgerSeq` on the full contract instance entry.

### Second measurement (2026-12-31)

- **Sample:** each transaction in 24 mainnet ledgers across one day (66275727 to 66290677), failed transactions included: 1,680 contract calls and 12,611 classic operations. The same data was read before and after a change.
- **Contract calls with an explanation for each value:** 742 (44.2%) before, 1,015 (60.4%) after. 475 more (28.3%) are explained in part.
- **Without the KALE farm contract:** 4 of 471 before, 277 of 471 (58.8%) after. 246 of these are harvests through a KALE helper contract. Without that helper and one more KALE helper that has no label file: 4 of 123 before, 31 of 123 (25.2%) after.
- **Classic operations:** 2,099 (16.6%) before, 12,472 (98.9%) after, from path payments and offers.
- **Check:** 52 path payments and offers from the sample have the same accounts, assets, amounts, prices and offer IDs in Horizon.
- **Limit:** one day only. A few busy contracts have a large effect on the numbers.

Facts that we cannot measure yet:

- Do people understand the sentence? This needs tests with people who do not know blockchains.
- Do projects use core or write label files? This needs a release first.

Do not put a number here without its source.

## 8. Current limits

- **Some classic operations are raw.** Claimable balances, sponsorship, clawback, trustline flags, account data and liquidity pool deposits show raw contents and a note.
- **Contract creation and code upload** show raw contents and a note.
- **Few contracts.** There are 19 label files. A call to another contract is raw, unless it is one of the four functions of a Stellar asset.
- **Upgrades remove the explanation.** A label file fits one Wasm hash. After an upgrade, the call is raw until somebody writes a new file.
- **Permissions are often raw.** 10 of the 19 files set no `auth`, because the proof about the source is missing.
- **A label can show only a part of a value.** If a label shows one member of a struct or a tuple, no count says that other members have no label. They are in the raw call. This can hide a receiver from a person who reads only the labels.
- **Most token names are marked as unverified.** This is true for each token that is not a Stellar asset, because the apps pass no token list (R10).
- **The CLI knows only 5 English sentences** without `--locale`. For other calls it prints the English intent. Use `phrases/en.json` from `readback-labels` for more.
- **Old transactions.** An RPC server keeps only some days of history, and it gives only the current state of a contract.
- **Wrong network.** A transaction does not contain its network, so Readback cannot find a wrong choice. It can do this for one permission alone.
- **The RPC server is a source of facts.** See [trust boundaries](ARCHITECTURE.md#7-trust-boundaries-and-network-data).
- **The standard is a draft.** It can change, and label files can then need changes.
- **No outside audit** of this project exists.

## 9. Open product questions

1. Must Readback show the fee, the memo and the time limits? A memo can decide who gets a payment at an exchange. **Decided: yes — see [D26](Decision.md#d26-show-the-fee-the-memo-and-the-time-limits-in-version-010).**
2. Is a "draft" note sufficient for a person with no technical knowledge? Or must draft labels be off until a review?
3. Is one reviewer sufficient? Must a label file with `auth` need two?
4. Which list of known tokens must the apps use, and who keeps it correct?
5. Who looks for contract upgrades, and how fast must a new label file follow?
6. How do we change label files when the draft standard changes? The draft still has open points about sentences and about fixed names for intents. **Documented in [section 13 of ARCHITECTURE.md](ARCHITECTURE.md#13-upgrading-to-a-new-version-of-the-draft-standard) (CORE-24).**
7. Which RPC server must a public page use? Its operator sees the contract IDs and the internet address of the reader.
8. Who can publish a release, and what must be complete before version 0.1.0 goes to npm?

## 10. Hard questions

We attacked our own product with made-up data. This section says what a user would notice. For the evidence and the code, see the same IDs in [ARCHITECTURE.md](ARCHITECTURE.md#12-hard-questions).

"Confirmed" means that we ran it. "Read in code" means that we only read the code.

### 10.1 What would break for a user?

| # | Question | Severity | Status | Proposed answer |
|---|---|---|---|---|
| Q1 | The network server is down. Does the person see anything? | High | Confirmed: no. They see an error and no call (B1) | Always show the raw call, with the error beside it |
| Q2 | Can a network error look like a fact? | High | Confirmed: yes. An amount becomes a raw number with no error (B2) | Say "we could not ask for the scale" |
| Q3 | Can a person trust "Readback found a label for each value it shows"? | High | Confirmed: not always. A receiver inside a struct can have no label, and the page still says this (E2) | Count the missing members. Do this before the release |
| Q4 | Can a person install the CLI after we publish it? | High | Confirmed: not with the package as it is now (B3) | Publish core first, then test the real package |
| Q5 | Does the hash of an old transaction work? | Medium | Confirmed: not for a contract that wrote new data later (B4) | Correct the text. Measure how often this occurs |
| Q6 | What occurs after a contract upgrade? | Medium | Read in code: the explanation goes away until a person writes a new file (B6) | Look for upgrades on a schedule, and name an owner for this work |

### 10.2 Which user cases do we miss?

| # | Case | Severity | Status | Proposed answer |
|---|---|---|---|---|
| Q7 | The person pays a very large fee, or sends to an exchange with a wrong memo | High | Confirmed: the result does not change (E1) | Show the fee, the memo and the time limits before version 0.1.0 |
| Q8 | The money comes from, or goes to, a different account than the person thinks | High | Confirmed: the field shows the account, but the sentence and the cautions do not (E3) | Add a caution for each account that is not the source |
| Q9 | A token uses the name of a known token | High | Confirmed: the caution is below the sentence, not in it (E4) | Mark the token in the sentence |
| Q10 | Another person uses the same contract code with different settings | High | Partly solved: the web page says it for the main call, and does not name the project. The permission list and the CLI do not say it yet (E5) | Say that labels are for the code, not for the owner of the contract |
| Q11 | The person gives an allowance with no practical limit, or accepts a minimum of 0 | Medium | Confirmed: only a number (E9) | Say the fact in words. Give no advice |
| Q12 | The person borrows, but thinks that they supply | Medium | Read in code: the title is "Use a lending pool" for both (E10) | Put the action in the title |
| Q13 | The person selected the wrong network | Medium | Confirmed: the result does not name the network (E8) | Show the network in each result |
| Q14 | A call hides nothing, but the page says "14 values have no label" | Medium | Confirmed (E6) | Count only values that are in the call |

### 10.3 Which requirements are too much?

| # | Requirement | Proposed answer |
|---|---|---|
| Q15 | R10, the list of known tokens in the apps | Delay. It changes nothing until the list has a token that is not a Stellar asset (O2) |
| Q16 | R23, the label editor | Keep it as it is. Add no functions before the main page is correct (O8) |
| Q17 | R17 to R19, three languages | Keep. But each new text needs three versions, and no person has reviewed one. Do not add a fourth language before a review |
| Q18 | R26, a review of all 14 label files before a release | Simplify. Review the most used contracts first. Mark or hide the other files (see question 2 in section 9) |
| Q19 | R14 and R15, payments and other classic operations | Not too much. A payment is the most simple case, and Readback does not explain it. Do it before more label files |

### 10.4 What must be correct before version 0.1.0

This is a proposal, in this order: Q3, Q1, Q2, Q7, Q9, Q8, Q4, Q14.
