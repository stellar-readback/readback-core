// PRD R16 (phrases) and S1 (words that are not permitted)
import { describe, expect, it } from "vitest";
import { en, type InvocationView, type Line, type PhrasePack, type ReasonCode, sentenceParts, toSentence } from "../../src/index.ts";
import { ALICE, TOKEN, USDC } from "../helpers/build.ts";

const REASONS: ReasonCode[] = [
  "no_descriptor", "invalid_descriptor", "descriptor_source_failed", "contract_unresolved", "contract_source_failed", "state_changed_since", "spec_missing",
  "argument_mismatch", "decimals_disagree", "bad_symbol", "bad_timestamp", "enum_unlisted", "asset_mismatch",
  "sac_function_not_covered", "no_auth_path", "not_authorizer", "legacy_root_not_described", "legacy_preimage",
  "unsupported_credentials", "too_many_contracts",
];

const pack = (sentence?: string): PhrasePack => ({
  locale: "xx", name: "Test", reviewed: false,
  intents: { "Send tokens": { title: "Title", ...(sentence === undefined ? {} : { sentence }) } },
  labels: {},
  reasons: Object.fromEntries(REASONS.map((code) => [code, `reason ${code}`])) as Record<ReasonCode, string>,
});
const view = (fields: Record<string, string> = { Amount: "5 XLM", Recipient: "GB" }, intent = "Send tokens"): InvocationView => ({
  contract: "C", functionName: "f", raw: [], described: true, intent, omitted: 0,
  fields: Object.entries(fields).map(([label, value]): Line => ({ label, value })),
});
const SENTENCE = "Send {Amount} to {Recipient}";

describe("a sentence that repeats for each action", () => {
  const actions = (more?: string): PhrasePack => ({
    ...pack(), intents: { "Send tokens": { title: "Title", sentence: "Action 1: {Action 1} {Amount 1}", ...(more === undefined ? {} : { more }) } },
  });
  const MORE = ". Action #: {Action #} {Amount #}";
  const three = { "Action 1": "Supply", "Amount 1": "8 USDC", "Action 2": "Supply", "Amount 2": "42 XLM", "Action 3": "Borrow", "Amount 3": "10 EURC" };

  it("shows each action, so that a loan is not only in the list below", () => {
    expect(toSentence(view(three), actions(MORE))).toBe("Action 1: Supply 8 USDC. Action 2: Supply 42 XLM. Action 3: Borrow 10 EURC");
  });

  it("stops after the last action, and works without `more`", () => {
    expect(toSentence(view({ "Action 1": "Supply", "Amount 1": "8 USDC" }), actions(MORE))).toBe("Action 1: Supply 8 USDC");
    expect(toSentence(view(three), actions())).toBe("Action 1: Supply 8 USDC");
  });

  it("does not read a value as a template", () => {
    expect(toSentence(view({ ...three, "Amount 2": "{Action 1} #" }), actions(MORE))).toContain("Action 2: Supply {Action 1} #. Action 3");
  });

  it("stops when a template has no field and no number", () => {
    expect(toSentence(view(three), actions(" and more"))).toBe("Action 1: Supply 8 USDC");
  });
});

describe("the largest possible amount in a sentence", () => {
  const largest = (value: string): InvocationView => ({
    contract: "C", functionName: "f", raw: [], described: true, intent: "Send tokens", omitted: 0,
    fields: [{ label: "Amount", value, extreme: "largest" }, { label: "Recipient", value: "GB" }],
  });

  it("has words in place of the digits, and keeps the name of the token", () => {
    expect(toSentence(largest("1844674407370.9551615 XLM"), { ...pack(SENTENCE), largest: "all possible" })).toBe("Send all possible XLM to GB");
  });

  it("keeps the digits when the pack has no words for it, or when there is no token name", () => {
    expect(toSentence(largest("9 XLM"), pack(SENTENCE))).toBe("Send 9 XLM to GB");
    expect(toSentence(largest("9"), { ...pack(SENTENCE), largest: "all possible" })).toBe("Send 9 to GB");
  });
});

describe("toSentence", () => {
  it("fills the placeholders", () => {
    expect(toSentence(view(), pack(SENTENCE))).toBe("Send 5 XLM to GB");
  });

  it("fills a placeholder that occurs two times, and labels with spaces and brackets", () => {
    expect(toSentence(view({ "Expires (ledger)": "9" }), pack("{Expires (ledger)} and {Expires (ledger)}"))).toBe("9 and 9");
  });

  it("gives the title if a field is missing", () => {
    expect(toSentence(view({ Amount: "5 XLM" }), pack(SENTENCE))).toBe("Title");
  });

  it("gives the title if there is no sentence", () => {
    expect(toSentence(view(), pack())).toBe("Title");
  });

  it("gives the English intent if the pack does not know it", () => {
    expect(toSentence(view({}, "Plant seeds"), pack(SENTENCE))).toBe("Plant seeds");
  });

  it.each(["constructor", "toString", "__proto__"])("the intent %s is not found by accident", (intent) => {
    expect(toSentence(view({}, intent), pack(SENTENCE))).toBe(intent);
  });

  it.each(["{constructor}", "{toString}", "{__proto__}"])("the placeholder %s is not found by accident", (sentence) => {
    expect(toSentence(view(), pack(sentence))).toBe("Title");
  });

  it("a value cannot add a placeholder", () => {
    expect(toSentence(view({ Amount: "{Recipient}", Recipient: "{Amount}" }), pack(SENTENCE))).toBe("Send {Recipient} to {Amount}");
  });

  it.each(["$&", "$1", "$$", "$`", "$'"])("a value with %s stays as it is", (value) => {
    expect(toSentence(view({ Amount: value, Recipient: "GB" }), pack(SENTENCE))).toBe(`Send ${value} to GB`);
  });

  it.each(REASONS)("a raw call gives the text of the pack for %s", (reason) => {
    const raw: InvocationView = { contract: "C", functionName: "f", raw: [], described: false, reason, reasonText: "English text" };
    expect(toSentence(raw, pack(SENTENCE))).toBe(`reason ${reason}`);
  });

  it("marks an unverified token with its short contract ID in toSentence and sentenceParts (CORE-7)", () => {
    const unverifiedView: InvocationView = {
      contract: TOKEN,
      functionName: "transfer",
      raw: [],
      described: true,
      intent: "Send tokens",
      omitted: 0,
      fields: [
        { label: "Amount", value: "100 POOL", unverified: true, tokenContract: TOKEN },
        { label: "Recipient", value: "GB" },
      ],
    };
    const shortId = `${TOKEN.slice(0, 4)}…${TOKEN.slice(-4)}`;
    const expected = `Send 100 POOL (unverified, ${shortId}) to GB`;
    expect(toSentence(unverifiedView, pack(SENTENCE))).toBe(expected);
    const joined = sentenceParts(unverifiedView, pack(SENTENCE)).map((part) => (typeof part === "string" ? part : part.value)).join("");
    expect(joined).toBe(expected);
  });

  it("substitutes {Asset} from assetLabel for Add trustline and falls back to title if missing (CORE-9)", () => {
    const trustView: InvocationView = {
      contract: TOKEN,
      functionName: "trust",
      raw: [],
      assetLabel: USDC,
      described: true,
      intent: "Add trustline",
      omitted: 0,
      fields: [{ label: "Account", value: ALICE }],
    };
    expect(en.intents["Add trustline"]?.sentence).toBe("Let {Account} hold {Asset}");
    expect(toSentence(trustView, en)).toBe(`Let ${ALICE} hold ${USDC}`);
    const joined = sentenceParts(trustView, en).map((part) => (typeof part === "string" ? part : part.value)).join("");
    expect(joined).toBe(`Let ${ALICE} hold ${USDC}`);

    const noAsset: InvocationView = { ...trustView, assetLabel: undefined };
    expect(toSentence(noAsset, en)).toBe("Add trustline");
  });
});

describe("the English pack", () => {
  const sentences = Object.values(en.intents).flatMap(({ title, sentence }) => [title, sentence ?? ""]);

  it("has a text for each reason and no other reason", () => {
    expect(Object.keys(en.reasons).sort()).toEqual([...REASONS].sort());
    for (const text of Object.values(en.reasons)) expect(text.trim()).not.toBe("");
  });

  it("is English and has no empty text", () => {
    expect(en.locale).toBe("en");
    for (const text of [...Object.values(en.labels), ...Object.values(en.intents).map((phrase) => phrase.title)]) expect(text.trim()).not.toBe("");
  });

  it("is not marked as reviewed: change this test only after a person checks the pack", () => {
    expect(en.reviewed).toBe(false);
  });

  it("does not say safe, trusted or verified contract", () => {
    const all = [...sentences, ...Object.values(en.reasons), ...Object.values(en.labels)].join("\n");
    expect(all).not.toMatch(/\bsafe(ly)?\b|\btrusted\b|\bverified contract\b/i);
  });

  it("does not say you in a sentence", () => {
    // A placeholder is a label key, such as {You pay}. The person does not see it.
    expect(sentences.join("\n").replace(/\{[^}]*\}/g, "")).not.toMatch(/\byou(r|rs)?\b/i);
  });

  it("state_changed_since explains that contract data changed and code may have changed too (CORE-10)", () => {
    expect(en.reasons.state_changed_since).toMatch(/data/i);
    expect(en.reasons.state_changed_since).toMatch(/code/i);
  });

  it("contains only the four built-in Stellar asset intents and not Swap tokens (CORE-23)", () => {
    expect(Object.keys(en.intents).sort()).toEqual([
      "Add trustline",
      "Approve token spending",
      "Burn tokens",
      "Send tokens",
    ]);
    expect(en.intents["Swap tokens"]).toBeUndefined();
  });
});
