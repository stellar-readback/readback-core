# How to help

Thank you for your interest. Small changes are welcome, and corrections of words are as useful as code.

1. Choose an open issue, and write a comment that you want to do it. A maintainer gives it to you. For a small correction, no issue is necessary. For a large change with no issue, open one before you start.
2. Fork this repo, and make your change on a branch.
3. Run the checks below.
4. Open a pull request. Say what you changed and how you checked it.

A [malware check](security/README.md) reads each pull request. If it says that a maintainer must look at a place, you do not need to do anything.

You do not need to change `ROADMAP.md`. A maintainer updates it after the merge, so pull requests do not conflict there. If you find a different problem, open an issue for it.

If something is not clear, ask in the issue.

For the place of each file, see [project structure](docs/project_structure.md). If you use an AI agent, it must follow [AGENTS.md](AGENTS.md) and [Constraints.md](docs/Constraints.md).

## Set up

You need Node 22.18 or later.

```sh
git clone https://github.com/<your name>/readback-core
cd readback-core && npm ci
```

## Checks

```sh
npm run build
npm run typecheck
npm run lint
npm test
```

This repo uses no sibling repo.

## Rules for this repo

- The [draft standard](https://github.com/stellar/stellar-protocol) decides what is correct. If you change a rule, name its section in your pull request.
- If a check is not certain, the result must be the raw call with a reason. Never show a guess.
- Use `bigint` for amounts.

Add a test when you change behavior. Add a line to `CHANGELOG.md` when users can see the change. Your contribution has the Apache-2.0 license.
