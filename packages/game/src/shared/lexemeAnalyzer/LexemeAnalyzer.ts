import {
  getGroupingWords,
  isLetter,
  isWordCharacter,
  normalizeCharacter,
  normalizeWord,
} from "./LexemeNormalizer.js";
import type { Lexeme, LexemeAnalysis } from "./types.js";

const PUNCTUATION_CHARACTERS = new Set([",", ".", "!", "?", ";"]);

/**
 * Splits the trimmed text into normalized lexemes, and a contraction such as `I'm` into its
 * words. Keeps at most one space and two new lines in a row, drops a space before punctuation or
 * a new line, and starts at a word or letter. Composes the text (NFC) first, so a letter typed as
 * a base and a combining mark is the one letter a guess types.
 */
export function analyze(rawText: string): LexemeAnalysis {
  const text = rawText.normalize("NFC").trim();
  const lexemes: Lexeme[] = [];

  for (let i = 0; i < text.length; i++) {
    const character = normalizeCharacter(text[i]);

    if (isWordCharacter(character)) {
      const initial = text[i];
      let word = character;

      while (i + 1 < text.length && isWordCharacter(normalizeCharacter(text[i + 1]))) {
        word += normalizeCharacter(text[++i]);
      }

      if (word.length > 1 || isLetter(word)) {
        const words = normalizeWord(initial, word).split(" ");

        words.forEach((normalized, index) => {
          if (index > 0) {
            lexemes.push({ normalized: " ", isWord: false });
          }
          lexemes.push({ normalized, isWord: true });
        });
        continue;
      }
    }

    const last = lexemes.at(-1)?.normalized;

    if (!last || (character === " " && last === " ")) {
      continue;
    }
    if (last === " " && (character === "\n" || PUNCTUATION_CHARACTERS.has(character))) {
      lexemes.pop();
    }
    if (
      character === "\n" &&
      lexemes.at(-1)?.normalized === "\n" &&
      lexemes.at(-2)?.normalized === "\n"
    ) {
      continue;
    }
    lexemes.push({ normalized: character, isWord: false });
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
