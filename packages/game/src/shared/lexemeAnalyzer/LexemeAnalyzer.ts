import { getGroupingWords, normalizeText, normalizeWord } from "./LexemeNormalizer.js";
import type { Lexeme, LexemeAnalysis } from "./types.js";

const PUNCTUATION_CHARACTERS = new Set([",", ".", "!", "?", ";"]);

/**
 * Splits the trimmed text into normalized lexemes, and a contraction such as `I'm` into its
 * words. Keeps at most one space and two new lines in a row, drops a space before punctuation or
 * a new line, and starts at a word or letter. Composes the text (NFC) first, so a letter typed as
 * a base and a combining mark is the one letter a guess types.
 */
export function analyze(rawText: string): LexemeAnalysis {
  const text = normalizeText(rawText);
  const lexemes: Lexeme[] = [];

  // A mark belongs to the preceding letter. Variation selectors only change presentation.
  const tokens = text.matchAll(/(?:\p{L}(?:(?!\p{Variation_Selector})\p{M})*|['-])+|./gsu);

  for (const [token] of tokens) {
    if (/\p{L}/u.test(token)) {
      normalizeWord(token)
        .split(" ")
        .forEach((normalized, index) => {
          if (index > 0) {
            lexemes.push({ normalized: " ", isWord: false });
          }
          lexemes.push({ normalized, isWord: true });
        });
      continue;
    }

    const last = lexemes.at(-1)?.normalized;

    if (!last || (token === " " && last === " ")) {
      continue;
    }
    if (last === " " && (token === "\n" || PUNCTUATION_CHARACTERS.has(token))) {
      lexemes.pop();
    }
    if (
      token === "\n" &&
      lexemes.at(-1)?.normalized === "\n" &&
      lexemes.at(-2)?.normalized === "\n"
    ) {
      continue;
    }
    for (const normalized of token) {
      lexemes.push({ normalized, isWord: false });
    }
  }

  const indexesByWord = new Map<string, number[]>();
  let wordCount = 0;

  lexemes.forEach(({ normalized, isWord }, index) => {
    if (isWord) {
      wordCount++;
      for (const key of getGroupingWords(normalized)) {
        const indexes = indexesByWord.get(key) ?? [];
        indexes.push(index);
        indexesByWord.set(key, indexes);
      }
    }
  });

  return { lexemes, indexesByWord, wordCount };
}
