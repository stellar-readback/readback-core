# Recorded answers of an RPC server

Scaffold for CORE-22. There is nothing here yet. Task: [ROADMAP.md](../../../ROADMAP.md#m3-reviews-quality-and-browsers).

What belongs here: exact answers of a real RPC server, as JSON, for cases that `FakeLedger` does not know. The first one is a contract whose data is archived.

- One file for each case. The name says the case, for example `archived-contract.json`.
- Each file has the request, the answer, the date and the network. Do not change the answer by hand.
- Use only public contract data. Put no key and no server address with a token in a file.
