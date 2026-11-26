/**
 * What is worth saying out loud. Agent replies are full of things nobody wants read to them: code,
 * long web addresses, file paths, commit hashes. By default each is replaced by a short spoken
 * pointer ("see the code snippet in the chat") so the listener knows something is there and where
 * to find it. Every rule can be switched to read the thing in full instead.
 *
 * Runs before `stripMarkdown`, on the raw Markdown, because fences and link syntax are what tell
 * code and links apart from prose.
 */

import { stripMarkdown } from "./text.ts";

export type SpeechRules = {
  /** Fenced code blocks. `mention` says there is one; short one-liners are still read (see `shortCode`). */
  code: "mention" | "read" | "skip";
  /** One-line code blocks up to this many characters are read even when `code` is `mention`. 0 = never. */
  shortCode: number;
  /** Web addresses: `domain` says only the site ("github.com"). */
  links: "domain" | "read" | "skip";
  /** File paths: `name` says only the last part ("worker.ts"). */
  paths: "name" | "read";
  /** Commit hashes, UUIDs and similar strings of letters and digits. */
  ids: "mention" | "read";
  /** Markdown tables: `mention` says there is one, `read` reads it row by row. */
  tables: "mention" | "read";
};

export const defaultRules: SpeechRules = {
  code: "mention",
  shortCode: 60,
  links: "domain",
  paths: "name",
  ids: "mention",
  tables: "read",
};

/** Inline code longer than this is a snippet, not a word, and is mentioned like a block. */
const LONG_INLINE_CODE = 48;

const FENCE = /^[ \t]{0,3}(```+|~~~+)[^\n]*\n([\s\S]*?)(?:^[ \t]{0,3}\1[ \t]*$|(?![\s\S]))/gm;
const URL = /\bhttps?:\/\/[^\s<>()\[\]"'`]+[^\s<>()\[\]"'`.,;:!?]/g;
const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
/** Hex runs of 12+ with at least one digit and one letter, so ordinary words never match. */
const HEX_ID = /\b(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{12,}\b/gi;
/** Absolute or home paths with at least two segments, or relative ones ending in a file name. */
const PATH = /(?<![\w/.:])(?:~|\.{1,2})?\/(?:[\w.@+-]+\/)+[\w.@+-]+\/?|\b(?:[\w@+-]+\/){2,}[\w.@+-]*\.\w{1,6}\b/g;
const TABLE = /(?:^[ \t]*\|.*\|[ \t]*\n){2,}/gm;

export function domainOf(url: string): string {
  try {
    return new globalThis.URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "a website";
  }
}

const fileName = (path: string) => path.replace(/\/+$/, "").split("/").pop() || path;

/**
 * Turns one reply into the text that gets spoken. Pointers say "in the chat" the first time and
 * stay short after that, so a reply with ten links does not repeat the same sentence ten times.
 */
export function speakable(markdown: string, rules: SpeechRules = defaultRules, strip = true): string {
  const said = { code: 0, link: 0, id: 0, table: 0 };
  let text = markdown.replace(/\r\n?/g, "\n");

  text = text.replace(FENCE, (_all, _fence: string, body: string) => {
    const code = body.replace(/\n+$/, "");
    const oneLiner = !code.includes("\n") && code.trim().length > 0 && code.trim().length <= rules.shortCode;
    if (rules.code === "read" || (rules.code === "mention" && oneLiner)) return `${code}\n`;
    if (rules.code === "skip") return "\n";
    return said.code++ ? "Another code snippet.\n" : "See the code snippet in the chat.\n";
  });

  if (rules.tables === "mention") {
    text = text.replace(TABLE, () => (said.table++ ? "Another table.\n" : "There's a table here; see it in the chat.\n"));
  }

  // Markdown links keep their words; only the address goes.
  text = text.replace(/(!?)\[([^\]]*)\]\((?:[^()\s]|\([^()]*\))+\)/g, (_all, _image: string, label: string) => label);

  // Inline code: short is a word to say, long is a snippet to point at.
  text = text.replace(/`([^`\n]+)`/g, (all, code: string) => {
    if (URL.test(code) || code.length <= LONG_INLINE_CODE || rules.code === "read") {
      URL.lastIndex = 0;
      return code;
    }
    URL.lastIndex = 0;
    if (rules.code === "skip") return "";
    return said.code++ ? "another snippet" : "a code snippet (see the chat)";
  });

  // Addresses are set aside first so the path and ID rules never rewrite part of one.
  const links: string[] = [];
  text = text.replace(URL, (url) => {
    links.push(url);
    return `\u0000${links.length - 1}\u0000`;
  });

  if (rules.paths === "name") text = text.replace(PATH, (path) => fileName(path));

  if (rules.ids === "mention") {
    const mention = () => (said.id++ ? "an ID" : "an ID (see the chat)");
    text = text.replace(new RegExp(`${UUID.source}|${HEX_ID.source}`, "gi"), mention);
  }

  text = text.replace(/\u0000(\d+)\u0000/g, (_all, n: string) => {
    const url = links[Number(n)];
    if (rules.links === "read") return url;
    if (rules.links === "skip") return "";
    const domain = domainOf(url);
    return said.link++ ? domain : `${domain} (the full link is in the chat)`;
  });

  return strip ? stripMarkdown(text) : text.trim();
}
