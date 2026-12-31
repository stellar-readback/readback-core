# Conformance test kit

This runner gives every public test case of the draft SEP "Contract Display Descriptors" (`tests/fixtures/public-cases`) to any JavaScript or TypeScript reader and reports `pass`, `fail`, or `not_supported` for each case.

## Run it against Readback

```sh
npm run conformance
npm run conformance -- --json
```

Exit code `0` means zero failures (`not_supported` does not fail). Exit code `1` means one or more cases disagreed.

## Connect a different reader

Create an ES module that exports a default `ReaderAdapter` (see [`readback-adapter.ts`](readback-adapter.ts) for a complete example):

```ts
import type { ReaderAdapter } from "./kit/runner.ts";

const myReader: ReaderAdapter = {
  name: "my-clear-sign-reader",
  async readTransaction(envelopeXdr, ctx) {
    // Call your reader here using ctx.resolver, ctx.descriptors, and ctx.networkPassphrase.
    return { supported: false, reason: "Not implemented yet" };
  },
  async readInvocation(call, ctx) {
    // Return { supported: true, value: { contract, functionName, described, raw, ... } }
    return { supported: false };
  },
  async readAuthPreimage(preimageXdr, ctx) {
    return { supported: false };
  },
};

export default myReader;
```

Run the kit against your adapter:

```sh
npm run conformance -- --adapter ./path/to/my-adapter.ts
npm run conformance -- --adapter ./path/to/my-adapter.ts --json
```

### Normalization rules

To compare readers fairly across formatting preferences:
- Issued assets in amounts use `CODE:ISSUER` (for example `5 USDC:G...`).
- Unverified token fields set `unverified: true` on the field object rather than appending `(unverified)` to `value`.
- Failed calls set `described: false`, omit `intent`/`fields`, and give a `ReasonCode` matching `src/types.ts`.

## Add a new test case

Do not edit `tests/fixtures/public-cases/` directly (those files are an unmodified copy of the upstream public suite). To test extra cases:

1. Copy the folder structure (`cases/`, `specs/`, `real/`, `descriptors/`) into a new directory.
2. Add your `<case-name>.json` file under `cases/` with `contracts`, `tokens`, `descriptors`, input (`transaction`, `invocation`, or `auth`), and `expected`.
3. Run the runner against your folder:

```sh
npm run conformance -- --cases ./path/to/my-cases
```
