# Security Policy

Please do not open a public issue for a security problem.

## Reporting a Vulnerability

Report security vulnerabilities privately through GitHub Security Advisories:

- https://github.com/stellar-readback/readback-core/security/advisories/new

Only the maintainers can see private advisories. Include what you found, steps to reproduce, and the possible impact. Never put a real secret key in a report.

## Disclosure and Response Policy

- We acknowledge private vulnerability reports within 7 days.
- We coordinate disclosure and publish a security advisory after a fix is released (targeting a 90-day disclosure window).
- Only the newest version receives security fixes. No outside audit of this project exists.

## Scope

Problems that are important here:

- a call that Readback explains incorrectly, or a hidden value that it does not mention
- a label file, a token name or network data that can change what the reader sees
- a pasted transaction or secret that leaves the computer

## Known Upstream Advisories

- `npm audit` may flag transitive `axios` advisories pulled in by `@stellar/stellar-sdk`. Readback does not import or call `axios` (it uses native `fetch` in `stellar-readback/rpc` and only XDR/StrKey primitives from `@stellar/stellar-sdk`). Dependabot tracks `@stellar/stellar-sdk` weekly to adopt upstream fixes as soon as they ship.
