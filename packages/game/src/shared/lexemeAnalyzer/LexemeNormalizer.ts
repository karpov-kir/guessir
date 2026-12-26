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

export function normalizeText(text: string) {
  return text.normalize("NFC").trim().replaceAll("—", "-").replaceAll(/[’`]/g, "'");
}

/** Keeps the initial capital on the first word of an expansion, such as "Need not". */
export function normalizeWord(word: string) {
  const [initial] = word;
  // Keep İ intact because its lowercase form spans two code points.
  const lower = Array.from(word, (letter) => (letter === "İ" ? letter : letter.toLowerCase())).join(
    "",
  );
  const expanded = contractions.get(lower) ?? lower;

  if (expanded === "i") {
    return "I";
  }

  const [first] = expanded;
  return initial === first.toUpperCase() ? initial + expanded.slice(first.length) : expanded;
}

/** Also matches the base word before `'s` or `'d`. */
export function getGroupingWords(word: string) {
  const lower = word.toLowerCase();

  if (lower.length > 2 && (lower.endsWith("'s") || lower.endsWith("'d"))) {
    return [lower.slice(0, -2), lower];
  }

  return [lower];
}
