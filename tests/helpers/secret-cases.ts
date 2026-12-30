// Texts with and without a secret. readback-cli and readback-web have their own copy of the rules, and both test them
// with this list. Thus a change in one copy that gives a different answer makes a test fail.
import { Keypair } from "@stellar/stellar-sdk";
import { ALICE, APP } from "./build.ts";

// The public test phrase of BIP-39 (entropy 7f7f…), and 24 words of its word list
const WORDS_12 = "legal winner thank year wave sausage worth useful legal winner thank yellow";
const WORDS_24 = `${WORDS_12.replace("yellow", "year")} wave sausage worth useful legal winner thank year wave sausage worth title`;

export interface SecretCase { name: string; text: string; secret: boolean }

export function secretCases(key = Keypair.random().secret()): SecretCase[] {
  const wrong = `${key.slice(0, 30)}${key[30] === "A" ? "B" : "A"}${key.slice(31)}`;
  const yes: [string, string][] = [
    ["a key", key],
    ["a key in lower case", key.toLowerCase()],
    ["a key with space around it", `\n  ${key}\t`],
    ["a key in groups of 4", key.replace(/(.{4})/g, "$1 ")],
    ["a key on two lines", `${key.slice(0, 28)}\n${key.slice(28)}`],
    ["a key divided by /", `${key.slice(0, 28)}/${key.slice(28)}`],
    ["a key divided by -", `${key.slice(0, 28)}-${key.slice(28)}`],
    ["a key in a sentence", `my key is ${key} please help`],
    ["a key after a colon", `secret:${key}`],
    ["a key after a public key", `${ALICE} ${key}`],
    ["a key with one wrong character", wrong],
    ["12 words", WORDS_12],
    ["24 words", WORDS_24],
    ["12 words in capital letters", WORDS_12.toUpperCase()],
    ["12 words on 12 lines", WORDS_12.replaceAll(" ", "\n")],
    ["12 words with commas", WORDS_12.replaceAll(" ", ", ")],
    ["12 words with numbers", WORDS_12.split(" ").map((word, index) => `${index + 1}. ${word}`).join(" ")],
    ["12 words after some text", `my words: ${WORDS_12}`],
  ];
  const no: [string, string][] = [
    ["a public key", ALICE],
    ["a contract ID", APP],
    ["a hash", "0a".repeat(32)],
    ["a word", "hello"],
    ["11 words", WORDS_12.split(" ").slice(0, 11).join(" ")],
    ["a longer text with the letters of a key and a wrong checksum", `AAAA${"S".repeat(60)}AAAA`],
  ];
  return [
    ...yes.map(([name, text]) => ({ name, text, secret: true })),
    ...no.map(([name, text]) => ({ name, text, secret: false })),
  ];
}
