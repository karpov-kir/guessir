import arrowIcon from "./arrowIcon.svg?raw";
import { newElement, onChangeAndEnter, onEnter } from "#src/shared/dom.js";
import { icon } from "#src/shared/icon.js";

type ControlsRendererOptions = {
  allowShowingText?: boolean;
  allowShowingFirstLetters?: boolean;
  onGuess: (word: string) => void;
  onShowFirstLetters: (isShown: boolean) => void;
  onShowText: (isShown: boolean) => void;
};

export class ControlsRenderer {
  private readonly guessInput = newElement("input", {
    id: "guess-input",
    type: "text",
    placeholder: "Type a word",
    autocomplete: "off",
    autocapitalize: "off",
    spellcheck: "false",
  });
  private readonly guessButton = newElement(
    "button",
    {
      title: "Please, input at least one letter to try to guess!",
      disabled: true,
      id: "guess-button",
      type: "button",
    },
    "Guess ",
    icon(arrowIcon),
  );
  private readonly status = newElement("div", { id: "guess-status", role: "status" });
  private readonly showFirstLetters = newElement("input", {
    type: "checkbox",
    id: "show-first-letters-checkbox",
  });
  private readonly showText = newElement("input", { type: "checkbox", id: "show-text-checkbox" });
  private readonly containerElement = newElement("div", { id: "controls-container" });
  private readonly deps: Pick<
    ControlsRendererOptions,
    "onGuess" | "onShowFirstLetters" | "onShowText"
  >;
  private isTextShown = false;
  private isFirstLettersShown = false;
  /**
   * Maps each word the server is checking to the status shown when the word was sent. A second
   * click on a checked word sends nothing. A hit clears the status only while it is still the one
   * shown at send.
   */
  private readonly statusesByCheckedWord = new Map<string, string>();

  constructor({ allowShowingText, allowShowingFirstLetters, ...deps }: ControlsRendererOptions) {
    this.deps = deps;
    this.initElement(allowShowingText, allowShowingFirstLetters);
  }

  public getElement(): HTMLElement {
    return this.containerElement;
  }

  /**
   * Empties the input for the next word after a hit. Also clears the status, while it still reads
   * as it did when the word was sent. A word the player typed since sending stays.
   */
  public acceptGuess(word: string) {
    const statusAtSend = this.statusesByCheckedWord.get(word);

    this.statusesByCheckedWord.delete(word);

    if (this.getInputtedWord() === word) {
      this.guessInput.value = "";
    }

    if (this.status.textContent === statusAtSend) {
      this.status.textContent = "";
    }

    this.renderGuessButton();
  }

  /**
   * Leaves a missed or unchecked guess in the input, so the player can correct it, and puts it back
   * if the player emptied the input meanwhile. A word typed since sending stays.
   */
  public returnGuess(word: string) {
    this.statusesByCheckedWord.delete(word);

    if (!this.getInputtedWord()) {
      this.guessInput.value = word;
    }

    this.renderGuessButton();
  }

  /** Shows the status on screen in the live region, which screen readers also read out. */
  public announce(status: string) {
    this.status.textContent = status;
  }

  /** Unchecks the first letters hint without calling back, for a hint that could not turn on. */
  public uncheckFirstLetters() {
    this.isFirstLettersShown = false;
    this.showFirstLetters.checked = false;
  }

  /** Unchecks the text hint without calling back, for a hint that could not turn on. */
  public uncheckText() {
    this.isTextShown = false;
    this.showText.checked = false;
  }

  /** Shakes the input in error and announces the miss, for a guess that revealed no new words. */
  public shakeAndError() {
    this.guessInput.classList.add("shake-and-error");
    // The shake is visual only, so a screen reader hears the miss from this live region
    this.announce("No new words for this guess");

    const removeAnimationClass = () => {
      this.guessInput.removeEventListener("animationend", removeAnimationClass);
      this.guessInput.classList.remove("shake-and-error");
    };

    this.guessInput.addEventListener("animationend", removeAnimationClass);
  }

  private initElement(allowShowingText?: boolean, allowShowingFirstLetters?: boolean) {
    this.containerElement.replaceChildren(
      newElement(
        "div",
        { id: "guess-container" },
        newElement("label", { for: "guess-input", class: "visually-hidden" }, "Your guess"),
        this.guessInput,
        this.guessButton,
      ),
      this.status,
      newElement(
        "div",
        { id: "hints", role: "group", "aria-labelledby": "hints-label" },
        newElement("span", { id: "hints-label" }, "Hints:"),
        newElement("label", { class: "chip" }, this.showFirstLetters, " First letters"),
        newElement("label", { class: "chip" }, this.showText, " Peek at text"),
      ),
    );

    if (!allowShowingText) {
      this.showText.parentElement?.classList.add("hide");
    }

    if (!allowShowingFirstLetters) {
      this.showFirstLetters.parentElement?.classList.add("hide");
    }

    this.attachGuessHandler();
    this.attachShowFirstLettersHandler();
    this.attachShowTextHandler();
    this.guessInput.addEventListener("input", () => this.renderGuessButton());
  }

  /**
   * Returns the typed word without surrounding spaces, in its typed case: the game ignores case
   * when it matches.
   */
  private getInputtedWord() {
    return this.guessInput.value.trim();
  }

  /** Enables the button for a typed word that is not already being checked. */
  private renderGuessButton() {
    const word = this.getInputtedWord();

    this.guessButton.disabled = !word || this.statusesByCheckedWord.has(word);
  }

  private attachGuessHandler() {
    const guessHandler = () => {
      const word = this.getInputtedWord();

      if (!word || this.statusesByCheckedWord.has(word)) {
        return;
      }

      // The word stays in the input while the server checks it: an emptied input would flash its
      // placeholder
      this.statusesByCheckedWord.set(word, this.status.textContent ?? "");
      this.renderGuessButton();
      this.guessInput.focus();
      this.deps.onGuess(word);
    };

    this.guessButton.addEventListener("click", guessHandler);
    onEnter(this.guessInput, guessHandler);
  }

  /**
   * Toggles the text hint on change or Enter. It first turns off a shown first letters hint, with
   * its callback, so at most one hint shows at a time.
   */
  private attachShowTextHandler() {
    onChangeAndEnter(this.showText, () => {
      if (this.isFirstLettersShown) {
        this.showFirstLetters.dispatchEvent(new Event("change"));
      }

      this.isTextShown = !this.isTextShown;
      this.showText.checked = this.isTextShown;
      this.deps.onShowText(this.isTextShown);
    });
  }

  /**
   * Toggles the first letters hint on change or Enter. It first turns off a shown text hint, with
   * its callback, so at most one hint shows at a time.
   */
  private attachShowFirstLettersHandler() {
    onChangeAndEnter(this.showFirstLetters, () => {
      if (this.isTextShown) {
        this.showText.dispatchEvent(new Event("change"));
      }

      this.isFirstLettersShown = !this.isFirstLettersShown;
      this.showFirstLetters.checked = this.isFirstLettersShown;
      this.deps.onShowFirstLetters(this.isFirstLettersShown);
    });
  }
}
