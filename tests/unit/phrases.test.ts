// PRD R16 (phrases) and S1 (words that are not permitted)
import { describe, expect, it } from "vitest";
import { en, type InvocationView, type Line, type PhrasePack, type ReasonCode, sentenceParts, toSentence } from "../../src/index.ts";
import { ALICE, TOKEN, USDC } from "../helpers/build.ts";

const REASONS: ReasonCode[] = [
  "no_descriptor", "invalid_descriptor", "descriptor_source_failed", "contract_unresolved", "state_changed_since", "spec_missing",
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
