# Recorded answers of an RPC server

Exact answers of a real RPC server, as JSON, for cases that `FakeLedger` does not know.

## Files

- `archived-contract.json` — Mainnet `getLedgerEntries` response for archived Soroswap pair token instance `CB46LMGJC7SYSH4C7SBNLV635OX5BSNQDGRR32NRXAV7N2AVNZMQUJ3A` (Stellar Protocol 30 Hot Archive, `liveUntilLedgerSeq: 0`).

## Rules

- One file for each case. The name says the case, for example `archived-contract.json`.
- Each file has the request, the answer, the date and the network. Do not change the answer by hand.
- Use only public contract data. Put no key and no server address with a token in a file.
