# Test of the packed file

`pack.mjs` runs `npm pack`, installs the generated tarball into an empty temporary directory, and verifies that both public entry points (`stellar-readback` and `stellar-readback/rpc`) import cleanly with their expected exports.

Run after `npm run build`:

```bash
node tests/package/pack.mjs
```

- It is separate from the Vitest unit and integration suites because it installs the packed tarball with `npm install`.
- It exits non-zero if either entry point or its expected exports cannot be imported.
