import { type CreateTextDto, createTextDtoResponseSchema, createTextLimits } from "@guessir/game";

import "./CreateTextRenderer.css";
import copyIcon from "./copyIcon.svg?raw";
import { newElement, onChangeAndEnter } from "#src/shared/dom.js";
import { icon } from "#src/shared/icon.js";
import { AnalyticsEvents } from "#src/entities/analytics/exports.js";
import { track } from "#src/shared/analytics.js";
import { textUrl } from "#src/entities/textLink/exports.js";
import type { ClipboardWriter, CreateTextApi } from "./port";
import type { Clock } from "#src/shared/Clock.js";
import { Logger } from "@guessir/logger";

const logger = Logger.root.scope("createText");

type CreateTextUseCasesOptions = {
  api: CreateTextApi;
  /** The page origin the link to a created text starts with. */
  origin: string;
  clipboard: ClipboardWriter;
  /** Hides the alert that a link was copied once its time passes. */
  clock: Pick<Clock, "schedule">;
};

/** How long the alert that a link was copied stays on the copy button. */
const copiedAlertMs = 5_000;

function newField(
  control: HTMLInputElement | HTMLTextAreaElement,
  label: string,
  hint: string,
  limit: number,
) {
  const counter = newElement("div", { class: "limit-text" }, `0/${limit}`);
  const element = newElement(
    "div",
    { class: "field" },
    newElement(
      "div",
      { class: "field-header" },
      newElement("label", { for: control.id }, label),
      newElement("span", { class: "field-hint" }, hint),
    ),
    newElement("div", { class: "field-control" }, control, counter),
  );

  return { element, control, counter, limit };
}

/** Shows the form that stores a new text and gives its link. */
export class CreateTextUseCases {
  private readonly title = newField(
    newElement("input", { id: "title-input", type: "text" }),
    "Title",
    "required",
    createTextLimits.title,
  );
  private readonly description = newField(
    newElement("textarea", { rows: 2, id: "description-input" }),
    "Description",
    "optional",
    createTextLimits.description,
  );
  private readonly text = newField(
    newElement("textarea", { rows: 6, id: "text-input" }),
    "Text",
    "required",
    createTextLimits.text,
  );
  private readonly fields = [this.title, this.description, this.text];
  private readonly firstLetters = newElement("input", {
    checked: true,
    type: "checkbox",
    id: "allow-showing-first-letters-checkbox",
  });
  private readonly showText = newElement("input", {
    checked: true,
    type: "checkbox",
    id: "allow-showing-text-checkbox",
  });
  private readonly checkboxes = [this.firstLetters, this.showText];
  private readonly submit = newElement(
    "button",
    { id: "generate-url-button", type: "button" },
    "Create game",
  );
  private readonly link = newElement(
    "a",
    { href: "#", id: "generated-url", target: "_blank" },
    "#",
  );
  private readonly copy = newElement(
    "button",
    { id: "copy-generated-url-button", type: "button", "aria-label": "Copy link" },
    icon(copyIcon),
  );
  private readonly result = newElement(
    "div",
    { class: "hide", id: "generated-url-container" },
    this.link,
    this.copy,
  );
  private readonly error = newElement("div", {
    id: "generate-url-error",
    class: "error hide",
    role: "alert",
  });
  private copiedAlert?: HTMLElement;
  private readonly containerElement = newElement("div", { id: "utils-container" });
  private readonly deps: CreateTextUseCasesOptions;

  constructor({ ...deps }: CreateTextUseCasesOptions) {
    this.deps = deps;
    this.containerElement.replaceChildren(
      newElement(
        "details",
        {},
        newElement(
          "summary",
          {},
          newElement("span", { class: "summary-title" }, "Make your own game"),
          newElement(
            "span",
            { class: "summary-text" },
            "Paste any English text, share the link and race your friends.",
          ),
        ),
        newElement(
          "div",
          { id: "create-form" },
          ...this.fields.map(({ element }) => element),
          newElement(
            "div",
            { class: "chips" },
            newElement("label", { class: "chip" }, this.firstLetters, "Allow first-letter hints"),
            newElement("label", { class: "chip" }, this.showText, "Allow peeking at the text"),
          ),
          newElement("div", { id: "generate-url-button-container" }, this.submit, this.result),
          this.error,
        ),
      ),
    );

    for (const { control } of this.fields) {
      control.addEventListener("input", () => this.handleInputsChange(control));
    }
    for (const checkbox of this.checkboxes) {
      onChangeAndEnter(checkbox, () => this.handleInputsChange(checkbox), { toggleChecked: true });
    }
    this.attachGenerateUrlHandler();
    this.attachCopyGeneratedUrlHandler();
  }

  /** Returns the form, ready to place in the page. */
  getElement(): HTMLElement {
    return this.containerElement;
  }

  private getValues(): CreateTextDto {
    return {
      title: this.title.control.value.trim(),
      description: this.description.control.value.trim() || undefined,
      text: this.text.control.value.trim(),
      allowShowingFirstLetters: this.firstLetters.checked,
      allowShowingText: this.showText.checked,
    };
  }

  /** Marks only the edited field until the author submits the form. */
  private validateForm(edited?: HTMLElement) {
    let isValid = true;

    for (const field of this.fields) {
      const { control, limit, counter } = field;
      const length = Array.from(control.value.trim()).length;
      const isInvalid = length > limit || (length === 0 && field !== this.description);

      counter.textContent = `${length}/${limit}`;
      if (!edited || edited === control) {
        control.classList.toggle("invalid", isInvalid);
        control.setAttribute("aria-invalid", String(isInvalid));
      }
      if (isInvalid) {
        isValid = false;
      }
    }

    return isValid;
  }

  private blockForm(isBlocked: boolean) {
    for (const { control } of this.fields) {
      control.disabled = isBlocked;
    }
    for (const checkbox of this.checkboxes) {
      checkbox.disabled = isBlocked;
    }
    this.submit.disabled = isBlocked;
  }

  private cleanForm() {
    for (const { control, counter, limit } of this.fields) {
      control.value = "";
      counter.textContent = `0/${limit}`;
    }
    for (const checkbox of this.checkboxes) {
      checkbox.checked = true;
    }
  }

  private handleInputsChange(inputElement: HTMLElement) {
    this.error.classList.add("hide");
    this.result.classList.add("hide");

    this.copiedAlert?.remove();
    this.copiedAlert = undefined;
    this.validateForm(inputElement);
  }

  private attachGenerateUrlHandler() {
    this.submit.addEventListener("click", () => {
      if (!this.validateForm()) {
        return;
      }

      this.blockForm(true);
      this.result.classList.add("hide");

      this.deps.api
        .post("texts", this.getValues(), createTextDtoResponseSchema)
        .then((apiText) => {
          this.cleanForm();

          const url = textUrl(this.deps.origin, apiText.id);

          this.result.classList.remove("hide");

          this.link.textContent = url;
          this.link.href = url;
          track(AnalyticsEvents.TextCreated);
        })
        .catch((error: unknown) => {
          logger.error("Failed to create the text", error);
          this.error.classList.remove("hide");
          this.error.textContent =
            error instanceof Error ? error.message : "Could not create the text";
        })
        .finally(() => {
          this.blockForm(false);
        });
    });
  }

  private attachCopyGeneratedUrlHandler() {
    let cancelAlertTimer: (() => void) | undefined;

    const copyLink = async () => {
      cancelAlertTimer?.();
      this.copiedAlert?.remove();
      const alert = newElement("div", {}, "(copied)");
      this.copiedAlert = alert;
      this.error.classList.add("hide");

      try {
        await this.deps.clipboard.writeText(this.link.textContent);
      } catch (error) {
        logger.error("Failed to copy the game link", error);
        if (this.copiedAlert !== alert) {
          return;
        }
        this.error.textContent = "Could not copy the link. Copy it manually.";
        this.error.classList.remove("hide");
        return;
      }

      track(AnalyticsEvents.GameLinkCopied);
      if (this.copiedAlert !== alert) {
        return;
      }
      this.copy.appendChild(alert);

      cancelAlertTimer = this.deps.clock.schedule(() => {
        alert.remove();
      }, copiedAlertMs);
    };

    this.copy.addEventListener("click", () => void copyLink());
  }
}

/** Returns the use cases that store new texts through the API `options` names. */
export function newCreateTextUseCases(options: CreateTextUseCasesOptions): CreateTextUseCases {
  return new CreateTextUseCases(options);
}
