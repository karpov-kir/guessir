const CHARACTERS_TO_NORMALIZED_CHARACTERS = new Map([
  ["—", "-"],
  ["’", "'"],
  ["`", "'"],
]);
// A letter of any script in the basic plane, or a mark that joins one, so a word from another
// language inside an English text, such as Café or İstanbul, stays whole
const LETTER_RE = /^[\p{L}\p{Mn}\p{Mc}]$/u;
// The variation selectors are marks too, but they only pick how an emoji such as ❤️ looks
const VARIATION_SELECTOR_RE = /^[\uFE00-\uFE0F]$/u;

const contractions = new Map([
  ["don't", "do not"],
  ["doesn't", "does not"],
  ["didn't", "did not"],

  ["haven't", "have not"],
  ["hadn't", "had not"],

  ["shouldn't", "should not"],
  ["wouldn't", "would not"],
  ["couldn't", "could not"],
  ["mustn't", "must not"],
  ["can't", "cannot"],
  ["needn't", "need not"],

  ["won't", "will not"],

  ["i'm", "I am"],
  ["i've", "I have"],
  ["i'll", "I will"],

  ["she'll", "she will"],

  ["he'll", "he will"],

  ["we're", "we are"],
  ["we've", "we have"],
  ["we'll", "we will"],

  ["they're", "they are"],
  ["they've", "they have"],
  ["they'll", "they will"],

  // The table leaves out `'d` and `'s` contractions, such as I'd and he's. Each has more than one
  // expansion, so `getGroupingWords` handles them instead.
]);

/** Keeps İ intact because its lowercase form spans two code points. */
export function normalizeCharacter(character: string) {
  const lower = character.toLowerCase();

  return CHARACTERS_TO_NORMALIZED_CHARACTERS.get(lower) ?? (lower.length === 1 ? lower : character);
}

export function isLetter(character: string) {
  return LETTER_RE.test(character) && !VARIATION_SELECTOR_RE.test(character);
}

export function isWordCharacter(character: string) {
  return character === "'" || character === "-" || isLetter(character);
}

/** Keeps the initial capital on the first word of an expansion, such as "Need not". */
export function normalizeWord(initial: string, word: string) {
  const expanded = contractions.get(word) ?? word;

  if (expanded === "i") {
    return "I";
  }

  return initial === expanded[0].toUpperCase() ? initial + expanded.slice(1) : expanded;
}

/** A possessive or ambiguous contraction also matches a guess of its base word. */
export function getGroupingWords(word: string) {
  const lower = word.toLowerCase();

  if (lower.length > 2 && (lower.endsWith("'s") || lower.endsWith("'d"))) {
    return [lower.slice(0, -2), lower];
  }

  return [lower];
}
