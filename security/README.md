# Malware check

This folder has the scanner that runs on each pull request of the four Readback repos. It is not a part of the npm package.

The scanner comes from the `main` branch of this repo. It reads a pull request as data. It does not install, build or run a file of the pull request.

## What it does

| Result | Examples |
|---|---|
| **Not permitted**: the check fails for everybody | A program that is already built, an archive, a link to a different file, hidden characters in code, a command that npm runs by itself at an install, a package from a different server, a package without a hash, a package that [OSV](https://osv.dev) lists as malware |
| **A maintainer must look**: the check fails for a change from a fork until a maintainer approves it | A change of a workflow, a command, a package, a build configuration or the instructions for coding agents, a package version that is less than 7 days old, code that starts a program or runs text as code, a new server name in the code, a file that is not text |

One time each week, and when a maintainer starts it, the check compares all packages with the OSV list again.

## For a maintainer

1. Read each place that the check names.
2. If all are correct, approve the pull request on GitHub. The approval is only for the newest commit.
3. Run the failed job again. If the author adds a commit, do these steps again.

A branch in this repo needs write access, so "a maintainer must look" is only a warning there.

## The rule on GitHub

GitHub blocks the event `pull_request_target` in public repos. The organization has one Actions policy, "Malware check on pull requests", that permits it only for `.github/workflows/malware.yml` in the four repos. Without this policy, the check does not start.

The event is dangerous if a job runs code of a pull request. Never add a step to this check that installs, builds or runs a file of the change, and do not give it a secret or more rights.

## Limits

No scanner finds all malware. A person must read each change before a merge, also when this check passes.

## Files

| File | Task |
|---|---|
| `scan.ts` | The command |
| `file-rules.ts` | Rules for one file |
| `package-rules.ts` | Rules for `package.json` and `package-lock.json` |
| `registry.ts` | Asks OSV and the npm registry about package names and versions |
| `git.ts` | Reads the change from the git database |
| `approval.ts` | Finds the approval of a maintainer |
| `report.ts` | The messages on GitHub |
