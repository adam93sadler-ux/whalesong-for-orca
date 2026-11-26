import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultRules, speakable } from "../src/speech.ts";

test("long code blocks are pointed at, once in full", () => {
  const out = speakable("Here:\n\n```ts\nconst a = 1;\nconst b = 2;\n```\n\nAnd:\n\n```\nx\ny\n```\n");
  assert.match(out, /See the code snippet in the chat\./);
  assert.match(out, /Another code snippet\./);
  assert.doesNotMatch(out, /const a/);
});

test("one-line code blocks are read", () => {
  assert.match(speakable("Run:\n\n```sh\nnpm test\n```\n"), /npm test/);
});

test("code can be read in full", () => {
  assert.match(speakable("```\nconst a = 1;\nconst b = 2;\n```", { ...defaultRules, code: "read" }), /const a = 1;\nconst b = 2;/);
});

test("links say their site and point at the chat once", () => {
  const out = speakable("See https://github.com/stablyai/orca/blob/main/docs/x.md and https://www.example.org/a?b=c.");
  assert.equal(out, "See github.com (the full link is in the chat) and example.org.");
});

test("markdown links keep their words", () => {
  assert.equal(speakable("Open [the docs](https://example.com/docs) now."), "Open the docs now.");
});

test("links can be read in full, untouched by the path rule", () => {
  const url = "https://github.com/stablyai/orca/blob/main/src/x.ts";
  assert.equal(speakable(`At ${url}`, { ...defaultRules, links: "read" }, false), `At ${url}`);
});

test("paths say their file name", () => {
  assert.equal(speakable("Edit /workspace/Orca/src/worker.ts first.", defaultRules, false), "Edit worker.ts first.");
  assert.equal(speakable("See `src/sources/chat.ts`.", defaultRules, false), "See chat.ts.");
});

test("hashes and UUIDs are mentioned, ordinary words are not", () => {
  assert.equal(
    speakable("Commit 7e0b47b37dd029940197d116f090a67b07642579 fixed session e4844344-0d46-4fdc-a6a0-8b980302ff21.", defaultRules, false),
    "Commit an ID (see the chat) fixed session an ID.",
  );
  assert.equal(speakable("A decade of feedback.", defaultRules, false), "A decade of feedback.");
});

test("long inline code is a snippet, short inline code is a word", () => {
  assert.equal(speakable("Use `npm test` here.", defaultRules, false), "Use npm test here.");
  assert.match(speakable("Run `codewhale exec --auto --provider cheaperinference --model x \"task\"` now."), /a code snippet \(see the chat\)/);
});

test("tables can be mentioned", () => {
  const md = "| a | b |\n| - | - |\n| 1 | 2 |\n";
  assert.match(speakable(md, { ...defaultRules, tables: "mention" }), /There's a table here/);
});
