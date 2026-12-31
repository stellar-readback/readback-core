import type { InvocationView, Line, ReasonCode } from "./types.ts";

export interface PhraseIntent {
  title: string;
  /** "{Label}" is the place of a field. */
  sentence?: string;
  /** Text that repeats after `sentence`, for 2, 3 and so on, while the call has these fields. "#" is the number. */
  more?: string;
}

export interface PhrasePack {
  locale: string;
  name: string;
  /** True only when a person who knows the language checked the pack. */
  reviewed: boolean;
  /** Key: the English intent. */
  intents: Record<string, PhraseIntent>;
  /** Key: the English label. */
  labels: Record<string, string>;
  reasons: Record<ReasonCode, string>;
  /** Replaces the digits of the largest possible amount in a sentence. The fields always keep the exact number. */
  largest?: string;
}

const same = (...labels: string[]): Record<string, string> => Object.fromEntries(labels.map((l) => [l, l]));

export const en: PhrasePack = {
  locale: "en",
  name: "English",
  reviewed: false,
  largest: "the largest possible amount of",
  intents: {
    "Send tokens": { title: "Send tokens", sentence: "Send {Amount} to {Recipient}" },
    "Approve token spending": {
      title: "Approve token spending",
      sentence: "Let {Spender} spend up to {Allowance} from {Owner}",
    },
    "Burn tokens": { title: "Burn tokens", sentence: "Destroy {Amount} from {From}" },
    "Add trustline": { title: "Add trustline", sentence: "Let {Account} hold {Asset}" },
  },
  labels: same(
    "Amount", "Recipient", "From", "Spender", "Allowance", "Expires (ledger)", "Owner", "Account", "Asset",
    "You pay", "Min. received", "Fee",
  ),
  reasons: {
    no_descriptor: "No label file describes this call. Only the raw call is shown.",
    invalid_descriptor: "The label file for this call has errors, so it is not used.",
    descriptor_source_failed: "The label source did not answer, so this call cannot be explained.",
    contract_unresolved: "The code of this contract could not be found, so the call cannot be explained.",
    contract_source_failed: "The network server gave no usable answer, so the code of this contract is not known.",
    state_changed_since: "The data of this contract changed after the transaction, and its code may have changed too.",
    spec_missing: "The contract does not publish a readable interface, so its label file cannot be checked.",
    argument_mismatch: "The values in this call do not fit the label file.",
    decimals_disagree: "Two sources give different scales for the token, so the amount is not clear.",
    bad_symbol: "The token gives a name with characters that are not permitted.",
    bad_timestamp: "A time in this call is not a possible date.",
    enum_unlisted: "This call uses an option that the label file does not list.",
    asset_mismatch: "The contract claims to be a Stellar asset, but its ID does not match that asset.",
    sac_function_not_covered: "Readback has no explanation for this function of a Stellar asset.",
    no_auth_path: "The label file does not say who must approve this call.",
    not_authorizer: "The account in this call is not the account that gives permission.",
    legacy_root_not_described: "The first call of this permission is not explained, so the calls below it are not explained.",
    legacy_preimage: "This is an old type of permission that does not name the account, so it is not explained.",
    unsupported_credentials: "Readback does not know this type of permission.",
    too_many_contracts: "This transaction calls more contracts than Readback reads at once, so this call is shown raw.",
  },
};

const lookup = <T>(table: Record<string, T>, key: string): T | undefined =>
  Object.hasOwn(table, key) ? table[key] : undefined;

const shortContract = (id: string): string => `${id.slice(0, 4)}…${id.slice(-4)}`;

/**
 * The sentence in parts: text, or the field that fills a placeholder. A user interface can use
 * this to show a long address in a short form, or to mark an unverified token name.
 */
export function sentenceParts(view: InvocationView, pack: PhrasePack): (string | Line)[] {
  if (!view.described) return [lookup(pack.reasons, view.reason) ?? view.reasonText];
  const phrase = lookup(pack.intents, view.intent);
  if (!phrase) return [view.intent];
  const parts = phrase.sentence ? fillTemplate(phrase.sentence, view, pack.largest) : null;
  if (!parts) return [phrase.title];
  // Without a numbered field, the text would repeat for ever.
  if (!phrase.more || !/\{[^{}]*#[^{}]*\}/.test(phrase.more)) return parts;
  for (let n = 2; ; n += 1) {
    const next = fillTemplate(phrase.more.replaceAll("#", String(n)), view, pack.largest);
    if (!next) return parts;
    parts.push(...next);
  }
}

/** The largest possible amount is a request for "all", or "no limit". Its digits look like a real amount in a sentence. */
function lineParts(line: Line, largest: string | undefined): (string | Line)[] {
  const token = line.value.indexOf(" ");
  if (line.extreme !== "largest" || largest === undefined || token < 0) return [line];
  return [`${largest} `, { ...line, value: line.value.slice(token + 1) }];
}

/** A template with its fields filled in, or null when the call does not have one of the fields. */
function fillTemplate(
  template: string, view: Extract<InvocationView, { described: true }>, largest: string | undefined,
): (string | Line)[] | null {
  const parts: (string | Line)[] = [];
  // One pass over the template. A value is never read again, so it cannot add a placeholder.
  for (const piece of template.split(/(\{[^{}]*\})/)) {
    if (!/^\{[^{}]*\}$/.test(piece)) {
      if (piece !== "") parts.push(piece);
      continue;
    }
    const name = piece.slice(1, -1);
    const line = view.fields.find((f) => f.label === name);
    if (line) {
      parts.push(...lineParts(line, largest));
      if (line.unverified && line.tokenContract !== undefined) {
        parts.push(` (unverified, ${shortContract(line.tokenContract)})`);
      }
      continue;
    }
    if (name === "Asset" && view.assetLabel !== undefined) {
      parts.push(view.assetLabel);
      continue;
    }
    return null;
  }
  return parts;
}

/** One sentence for a call. For a call that is not explained, the reason. */
export function toSentence(view: InvocationView, pack: PhrasePack): string {
  return sentenceParts(view, pack).map((part) => (typeof part === "string" ? part : part.value)).join("");
}
