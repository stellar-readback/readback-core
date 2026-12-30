# Test of the packed file

Scaffold for CORE-27. There is nothing here yet. Task: [ROADMAP.md](../../ROADMAP.md#m4-release).

What belongs here: a test that runs `npm pack`, installs the file in an empty folder and imports `stellar-readback` and `stellar-readback/rpc`.

- It is not a unit or integration test, because it needs an installation from npm. It gets its own script in `package.json`.
- It must fail if one of the two entry points cannot be imported.
