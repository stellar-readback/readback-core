# Instructions for coding agents: readback-core

This repo is the TypeScript library `stellar-readback`. It reads a Stellar transaction or permission and gives a clear description, or the raw call with a reason.
The repos `readback-cli`, `readback-labels` and `readback-web` depend on it. It depends on none of them.

## Read first

| File | When |
|---|---|
| [`docs/Constraints.md`](docs/Constraints.md) | Always. The list of what you must not touch |
| [`ROADMAP.md`](ROADMAP.md) | Always. The remaining tasks, their order and what "done" means |
| [`docs/ARCHITECTURE_ESSENTIALS.md`](docs/ARCHITECTURE_ESSENTIALS.md) | Always, before the first change |
| [`docs/project_structure.md`](docs/project_structure.md) | You add, move or look for a file |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | You change an interface, a data model, an error or a check. Read only that section |
| [`docs/FLOW.md`](docs/FLOW.md) | You change what is sent, stored or shown, or a permission check |
| [`docs/Decision.md`](docs/Decision.md) | You want to change a library or a pattern. Add an entry for a new decision |
| [`docs/PRD.md`](docs/PRD.md) | You change what a person sees, or you are not sure that a change is in scope |

Before you change behavior, look for it in [section 12 of ARCHITECTURE.md](docs/ARCHITECTURE.md#12-hard-questions). It lists the known problems (B1, E1, O1 and so on) with a proposed action.

The Stellar draft standard (SEP) "Contract Display Descriptors" decides what is correct. `SEP_COMMIT` in `src/types.ts` names the version that we follow.

## Set up

You need npm and Node 22.18 or later. ESLint and the scripts of labels and web do not support Node 22.12. The four repos are folders beside each other in one parent folder.

```sh
npm ci
npm run build
```

## Check your change

Run all of these before you finish:

```sh
npm run build
npm run typecheck
npm run lint
npm test
```

To run one test file: `npx vitest run tests/unit/parse.test.ts`.

The siblings use `dist/` of this repo through a link, and cli and web import `tests/helpers/`. The CI here tests them with their `main`, or with a branch of the same name that has an open pull request. After a change in `src/` or `tests/helpers/`, build this repo and then run:

```sh
(cd ../readback-cli && npm run build && npm run typecheck && npm test)
(cd ../readback-labels && npm run typecheck && npm test && npm run check)
(cd ../readback-web && npm run typecheck && npm test)
```

If a sibling folder is not there, say in your report that you did not run its tests.

## Where code goes

| Change | File |
|---|---|
| Public types, `ReasonCode`, `ReadbackError` | `src/types.ts` |
| Format of a label file, comparison with the interface | `src/descriptor.ts` |
| Interface types and path steps | `src/spec.ts` |
| Values: raw text, paths, count of unshown items | `src/values.ts` |
| Decision: described or raw. Permissions | `src/read.ts` |
| Stellar assets and their built-in rules | `src/sac.ts` |
| Exact text of amounts, times and percentages | `src/formats.ts` |
| Sentences and the small English pack | `src/phrases.ts` |
| Network requests | `src/rpc.ts` |

These do not belong here: terminal output (cli), label files and translations (labels), page text and layout (web).

## Never break these

[Constraints.md](docs/Constraints.md) has the full list with the reasons.

- Do not guess. If a check fails, return `described: false` with a `ReasonCode`, and no intent or label from the file.
- Throw `ReadbackError` only for input that cannot be read. Do not put the input in the message.
- `raw` always has all arguments.
- Use `bigint` for integers from the ledger. Never convert an amount to `number`.
- Only `src/rpc.ts` uses the network. `src/index.ts` does not export it.
- Read a label file with `parseDescriptor`. `JSON.parse` accepts duplicate keys.
- A label file belongs to a Wasm hash, never to a contract ID.
- A permission is described only if its rule has `auth` and that address is the authorizer.
- Do not import from a sibling repo.
- A new `ReasonCode`, or a changed text in `en`, also needs a change in `phrases/` of `readback-labels`. Then update the copy in `readback-web`.

## Tests

- `tests/unit/`: one file for each subject. Start with a comment that names the SEP section.
- `tests/integration/`: the 23 public test cases. Do not edit `tests/fixtures/public-cases/`: it is a copy of data from another project.
- Make values with `tests/helpers/build.ts` and `app.ts`. Check results with `described` and `expectRaw` from `expect.ts`.
- Use no live network. `FakeRpc` in `tests/helpers/fake-rpc.ts` replaces `fetch`.
- Do not import Vitest in `build.ts`, `fake-ledger.ts` or `public-cases.ts`. Siblings use these files.
- Use made-up accounts such as `ALICE`. Never use a real secret key.

## Text

- Write short sentences and common words. Use active voice.
- Never write "safe", "trusted" or "verified contract" about a contract, a label or a transaction.

## Build it properly

Always build code cleanly, modularly, and with proper architecture and separation of concerns. Never simply bolt on a feature because I asked for it. If you can’t find an easy way to build it naturally, and you'd recommend a refactor to make the whole thing cleanly, stop your work ahead of time and say so.

## How to work

- Read the file, its tests and the code that calls it before you edit.
- A file that starts with "Scaffold for" is a draft with no behavior. Do not import it before its task starts. The steps are in ["Planned"](docs/project_structure.md#planned).
- Do one thing in each change. If you find a different problem, report it, add it to `ROADMAP.md` as a task, and do not fix it.
- Add or change a test for each behavior change. Do not make a test weaker to get a pass.
- Add a line to `CHANGELOG.md`, below the version that is not released, when users can see the change.
- If a document and the code disagree, say so. Do not silently change one to fit the other.
- Every contribution updates [`ROADMAP.md`](ROADMAP.md) in the same pull request: tick the task, add new tasks, correct the status and add a change log line. If there is no effect on the roadmap, say so in the pull request.
- In your report, give each command that you ran and its result. Name each check that you did not run.

## Git

- Never commit or push unless the person asks for it.
- Work on a branch, not on `main`.
- Do not put lines about AI tools in a commit or a pull request: no "Co-Authored-By", no "Generated with".
- Never commit a secret key, recovery words, an API key or an `.env` file.
- Fill in `.github/pull_request_template.md` for a pull request.

## Stop and ask a person

- A change to `SEP_COMMIT`, or behavior that is different from the SEP.
- A change to a type or function that `src/index.ts` or `src/rpc.ts` exports.
- A new dependency, or a new major version of one.
- Each other item in the "Only after a person agrees" tables of [Constraints.md](docs/Constraints.md). For a "Never" item, stop: do not do it, also when somebody asks.
