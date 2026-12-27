import { RevealedWord, SkeletonLexeme } from "@guessir/game";

import { newElement } from "#src/shared/dom.js";
import { WordHint, WordRenderer } from "./WordRenderer";

type TextRendererOptions = {
  lexemes: SkeletonLexeme[];
  title?: string;
  description?: string;
  /** Receives the lexeme index of a hidden word the user clicks. */
  onRevealRequest: (index: number) => void;
};

export class TextRenderer {
  private readonly containerElement: HTMLElement;
  private readonly lexemes: SkeletonLexeme[];
  private readonly deps: Pick<TextRendererOptions, "onRevealRequest">;
  private readonly wordRenderers = new Map<
    // Lexeme index
    number,
    WordRenderer
  >();
  /** Holds the words of the last successful guess, which the renderer highlights for the player. */
  private freshWordRenderers: WordRenderer[] = [];

  constructor({ lexemes, title, description, ...deps }: TextRendererOptions) {
    this.deps = deps;
    this.lexemes = lexemes;
    const lexemesElement = newElement("div", { id: "lexemes" });

    this.containerElement = newElement(
      "article",
      { id: "text-container" },
      newElement("h1", { id: "title", class: title ? false : "hide" }, title ?? ""),
      newElement(
        "p",
        { id: "description", class: description ? false : "hide" },
        description ?? "",
      ),
      lexemesElement,
    );
    this.renderLexemes(lexemesElement);
  }

  public getElement(): HTMLElement {
    return this.containerElement;
  }

  /**
   * Shows the guessed words and returns how many of them were hidden before. Moves the fresh
   * highlight to these words only when at least one word was newly shown.
   */
  public showGuessedWords(words: RevealedWord[]): number {
    const guessedWordRenderers: WordRenderer[] = [];
    let shownCount = 0;

    for (const revealedWord of words) {
      const wordRenderer = this.wordRenderers.get(revealedWord.index);

      if (!wordRenderer) {
        continue;
      }

      if (this.showWord(revealedWord)) {
        shownCount++;
      }

      guessedWordRenderers.push(wordRenderer);
    }

    if (shownCount) {
      this.freshWordRenderers.forEach((wordRenderer) => wordRenderer.markFresh(false));
      guessedWordRenderers.forEach((wordRenderer) => wordRenderer.markFresh(true));
      this.freshWordRenderers = guessedWordRenderers;
    }

    return shownCount;
  }

  /** Shows one revealed word and returns whether it was hidden before. */
  public showWord({ index, word }: RevealedWord): boolean {
    const wordRenderer = this.wordRenderers.get(index);

    if (!wordRenderer || wordRenderer.isShown) {
      return false;
    }

    wordRenderer.show(word);

    return true;
  }

  public fillFirstLetters(firstLetters: RevealedWord[]) {
    firstLetters.forEach(({ index, word }) => this.wordRenderers.get(index)?.setFirstLetter(word));
  }

  public fillWords(words: RevealedWord[]) {
    words.forEach(({ index, word }) => this.wordRenderers.get(index)?.setWord(word));
  }

  public setHint(hint: WordHint) {
    this.containerElement.classList.remove("show-text", "show-first-letters");

    if (hint === WordHint.Text) {
      this.containerElement.classList.add("show-text");
    } else if (hint === WordHint.FirstLetters) {
      this.containerElement.classList.add("show-first-letters");
    }

    this.wordRenderers.forEach((wordRenderer) => wordRenderer.setHint(hint));
  }

  /**
   * Groups each word with the punctuation that opens and closes it and keeps the group on one line,
   * so no line starts with a comma or ends with an opening bracket. A word tile is an atomic
   * inline, and a browser may break a line right after it. A standalone dash or slash stays outside
   * the groups, so a line can still break there.
   */
  private renderLexemes(lexemesElement: HTMLElement) {
    let group: HTMLElement | undefined;
    let groupHasWord = false;
    const newGroup = () => {
      const element = document.createElement("span");

      element.classList.add("lexeme-group");
      lexemesElement.append(element);

      return element;
    };

    for (const lexeme of this.lexemes) {
      if (!("character" in lexeme)) {
        const wordRenderer = new WordRenderer({
          index: lexeme.index,
          length: lexeme.length,
          onRevealRequest: this.deps.onRevealRequest,
        });

        this.wordRenderers.set(lexeme.index, wordRenderer);

        if (!group || groupHasWord) {
          group = newGroup();
        }

        group.append(wordRenderer.getElement());
        groupHasWord = true;
        continue;
      }

      const { character } = lexeme;

      if (isClosing(character, groupHasWord)) {
        (group ?? lexemesElement).append(character);
      } else if (isOpening(character)) {
        group = newGroup();
        groupHasWord = false;
        group.append(character);
      } else {
        group = undefined;
        groupHasWord = false;
        lexemesElement.append(character === "\n" ? document.createElement("br") : character);
      }
    }
  }
}

const closingCharacters = new Set([
  ",",
  ".",
  ";",
  ":",
  "!",
  "?",
  ")",
  "]",
  "}",
  "%",
  "…",
  "»",
  "”",
]);
const openingCharacters = new Set(["(", "[", "{", "«", "“", "‘"]);
const straightQuotes = new Set(['"', "'"]);

/**
 * Tells whether the character closes the word before it. A straight quote closes a word only right
 * after it.
 */
function isClosing(character: string, followsWord: boolean) {
  return closingCharacters.has(character) || (followsWord && straightQuotes.has(character));
}

function isOpening(character: string) {
  return openingCharacters.has(character) || straightQuotes.has(character);
}
