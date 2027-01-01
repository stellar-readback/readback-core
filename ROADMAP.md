# Roadmap: Readback

This file has the overall plan for the four repos, and the tasks of `readback-core`. The tasks of the other repos are in their own files: [cli](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md), [labels](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md) and [web](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md). A task is in one file only.

## How to update this file

A maintainer updates this file after a merge. A contribution does not change it, so pull requests do not conflict here. For each merge:

1. Tick the task when each point in "Done when" is true. If only a part is complete, do not tick it. Write below the task what remains.
2. Add a task for each new problem that you found. Use the next free number. Never use a number again, also after you remove a task.
3. Correct the count in "Status", and each "Depends on" that changed.
4. Add a line to the change log at the end.

If a task belongs to a different repo, add it to the roadmap of that repo.
If a new problem gets a number in section 12 of `docs/ARCHITECTURE.md`, add it to the coverage map too.

"Agent" means that a coding agent can do the task. "Agent, after a person agrees" means that a person must first accept the solution, because it changes a public type, a rule, a warning or a similar thing. "Person" means that an agent must not do it.

## Status

Tasks of this repo: 27 done / 35 total. M0 is not in the count.

## What "100% ready" means

Readback is ready when each point is true. All tasks of M1 to M4 lead to these points. M5 is not necessary.

- [ ] No item with the level "High" in [section 12 of ARCHITECTURE.md](docs/ARCHITECTURE.md#12-hard-questions) is open.
- [ ] Each requirement in [the PRD](docs/PRD.md#4-requirements) has the status "Built", or a person decided to delay it and `docs/Decision.md` says why.
- [ ] CI is complete and green on `main` in the four repos. (CORE-1)
- [ ] Each label file has a review by a person who did not write it, or the owner decided to hide or mark it. ([LABELS-3](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers), [LABELS-4](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers), [LABELS-5](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers), [LABELS-8](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers), [LABELS-9](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers), [WEB-14](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers))
- [ ] A person who knows the language approved each phrase pack and the texts of the page. ([LABELS-12](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers), [LABELS-13](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers), [LABELS-14](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers), [WEB-18](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers))
- [ ] The two npm packages install from npm and start in an empty folder. CI tests the packed files. (CORE-27, [CLI-21](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m4-release), CORE-28, [CLI-22](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m4-release))
- [ ] The GitHub Action passes for a correct file and fails for an incorrect file. ([CLI-23](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m4-release))
- [ ] The browser tests pass in Chromium, Firefox and WebKit. ([WEB-15](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers))
- [ ] A person tested the page with a screen reader, and people who do not know blockchains tried it. ([WEB-17](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers), [WEB-19](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers))
- [ ] The page has a public address, and its security headers are correct there. ([WEB-26](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m4-release))
- [ ] A person can report a security problem in private in each repo. (CORE-3)
- [ ] The README files, the PRD, `docs/ARCHITECTURE.md` and the four roadmaps agree with the code.

## Order of the work

| Milestone | Purpose | Can start when |
|---|---|---|
| M0 | Work that is complete | |
| M1 | A result must not hide a value, and an error must not look like a fact. This comes before new functions. | Now |
| M2 | A person must see all parts of the transaction before they sign. | Now. The texts are easier after M1 |
| M3 | People check the labels and the words, and the tests cover more cases. | Most tasks now. Reviews of words come after the texts of M1 and M2 |
| M4 | Core comes first, because the CLI needs it from npm. | M1 and M2 are complete in the four repos |
| M5 | These tasks are not necessary for "100% ready". | After the release, or when a person asks |

The fee, the memo and the time limits (E1) are in M2, not in M1. They need an answer from a person first (CORE-13), and they add data. M1 corrects data that is wrong now. The release still waits for both.

Between the repos:

- A change in what core gives comes first. Then change labels (texts), then cli and web.
- After a change in `readback-labels`, update the copy in `readback-web`.
- Release order: core (CORE-28), then cli ([CLI-22](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m4-release)), then the Action ([CLI-23](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m4-release)). The page ([WEB-26](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m4-release)) does not wait for npm.
- A document must not tell people to get the packages from npm before the project has the names (CORE-2, [CLI-1](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m1-correct-and-honest-results)).

### Start here

The agent tasks of M1 and M2 are complete. Do these first, in this order:

1. [LABELS-11](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers): Test the label files with real mainnet transactions
2. CORE-22: Test a contract whose data is archived
3. [CLI-16](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers): Use the full English pack without `--locale`
4. CORE-18: Make fewer requests, and set a limit
5. [WEB-21](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers): Add a button to cancel a reading
6. [WEB-15](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers): Run the browser tests in Firefox and WebKit
7. [WEB-23](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) and [CLI-19](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers): The end ledger, the last part of the facts about extreme values

At the same time, a person can do CORE-1, CORE-2, [CLI-1](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m1-correct-and-honest-results) and CORE-3.

## Tasks for a person

An agent must not do these. The full text is in the roadmap of the repo.

| Task | Title | Milestone |
|---|---|---|
| CORE-1 | Find out why the CI runs do not start | M1 |
| CORE-2 | Reserve the npm name `stellar-readback` | M1 |
| CORE-3 | Turn on private vulnerability reports | M1 |
| [CLI-1](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m1-correct-and-honest-results) | Reserve the npm name `stellar-readback-cli` | M1 |
| CORE-13 | Decide: must version 0.1.0 show the fee, the memo and the time limits? | M2 |
| [LABELS-3](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) | Review the labels of the Blend lending pool v2 | M3 |
| [LABELS-4](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) | Review the labels of the Blend backstop v2 | M3 |
| [LABELS-5](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) | Review the labels of the Soroswap router | M3 |
| [LABELS-8](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) | Review the other seven files that have a public source | M3 |
| [LABELS-9](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) | Decide about the four files with no public source | M3 |
| [LABELS-10](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) | Decide how a review works | M3 |
| [LABELS-12](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) | Review the Spanish phrases | M3 |
| [LABELS-13](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) | Review the French phrases | M3 |
| [LABELS-14](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) | Review the English phrases | M3 |
| [LABELS-17](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) | Name an owner for contract upgrades | M3 |
| [LABELS-19](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) | Decide which known tokens the apps use | M3 |
| [WEB-14](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) | Decide: hide or mark draft labels? | M3 |
| [WEB-17](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) | Test the page with a screen reader | M3 |
| [WEB-18](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) | Review the Spanish and French texts of the page | M3 |
| [WEB-19](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) | Test the page with people who do not know blockchains | M3 |
| CORE-25 | Confirm the decisions that an agent made | M4 |
| CORE-26 | Decide who can publish, and confirm the release gates | M4 |
| CORE-28 | Publish core 0.1.0 | M4 |
| [CLI-22](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m4-release) | Publish the CLI 0.1.0 | M4 |
| [WEB-24](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m4-release) | Choose the host and confirm Next.js | M4 |
| [WEB-25](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m4-release) | Choose the RPC servers for the public page | M4 |
| [WEB-26](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m4-release) | Publish the page | M4 |
| CORE-30 | Report missing cases to the authors of the standard | M5 |
| CORE-32 | Decide if an outside security audit is necessary | M5 |
| [WEB-27](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m5-later) | Decide if the label editor gets new functions | M5 |

Also, a person must agree before an agent starts a task with the owner "agent, after a person agrees".

## M0: Done

- [x] The library reads transactions, permissions and single calls, and it checks label files.
- [x] It gives a reason code when it does not explain a call.
- [x] The 23 public cases of the draft standard pass on a computer of a developer. CI on GitHub has not completed a run.
- [x] The product, architecture, decision and agent documents exist. No person has reviewed each decision.

## M1: Correct and honest results

A result must not hide a value, and an error must not look like a fact. This comes before new functions.

- [ ] **CORE-1: Find out why the CI runs do not start**
  - What: Look at the Actions settings of the organization and the status of the GitHub account. This task is for all four repos.
  - Why: On 30 December 2026 no run was complete. All runs were in the queue, except one that was cancelled. Until this works, nobody can see if a pull request is correct.
  - Owner: person. Size: small. Depends on: nothing.
  - Done when: Each of the four repos has one completed CI run on `main`. A run that fails gets its own task.

- [ ] **CORE-2: Reserve the npm name `stellar-readback`**
  - What: Reserve the name on npm for the project. If that is not possible, choose a different name and change it in all documents.
  - Why: The name must belong to the project before a document tells people to install it. See [R36](docs/PRD.md#4-requirements).
  - Owner: person. Size: small. Depends on: nothing.
  - Done when: The npm page of the name shows an account of the project as the owner.

- [ ] **CORE-3: Turn on private vulnerability reports**
  - What: Turn on "Private vulnerability reporting" in the security settings of all four repos. Name the person who reads the reports.
  - Why: `SECURITY.md` tells people to use "Report a vulnerability". On 31 December 2026 the setting was turned on in all four repos. The name of the person is not written yet.
  - Owner: person. Size: small. Depends on: nothing.
  - Done when: A person who is not a maintainer sees the button "Report a vulnerability" in each repo.

- [x] **CORE-4: Count struct and tuple members that have no label**
  - What: Count each member of a struct or a tuple that no path reaches, when a label shows a different member of it. Use a new number, so that `omitted` and `unshownItems` keep their meaning.
  - Why: A receiver inside a struct can have no label, and no count says so. See [E2](docs/ARCHITECTURE.md#122-edge-cases-we-miss), [R11](docs/PRD.md#4-requirements), [S3](docs/PRD.md#5-safety-requirements).
  - Owner: agent, after a person agrees. Size: medium. Depends on: nothing.
  - Done when: A test with a struct that has a labelled amount and a receiver with no label gives the count 1. A test with a tuple does the same. The 23 public cases pass with no change.

- [x] **CORE-5: Count list positions that the call does not have in a separate number**
  - What: Keep `omitted` as the standard demands. Add a second number for the fields that point outside a list.
  - Why: A call with 1 action gives `omitted` 14, but each value has a label. False cautions teach people to ignore cautions. See [E6](docs/ARCHITECTURE.md#122-edge-cases-we-miss), [R11](docs/PRD.md#4-requirements).
  - Owner: agent, after a person agrees. Size: small. Depends on: CORE-4.
  - Done when: For the lending pool example in E6, the view shows that 14 fields are outside the list and that 0 values have no label.

- [x] **CORE-6: Give a reason when a data source failed**
  - What: Make a difference between "the source has nothing" and "the source failed", for the token data and for the label files.
  - Why: Now a failed token request gives a raw number, and a failed label source gives `no_descriptor`. Both look like facts. See [B2](docs/ARCHITECTURE.md#121-what-would-break), [S10](docs/PRD.md#5-safety-requirements), [O12](docs/ARCHITECTURE.md#123-what-is-overengineered).
  - Owner: agent, after a person agrees. Size: medium. Depends on: nothing.
  - Done when: A test with a failed token request and a test with a failed label source each give a mark or a `ReasonCode` that names the failure. The `en` pack has the text.

- [x] **CORE-7: Mark an unverified token in the sentence**
  - What: Put the contract ID of the token in `Line`. Mark the token in `toSentence` and `sentenceParts`. Decide what to do with a space in an unverified name, and compare that with the standard.
  - Why: Now the mark is only below the sentence. The name can contain words, and the contract ID is only in the raw call. See [E4](docs/ARCHITECTURE.md#122-edge-cases-we-miss), [R9](docs/PRD.md#4-requirements), [S1](docs/PRD.md#5-safety-requirements).
  - Owner: agent, after a person agrees. Size: medium. Depends on: nothing.
  - Done when: A test with a token named "USDC to a friend" shows the mark and the short contract ID in the sentence. A Stellar asset has no mark.

- [x] **CORE-8: Give the address that approves a call in the view**
  - What: Put the address at the `auth` path in `InvocationView`, if the rule has `auth`.
  - Why: The apps cannot see that the money comes from a different account than the source, because the view does not say which field is the payer. See [E3](docs/ARCHITECTURE.md#122-edge-cases-we-miss).
  - Owner: agent, after a person agrees. Size: small. Depends on: nothing.
  - Done when: A test of a transfer gives the address of `from`. A test of a rule with no `auth` gives no address.

- [x] **CORE-9: Name the asset in "Add trustline"**
  - What: Let a sentence use the asset of the contract (`assetLabel`). Change the sentence of `trust` in the `en` pack.
  - Why: The sentence is "Let … hold this asset". It does not say which asset. See [E7](docs/ARCHITECTURE.md#122-edge-cases-we-miss).
  - Owner: agent, after a person agrees. Size: small. Depends on: nothing.
  - Done when: A test of `trust` for an issued asset gives a sentence with the code and the issuer.

- [x] **CORE-10: Correct the text of `state_changed_since`**
  - What: Say that the data of the contract changed, and that the code can also be different.
  - Why: The text says that the contract changed. This is false if the contract only wrote its own stored data. See [B4](docs/ARCHITECTURE.md#121-what-would-break), [R12](docs/PRD.md#4-requirements).
  - Owner: agent, after a person agrees. Size: small. Depends on: nothing.
  - Done when: The text in the `en` pack is true for both cases, and the tests agree.

- [x] **CORE-11: Compare the hash of the Wasm that the server gives**
  - What: In `fetchWasm`, compute the hash of the code and compare it with the requested hash.
  - Why: A broken server can give other code. This check does not stop a server that also gives a false hash for the contract. See [B7](docs/ARCHITECTURE.md#121-what-would-break).
  - Owner: agent. Size: small. Depends on: nothing.
  - Done when: A test with different code gives `rpc_error`. The tests of cli and web pass. Their fake contracts use made-up code with a real hash, so first change those test helpers in their own repos.

- [x] **CORE-12: Add a function that reads the network of a server**
  - What: Export a function from `stellar-readback/rpc` that calls `getNetwork` and gives the passphrase.
  - Why: Only core can make requests to the server, and no code asks for the network now. See [B5](docs/ARCHITECTURE.md#121-what-would-break), [S10](docs/PRD.md#5-safety-requirements).
  - Owner: agent, after a person agrees. Size: small. Depends on: nothing.
  - Done when: Tests cover a correct answer, a different network and a server that does not answer.

## M2: Complete reading

A person must see all parts of the transaction before they sign.

- [x] **CORE-13: Decide: must version 0.1.0 show the fee, the memo and the time limits?**
  - What: Answer question 1 in section 9 of the PRD.
  - Why: This plan supposes "yes". If the answer is "no", the tasks for these values move to M5, and each result must say that they are not shown. See [question 1](docs/PRD.md#9-open-product-questions).
  - Owner: person. Size: small. Depends on: nothing.
  - Done when: The answer is in `docs/Decision.md`, and question 1 in the PRD has a link to it.

- [x] **CORE-14: Add the fee, the memo and the time limits to `TransactionView`**
  - What: Add the maximum fee, the fee of a fee-bump transaction, the memo with its type, the time limits, and each other precondition of the transaction.
  - Why: Two transactions that differ only in one of these give the same result. See [E1](docs/ARCHITECTURE.md#122-edge-cases-we-miss).
  - Owner: agent, after a person agrees. Size: medium. Depends on: CORE-13.
  - Done when: Tests show that a change of the fee, the outer fee, the memo or a time limit changes the view. Large integers stay exact.

- [x] **CORE-15: Explain payments and new accounts**
  - What: Explain `payment` and `createAccount`: who pays, who receives, the asset and the amount.
  - Why: A payment is one of the most usual things that a person signs, and Readback does not explain it. See [R14](docs/PRD.md#4-requirements), [core issue 1](https://github.com/stellar-readback/readback-core/issues/1).
  - Owner: agent, after a person agrees. Size: large. Depends on: nothing.
  - Done when: All points in "Done when" of the GitHub issue are complete.

- [x] **CORE-16: Explain trustlines, account settings and account merges**
  - What: Explain `changeTrust`, `setOptions` and `accountMerge` with the type from the task before this one.
  - Why: Two of these operations can give away an account. See [R15](docs/PRD.md#4-requirements), [core issue 2](https://github.com/stellar-readback/readback-core/issues/2).
  - Owner: agent, after a person agrees. Size: large. Depends on: CORE-15.
  - Done when: All points in "Done when" of the GitHub issue are complete.

- [x] **CORE-17: Give the delegate accounts of a permission**
  - What: Add the list of delegates to `AuthEntryView`.
  - Why: Core reads the main account and drops the list. See [E12](docs/ARCHITECTURE.md#122-edge-cases-we-miss), [R7](docs/PRD.md#4-requirements).
  - Owner: agent, after a person agrees. Size: small. Depends on: nothing.
  - Done when: A test with two delegates gives both addresses in the view.

## M3: Reviews, quality and browsers

People check the labels and the words, and the tests cover more cases.

- [x] **CORE-18: Make fewer requests, and set a limit**
  - What: Ask for many ledger keys in one `getLedgerEntries` request. Set a maximum number of contracts. Accept a signal to cancel.
  - Why: A permission with 200 contracts made 202 requests, one after the other. See [B8](docs/ARCHITECTURE.md#121-what-would-break).
  - Owner: agent, after a person agrees. Size: large. Depends on: nothing.
  - Done when: A test counts the requests for a permission with 200 contracts, and the number is less than 10. Above the maximum, the other calls are raw with a reason that is true.

- [x] **CORE-19: Run the tests of the siblings in the CI of core**
  - What: Check out cli, labels and web, and run their tests with the changed core.
  - Why: A change in core can break three repos, and the CI of core does not see it. The four repos stay separate (O1). See [B9](docs/ARCHITECTURE.md#121-what-would-break).
  - Owner: agent, after a person agrees. Size: medium. Depends on: CORE-1.
  - Done when: A pull request that breaks a sibling test fails in the CI of core. The workflow still has only the right `contents: read`.

- [x] **CORE-20: Correct the text of `bad_xdr`**
  - What: Say that the text is not complete, or that this version of Readback is too old for it.
  - Why: A new network protocol can make a good transaction unreadable. See [B12](docs/ARCHITECTURE.md#121-what-would-break).
  - Owner: agent, after a person agrees. Size: small. Depends on: nothing.
  - Done when: A test with an unknown form gives the new text, and the text does not repeat the input.

- [x] **CORE-21: Add a test for the old V0 form**
  - What: Add a V0 transaction to `tests/unit/transaction.test.ts`.
  - Why: We tried it one time, but no test covers it. See [E20](docs/ARCHITECTURE.md#122-edge-cases-we-miss), [R1](docs/PRD.md#4-requirements).
  - Owner: agent. Size: small. Depends on: nothing.
  - Done when: A V0 and a V1 transaction with the same operations give the same operations in the view.

- [x] **CORE-22: Test a contract whose data is archived**
  - What: Find out what an RPC server gives for it. Record the answer as test data.
  - Why: The result is possibly `contract_unresolved`, which sounds like "it does not exist". See [E19](docs/ARCHITECTURE.md#122-edge-cases-we-miss).
  - Owner: agent. Size: medium. Depends on: nothing.
  - Done when: A test uses the recorded answer, and the text of the reason is true for it.

- [x] **CORE-23: Remove "Swap tokens" from the small English pack**
  - What: Keep only the four intents that have a built-in rule in core.
  - Why: Two repos hold the same sentence, and a script keeps them equal. See [O4](docs/ARCHITECTURE.md#123-what-is-overengineered).
  - Owner: agent, after a person agrees. Size: small. Depends on: [CLI-16](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers).
  - Done when: The `en` pack has the four intents. The tests of all four repos pass.

- [x] **CORE-24: Write the steps for a new version of the draft standard**
  - What: Write a section in `docs/ARCHITECTURE.md`: how to find the differences, which files change, and what occurs to old label files.
  - Why: A change of the draft can touch the parser, 14 label files, the schemas and the editor. See [B10](docs/ARCHITECTURE.md#121-what-would-break), [question 6](docs/PRD.md#9-open-product-questions).
  - Owner: agent, after a person agrees. Size: small. Depends on: nothing.
  - Done when: The section answers question 6 in section 9 of the PRD, and a person agreed to it.

- [x] **CORE-35: Give facts about extreme amounts in the view**
  - What: Add `Line.extreme`: the amount is 0, or the largest number of its type. The applications cannot see this in the text of a line.
  - Why: WEB-23 and CLI-19 need the number, and `Line` has only text. See [E9](docs/ARCHITECTURE.md#122-edge-cases-we-miss).
  - Owner: agent, after a person agrees. Size: small. Depends on: nothing.
  - Done when: Tests cover 0, the largest number of each type, the largest i64 in a larger type, and a normal value.

## M4: Release

Core comes first, because the CLI needs it from npm.

- [x] **CORE-36: Explain path payments and offers**
  - What: Explain the two path payments and the three offer operations.
  - Why: They are 82% of the classic operations in a sample of one day.
  - Owner: agent. Size: medium.
  - Done when: Each type has tests, and a value that the ledger cannot accept stays raw.

- [x] **CORE-37: A network failure has its own reason**
  - What: Add `contract_source_failed`.
  - Why: The old text said that the code of the contract could not be found, which was not known.
  - Owner: agent. Size: small.
  - Done when: A failed request and an answer that cannot be used give the new reason, and the three phrase packs have it.

- [x] **CORE-38: Show all actions, and the largest amount in words**
  - What: Repeat a part of a sentence for each action, and mark the largest unsigned 64-bit number.
  - Why: A loan was only in the list below the sentence, and "all" looked like a real amount.
  - Owner: agent. Size: small.
  - Done when: Tests show a call with three actions, and the largest number in a sentence.

- [x] **CORE-39: Test open pull requests of the four repos together**
  - What: CI uses the branch of a sibling when it has an open pull request with the same branch name.
  - Why: A change that needs four repos could not pass CI, because each one was tested with the old `main` of the others.
  - Owner: agent. Size: small.
  - Done when: The CI log shows the selected branch of each sibling, and a pull request from a fork uses `main`.

- [ ] **CORE-25: Confirm the decisions that an agent made**
  - What: Read each entry with "to be reviewed" in `docs/Decision.md`. Confirm it, or ask for a change. Start with D25, the license, because a later change is difficult.
  - Why: No person has reviewed each of these decisions.
  - Owner: person. Size: medium. Depends on: nothing.
  - Done when: No entry has the status "to be reviewed". D25 is accepted before the first release.

- [ ] **CORE-26: Decide who can publish, and confirm the release gates**
  - What: Answer question 8 in section 9 of the PRD. Confirm or change the list in "100% ready" in this file.
  - Why: Only an owner of the npm names and the repos can publish. See [question 8](docs/PRD.md#9-open-product-questions).
  - Owner: person. Size: small. Depends on: nothing.
  - Done when: The answer is in `docs/Decision.md`.

- [x] **CORE-27: Test the packed file of core in CI**
  - What: Run `npm pack`, install the file in an empty folder, and import both entry points.
  - Why: A package can work in its repo and fail after an installation. See [R36](docs/PRD.md#4-requirements).
  - Owner: agent, after a person agrees. Size: small. Depends on: CORE-1.
  - Done when: CI fails if one of the two entry points cannot be imported from the packed file.

- [ ] **CORE-28: Publish core 0.1.0**
  - What: Publish `stellar-readback`, make a git tag, and write the date in `CHANGELOG.md`. An agent can prepare the files.
  - Why: The CLI and other projects need a version from npm. See [R36](docs/PRD.md#4-requirements).
  - Owner: person. Size: small. Depends on: all of M1 in the four repos, all of M2 in the four repos, CORE-2, CORE-3, CORE-26, CORE-25, CORE-27, CORE-19.
  - Done when: `npm install stellar-readback` works in an empty folder, and the README says how to install it.

## M5: Later

These tasks are not necessary for "100% ready".

- [x] **CORE-29: Watch the fixed version of `axios`**
  - What: Look for a new `@stellar/stellar-sdk` when there is a security notice for `axios`.
  - Why: The SDK fixes `axios` at one version. We cannot update it alone. See [B13](docs/ARCHITECTURE.md#121-what-would-break).
  - Owner: agent. Size: small. Depends on: nothing.
  - Done when: The method is active, for example an automatic notice of GitHub, and `docs/Decision.md` names it.

- [ ] **CORE-30: Report missing cases to the authors of the standard**
  - What: Report the types that a label cannot reach, and `transfer_from` of a Stellar asset. An agent can write the draft.
  - Why: Core follows the standard, so it cannot add these cases alone. See [E15](docs/ARCHITECTURE.md#122-edge-cases-we-miss), [E16](docs/ARCHITECTURE.md#122-edge-cases-we-miss).
  - Owner: person. Size: small. Depends on: nothing.
  - Done when: This task has a link to the public report.

- [x] **CORE-31: Measure how many real calls Readback can explain**
  - What: Take a sample of recent mainnet calls. Count the explained calls and each reason. Count also how often B4 occurs with old transactions.
  - Why: We have no number for this now (section 7 of the PRD).
  - Owner: agent. Size: medium. Depends on: [LABELS-11](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers).
  - Done when: The PRD has the numbers, the date, the size of the sample and the method.

- [ ] **CORE-32: Decide if an outside security audit is necessary**
  - What: Decide this before a wallet uses core for its users.
  - Why: Nobody outside the project has audited the code.
  - Owner: person. Size: small. Depends on: CORE-28.
  - Done when: The decision is in `docs/Decision.md`.

- [x] **CORE-33: Optional: check the roadmap in CI**
  - What: Add a job that gives a warning when a pull request does not change `ROADMAP.md`.
  - Why: The rule depends on people and agents now.
  - Owner: agent, after a person agrees. Size: small. Depends on: CORE-1.
  - Done when: A person decided "yes" or "no". If "yes", the job runs in all four repos.

- [x] **CORE-34: Replace "SPEC section" in the test comments**
  - What: Write the section of the standard, or the requirement in the PRD, in place of "SPEC section" and "SPEC rule".
  - Why: The comments name an old plan that is not in the repos.
  - Owner: agent. Size: small. Depends on: nothing.
  - Done when: A search for "SPEC section" and "SPEC rule" in `tests/` finds nothing, and the tests pass.

## Coverage map

This map shows the task for each known problem and each requirement that is not complete.

### Hard questions

The items are in [section 12 of ARCHITECTURE.md](docs/ARCHITECTURE.md#12-hard-questions).

| Item | Task |
|---|---|
| B1 | Done: [CLI-5](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m1-correct-and-honest-results), [WEB-2](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m1-correct-and-honest-results) |
| B2 | Done: CORE-6, [CLI-6](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m1-correct-and-honest-results), [LABELS-1](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m1-correct-and-honest-results), [WEB-3](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m1-correct-and-honest-results) |
| B3 | [CLI-20](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m4-release), [CLI-21](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m4-release) |
| B4 | Done: CORE-10, [LABELS-1](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m1-correct-and-honest-results) |
| B5 | Done: CORE-12, [CLI-11](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m1-correct-and-honest-results) |
| B6 | [LABELS-16](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers), [LABELS-17](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| B7 | Done: CORE-11 |
| B8 | Done: CORE-18, [WEB-21](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| B9 | Done: CORE-19 |
| B10 | Done: CORE-24 |
| B11 | Done: [WEB-16](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| B12 | Done: CORE-20 |
| B13 | Done: CORE-29 |
| B14 | Done: [CLI-17](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| B15 | Done: [WEB-20](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| B16 | Done: [CLI-3](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m1-correct-and-honest-results) |
| E1 | Done: CORE-14, [CLI-12](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m2-complete-reading), [WEB-10](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m2-complete-reading) |
| E2 | Done: CORE-4, [CLI-7](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m1-correct-and-honest-results), [WEB-4](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m1-correct-and-honest-results) |
| E3 | Done: CORE-8, [CLI-9](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m1-correct-and-honest-results), [WEB-5](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m1-correct-and-honest-results) |
| E4 | Done: CORE-7, [CLI-8](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m1-correct-and-honest-results), [LABELS-1](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m1-correct-and-honest-results), [WEB-6](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m1-correct-and-honest-results) |
| E5 | Done: [CLI-10](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m1-correct-and-honest-results), [WEB-1](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m1-correct-and-honest-results), [WEB-7](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m1-correct-and-honest-results), [WEB-29](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m1-correct-and-honest-results) |
| E6 | Done: CORE-5, [CLI-7](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m1-correct-and-honest-results), [WEB-4](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m1-correct-and-honest-results) |
| E7 | Done: CORE-9, [LABELS-1](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m1-correct-and-honest-results), [WEB-9](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m1-correct-and-honest-results) |
| E8 | Done: [WEB-8](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m1-correct-and-honest-results) |
| E9 | Done: CORE-35, [CLI-19](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers), [WEB-23](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| E10 | Done: [LABELS-2](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m2-complete-reading), [WEB-13](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m2-complete-reading) |
| E11 | Done: [CLI-10](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m1-correct-and-honest-results), [WEB-7](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m1-correct-and-honest-results) |
| E12 | Done: CORE-17, [CLI-14](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m2-complete-reading), [WEB-12](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m2-complete-reading) |
| E13 | Done: [WEB-6](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m1-correct-and-honest-results) |
| E14 | Done: [LABELS-15](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| E15 | CORE-30 |
| E16 | CORE-30 |
| E17 | Done: [CLI-18](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| E18 | No action. It is a known limit. An RPC server gives only the current state. The PRD and the README say so |
| E19 | Done: CORE-22 |
| E20 | Done: CORE-21 |
| O1 | No action. The project owner decided to keep four repos (D2). CORE-19, [CLI-20](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m4-release) and [WEB-16](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) decrease the cost |
| O2 | [LABELS-19](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers), [LABELS-21](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m5-later) |
| O3 | [LABELS-18](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| O4 | Done: CORE-23, [CLI-16](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| O5 | Done: [WEB-22](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| O6 | Done: [LABELS-20](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| O7 | Done: [WEB-15](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| O8 | [WEB-27](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m5-later) |
| O9 | No action. The standard demands these formats, and they are a few lines |
| O10 | No action. `JSON.parse` accepts duplicate keys, so we keep the own parser |
| O11 | No action. The three files have different owners, so we keep them |
| O12 | Done: CORE-6 |
| O13 | No action. A wallet can receive each type of permission, so we keep all of them |
| O14 | No action. The question before a hash is sent prevents the loss of a private key, so we keep it |

### Requirements

The items are in [the PRD](docs/PRD.md#4-requirements). A requirement that is not here has the status "Built", with no known gap.

| Item | Task |
|---|---|
| R1 | Done: CORE-21 |
| R5 | Done: [CLI-5](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m1-correct-and-honest-results), [WEB-2](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m1-correct-and-honest-results) |
| R7 | [LABELS-6](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers), [LABELS-7](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers). Done: CORE-17, [CLI-14](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m2-complete-reading), [WEB-12](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m2-complete-reading) |
| R9 | Done: CORE-7, [CLI-8](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m1-correct-and-honest-results), [WEB-6](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m1-correct-and-honest-results) |
| R10 | [LABELS-19](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers), [LABELS-21](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m5-later) |
| R11 | Done: CORE-4, CORE-5 |
| R12 | Done: CORE-10 |
| R14 | Done: CORE-15, [CLI-13](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m2-complete-reading), [WEB-11](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m2-complete-reading) |
| R15 | Done: CORE-16, [CLI-13](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m2-complete-reading), [WEB-11](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m2-complete-reading) |
| R16 | Done: [LABELS-2](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m2-complete-reading), [WEB-13](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m2-complete-reading) |
| R17 | [LABELS-12](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers), [LABELS-13](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers), [WEB-18](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| R18 | Done: [CLI-15](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| R19 | [LABELS-12](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers), [LABELS-13](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers), [LABELS-14](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| R22 | [CLI-1](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m1-correct-and-honest-results), [CLI-23](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m4-release). Done: [CLI-2](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m1-correct-and-honest-results) |
| R26 | [LABELS-3](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers), [LABELS-4](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers), [LABELS-5](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers), [LABELS-8](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers), [LABELS-9](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| R27 | Done: [LABELS-11](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| R28 | [WEB-14](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers). Done: [CLI-10](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m1-correct-and-honest-results), [WEB-7](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m1-correct-and-honest-results) |
| R32 | Done: [WEB-15](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| R33 | Done: [WEB-15](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| R34 | [WEB-17](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| R35 | Done: [WEB-16](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| R36 | CORE-2, CORE-27, CORE-28, [CLI-1](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m1-correct-and-honest-results), [CLI-20](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m4-release), [CLI-21](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m4-release), [CLI-22](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m4-release) |
| R37 | [WEB-24](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m4-release), [WEB-26](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m4-release) |
| S1 | Done: CORE-7, [WEB-6](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m1-correct-and-honest-results) |
| S3 | Done: CORE-4, [CLI-5](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m1-correct-and-honest-results), [WEB-2](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m1-correct-and-honest-results), [WEB-4](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m1-correct-and-honest-results) |
| S9 | Done: [CLI-3](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m1-correct-and-honest-results), [CLI-4](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m1-correct-and-honest-results), [CLI-26](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers), [CLI-25](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| S10 | Done: CORE-6, CORE-12, [CLI-6](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m1-correct-and-honest-results), [CLI-11](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m1-correct-and-honest-results), [WEB-3](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m1-correct-and-honest-results) |
| S11 | [LABELS-3](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers), [LABELS-4](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers), [LABELS-5](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers), [LABELS-6](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers), [LABELS-7](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers), [LABELS-8](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers), [LABELS-10](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |

### Open product questions

The questions are in [section 9 of the PRD](docs/PRD.md#9-open-product-questions).

| Question | Task |
|---|---|
| 1 | Done: CORE-13 |
| 2 | [WEB-14](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| 3 | [LABELS-10](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| 4 | [LABELS-19](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| 5 | [LABELS-17](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| 6 | Done: CORE-24 |
| 7 | [WEB-25](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m4-release) |
| 8 | CORE-26 |

### GitHub issues

| Issue | Task |
|---|---|
| [core issue 1](https://github.com/stellar-readback/readback-core/issues/1) | CORE-15 |
| [core issue 2](https://github.com/stellar-readback/readback-core/issues/2) | CORE-16 |
| [cli issue 1](https://github.com/stellar-readback/readback-cli/issues/1) | [CLI-15](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| [cli issue 2](https://github.com/stellar-readback/readback-cli/issues/2) | [CLI-4](https://github.com/stellar-readback/readback-cli/blob/main/ROADMAP.md#m1-correct-and-honest-results) |
| [labels issue 1](https://github.com/stellar-readback/readback-labels/issues/1) | [LABELS-3](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| [labels issue 2](https://github.com/stellar-readback/readback-labels/issues/2) | [LABELS-4](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| [labels issue 3](https://github.com/stellar-readback/readback-labels/issues/3) | [LABELS-5](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| [labels issue 4](https://github.com/stellar-readback/readback-labels/issues/4) | [LABELS-6](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| [labels issue 5](https://github.com/stellar-readback/readback-labels/issues/5) | [LABELS-7](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| [labels issue 6](https://github.com/stellar-readback/readback-labels/issues/6) | [LABELS-11](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| [labels issue 7](https://github.com/stellar-readback/readback-labels/issues/7) | [LABELS-12](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| [labels issue 8](https://github.com/stellar-readback/readback-labels/issues/8) | [LABELS-13](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| [web issue 1](https://github.com/stellar-readback/readback-web/issues/1) | [WEB-15](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| [web issue 2](https://github.com/stellar-readback/readback-web/issues/2) | [WEB-16](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |
| [web issue 3](https://github.com/stellar-readback/readback-web/issues/3) | [WEB-17](https://github.com/stellar-readback/readback-web/blob/main/ROADMAP.md#m3-reviews-quality-and-browsers) |

## Change log

| Date | Task | What changed |
|---|---|---|
| 2026-12-30 | None | Made this file |
| 2026-12-30 | CORE-4, CORE-5, CORE-6, CORE-14, CORE-15, CORE-16, CORE-17, CORE-22, CORE-27 | Added scaffold files: draft types, notes and `it.todo` tests. No task is complete, and no behavior changed |
| 2026-12-30 | None | CLI-3 and WEB-1 are done in their repos. Updated "Start here" and the coverage map (B16, E5, S9). Added the new tasks CLI-26 and WEB-29 |
| 2026-12-30 | CORE-21, CORE-34 | Ticked CORE-21 (V0 transaction test) and CORE-34 (replaced "SPEC section" comments in `tests/`). Noted that CORE-11 is paused pending human decision on `readback-web/tests/helpers/page.ts` |
| 2026-12-30 | CORE-4..12 | Implemented M1 core tasks: `unshownMembers` & `outsideFields` in `src/gaps.ts` (CORE-4, CORE-5), `descriptor_source_failed` & `tokenFailed` in `src/sources.ts` / `src/rpc.ts` (CORE-6), `tokenContract` & inline unverified mark (CORE-7), `authAddress` (CORE-8), `{Asset}` in `Add trustline` (CORE-9), updated `state_changed_since` text (CORE-10), Wasm hash verification in `fetchWasm` (CORE-11), and `fetchNetworkPassphrase` in `src/rpc.ts` (CORE-12) |
| 2026-12-30 | CORE-13..17 | Implemented M2 core tasks: recorded D26 (CORE-13), added `conditions` (`fee`, `memo`, `time`, `ledgers`, `sequence`, `extraSigners`) & `src/signers.ts` (CORE-14), explained classic `payment`, `createAccount`, `changeTrust`, `setOptions`, `accountMerge` in `src/operations/` (CORE-15, CORE-16), and added `delegates` tree on `AuthEntryView` in `src/delegates.ts` (CORE-17) |
| 2026-12-30 | CORE-6, CORE-20, CORE-35 | Audit of M1 and M2. Corrected CORE-6: a failed request for only the scale of a token now also gives `tokenFailed`. Done: the text of `bad_xdr` (CORE-20) and `Line.extreme` (CORE-35, new). Updated `docs/ARCHITECTURE.md`, `docs/ARCHITECTURE_ESSENTIALS.md`, `docs/FLOW.md`, `docs/PRD.md`, the README and "Start here", which still described the state before M1 |
| 2026-12-30 | CORE-16 | Corrected: for a value that the code does not know, the note said only that the operation is not a contract call. `OperationView.unexplainedReason` and the note now give the reason |
| 2026-12-31 | CORE-29 | Done: added `.github/dependabot.yml` for weekly npm and GitHub Actions updates and recorded D27 in `docs/Decision.md` |
| 2026-12-31 | CORE-22 | Done: recorded real archived mainnet contract RPC fixture (`tests/fixtures/rpc/archived-contract.json`, CAP-62 Hot Archive `liveUntilLedgerSeq: 0`) and verified `src/rpc.ts` and `en.reasons.contract_unresolved` handle it accurately |
| 2026-12-31 | CORE-31 | Done: sampled 634 mainnet Soroban invocations across 25 time-stratified ledgers (`66272650..66284650`) and recorded current-state coverage (438/634 = 69.1%) and historical B4 frequency (452/634 = 71.3%) with date, sample size, and method in `docs/PRD.md` section 7 |
| 2026-12-31 | CORE-18, CORE-19, CORE-23, CORE-24, CORE-27, CORE-33 | Done: batched `getLedgerEntries` (`Resolver.contracts`), default 200-contract limit (`too_many_contracts`), `AbortSignal` cancellation, and `fetchLatestLedger` (CORE-18); removed "Swap tokens" from core `en.intents` (CORE-23); documented SEP upgrade steps in `docs/ARCHITECTURE.md` section 13 (CORE-24); added `npm run test:package` (CORE-27), sibling CI test job (CORE-19), and non-blocking `ROADMAP.md` PR warning (CORE-33) |
| 2026-12-31 | CORE-18, CORE-33 | Corrected CORE-18: one ledger entry that cannot be read, or code with a different hash, removed the explanation of each call in the transaction. Now it affects only its own contract. CORE-33: the check now runs in all four repos |
| 2026-12-31 | CORE-18, CORE-23, CORE-29, CORE-33 | The project owner accepted the limit of 200 contracts (D28), the English texts in the CLI (D29), the roadmap warning in CI, and Dependabot without major versions of `@types/node` (D27) |
| 2026-12-31 | [LABELS-6](https://github.com/stellar-readback/readback-labels/blob/main/ROADMAP.md) | The project owner accepted a repeated build as evidence for `auth` (D30) |
| 2026-12-31 | CORE-36..38 | Explained path payments and offers (CORE-36), gave a network failure its own reason `contract_source_failed` (CORE-37), and corrected the largest unsigned number and the sentence with only the first action (CORE-38). Added D31. Removed old statements from section 8 of the PRD and added a second measurement |
| 2026-12-31 | CORE-39 | CI selects the branch of each sibling. Corrected two old statements about the CI in `AGENTS.md` and `docs/ARCHITECTURE.md` |
| 2026-12-31 | None | Added reusable conformance test kit (`kit/`) and `npm run conformance` for running `tests/fixtures/public-cases` against any JS/TS reader |
| 2027-01-01 | None | Solved issues `#18`–`#26`: classic operation readers (`manageData`, claimable balances, trustline flags, clawback, sponsorship, liquidity pools, Soroban footprint TTL/restore, `bumpSequence`), RPC retry on 429/502/503/504, and deduplicated abort helper in `src/read.ts` |
| 2026-12-31 | CORE-3 | Contributors do not change this file now. Added setup steps, a picture or an example, and links to the README and `CONTRIBUTING.md`. Private security reports are on in the four repos. CORE-3 stays open until a person is named |
