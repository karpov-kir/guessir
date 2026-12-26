import { beforeEach, describe, expect, it, vi } from "vitest";

import { FakeApi } from "#tests/utils/fakeApi.js";
import { FakeClipboard } from "#tests/utils/fakeClipboard.js";
import { newManualClock } from "#tests/utils/manualClock.js";
import { recordTrackedEvents } from "#tests/utils/trackedEvents.js";
import { CreateTextUseCases, newCreateTextUseCases } from "./createTextUseCases";
import { requireElement } from "#src/shared/dom.js";

const getElements = (root: HTMLElement) => ({
  title: requireElement({ root, selector: "#title-input", type: HTMLInputElement }),
  description: requireElement({
    root,
    selector: "#description-input",
    type: HTMLTextAreaElement,
  }),
  text: requireElement({ root, selector: "#text-input", type: HTMLTextAreaElement }),
  firstLetters: requireElement({
    root,
    selector: "#allow-showing-first-letters-checkbox",
    type: HTMLInputElement,
  }),
  submit: requireElement({
    root,
    selector: "#generate-url-button",
    type: HTMLButtonElement,
  }),
  error: requireElement({ root, selector: "#generate-url-error", type: HTMLElement }),
  result: requireElement({
    root,
    selector: "#generated-url-container",
    type: HTMLElement,
  }),
  link: requireElement({
    root,
    selector: "#generated-url",
    type: HTMLAnchorElement,
  }),
  copy: requireElement({
    root,
    selector: "#copy-generated-url-button",
    type: HTMLButtonElement,
  }),
});

let api: FakeApi;
let clipboard: FakeClipboard;
let root: HTMLElement;
let elements: ReturnType<typeof getElements>;
let time: ReturnType<typeof newManualClock>;
let trackedEvents: ReturnType<typeof recordTrackedEvents>;

const createText = async () => {
  const { text, title, description, firstLetters, submit } = elements;

  text.value = "Text text";
  title.value = "Test title";
  description.value = "Test description";
  firstLetters.checked = false;

  submit.click();
  await vi.waitFor(() => expect(elements.result.classList).not.toContain("hide"));
};

describe(CreateTextUseCases, () => {
  beforeEach(() => {
    api = new FakeApi();
    clipboard = new FakeClipboard();
    time = newManualClock();
    trackedEvents = recordTrackedEvents();
    root = newCreateTextUseCases({
      api,
      origin: "http://localhost:3000",
      clipboard,
      clock: time.clock,
    }).getElement();
    elements = getElements(root);
  });

  it("should create a text when the form is submitted", async () => {
    const { link, result } = elements;

    expect(result.classList).toContain("hide");

    await createText();

    expect(api.texts).toEqual(
      new Map([
        [
          "text-1",
          {
            allowShowingFirstLetters: false,
            allowShowingText: true,
            description: "Test description",
            text: "Text text",
            title: "Test title",
          },
        ],
      ]),
    );
    expect(link.textContent).toBe("http://localhost:3000?textId=text-1");
    expect(link.href).toBe("http://localhost:3000/?textId=text-1");
    expect(result.classList).not.toContain("hide");
    expect(trackedEvents).toEqual([{ name: "text_created" }]);
  });

  it("should reset the length counters after a text is created", async () => {
    const { title } = elements;
    const getTitleLimitText = () => title.parentElement?.querySelector(".limit-text")?.textContent;

    title.value = "ab";
    title.dispatchEvent(new Event("input"));
    expect(getTitleLimitText()).toBe("2/500");

    await createText();

    expect(getTitleLimitText()).toBe("0/500");
  });

  it("should render an error if text creation fails", async () => {
    const { error, submit, text, title } = elements;

    api.failNextRequest(new Error("Test error"));

    // The renderer submits the form only when the title and the text are set.
    text.value = "Text text";
    title.value = "Test title";

    expect(error.classList).toContain("hide");

    submit.click();

    await vi.waitFor(() => expect(error.textContent).toBe("Test error"));
    expect(error.classList).not.toContain("hide");
    expect(title.value).toBe("Test title");
    expect(text.value).toBe("Text text");
    expect(trackedEvents).toEqual([]);
  });

  it("should render a fallback error if text creation fails with something other than an Error", async () => {
    const { error, submit, text, title } = elements;

    api.failNextRequest("Test error");
    text.value = "Text text";
    title.value = "Test title";

    submit.click();

    await vi.waitFor(() => expect(error.textContent).toBe("Could not create the text"));
  });

  it("should disable form while a request is executing", async () => {
    const { text, title, submit } = elements;
    const getDisabledElements = () => root.querySelectorAll("input:disabled, textarea:disabled");

    // The renderer submits the form only when the title and the text are set.
    text.value = "Text text";
    title.value = "Test title";

    expect(getDisabledElements()).toHaveLength(0);

    submit.click();

    // The fake API answers in a later microtask, so the request is still open here.
    expect(getDisabledElements()).toHaveLength(5);

    await vi.waitFor(() => expect(getDisabledElements()).toHaveLength(0));
  });

  it("should not submit an invalid form", () => {
    const { submit } = elements;

    submit.click();

    expect(api.requests).toEqual([]);
  });

  it("should mark empty required fields invalid on submit, for screen readers too", () => {
    const { text, title, submit } = elements;

    expect(title.classList).not.toContain("invalid");
    expect(text.classList).not.toContain("invalid");

    submit.click();

    expect(title.classList).toContain("invalid");
    expect(text.classList).toContain("invalid");

    expect(title.getAttribute("aria-invalid")).toBe("true");
    expect(text.getAttribute("aria-invalid")).toBe("true");

    title.value = "ab";
    title.dispatchEvent(new Event("input"));

    expect(title.getAttribute("aria-invalid")).toBe("false");
    expect(text.getAttribute("aria-invalid")).toBe("true");
  });

  it("should validate inputs on input", () => {
    const { text, title } = elements;

    title.dispatchEvent(new Event("input"));
    text.dispatchEvent(new Event("input"));

    expect(title.classList).toContain("invalid");
    expect(text.classList).toContain("invalid");
  });

  it.each([
    ["title", 500],
    ["description", 4000],
    ["text", 4000],
  ] as const)("should preserve %s above %i code points and block submission", (name, limit) => {
    const element = elements[name];
    const value = "😀".repeat(limit);

    elements.title.value = "Title";
    elements.text.value = "Text";
    const draft = "  x" + value + "  ";

    element.value = draft;
    element.dispatchEvent(new Event("input"));

    elements.submit.click();
    expect(api.requests).toEqual([]);
    expect(element.value).toBe(draft);
    expect(element.getAttribute("aria-invalid")).toBe("true");
    expect(element.parentElement?.querySelector(".limit-text")?.textContent).toBe(
      String(limit + 1) + "/" + limit,
    );

    element.value = value;
    element.dispatchEvent(new Event("input"));
    expect(element.getAttribute("aria-invalid")).toBe("false");
  });

  it("should copy a generated URL on click", async () => {
    const { copy } = elements;

    await createText();
    copy.click();

    expect(trackedEvents).toEqual([{ name: "text_created" }]);
    await vi.waitFor(() => expect(copy.textContent).toContain("(copied)"));
    expect(clipboard.text).toBe("http://localhost:3000?textId=text-1");
    expect(trackedEvents).toEqual([{ name: "text_created" }, { name: "game_link_copied" }]);
  });

  it("should report a denied copy without announcing or tracking success", async () => {
    const { copy, error } = elements;

    await createText();
    vi.spyOn(clipboard, "writeText").mockRejectedValueOnce(new Error("Denied"));
    copy.click();

    await vi.waitFor(() => expect(error.classList).not.toContain("hide"));
    expect(copy.textContent).not.toContain("(copied)");
    expect(trackedEvents).toEqual([{ name: "text_created" }]);
  });

  it.each(["success", "failure"])(
    "should ignore a delayed copy %s after another game replaces the link",
    async (outcome) => {
      const { copy, error, link, title } = elements;
      const write = Promise.withResolvers<void>();
      vi.spyOn(clipboard, "writeText").mockReturnValueOnce(write.promise);

      await createText();
      copy.click();
      title.dispatchEvent(new Event("input"));
      await createText();
      expect(link.textContent).toBe("http://localhost:3000?textId=text-2");

      if (outcome === "success") {
        write.resolve();
      } else {
        write.reject(new Error("Denied"));
      }
      await Promise.allSettled([write.promise]);

      expect(copy.textContent).not.toContain("(copied)");
      expect(error.classList).toContain("hide");
    },
  );

  it("should keep the latest copy confirmation when an earlier copy fails", async () => {
    const { copy, error } = elements;
    const first = Promise.withResolvers<void>();
    vi.spyOn(clipboard, "writeText").mockReturnValueOnce(first.promise);

    await createText();
    copy.click();
    copy.click();
    await vi.waitFor(() => expect(copy.textContent).toContain("(copied)"));

    first.reject(new Error("Denied"));
    await Promise.allSettled([first.promise]);
    expect(error.classList).toContain("hide");
    expect(copy.textContent).toContain("(copied)");
  });

  it("should hide the alert that a generated URL was copied 5 seconds after the last copy", async () => {
    const { copy } = elements;
    const alert = () => copy.querySelector("div")?.textContent;

    await createText();
    copy.click();
    await vi.waitFor(() => expect(alert()).toBe("(copied)"));
    time.advance(4_000);
    copy.click();
    await vi.waitFor(() => expect(trackedEvents).toHaveLength(3));
    time.advance(4_999);

    expect(alert()).toBe("(copied)");

    time.advance(1);

    expect(alert()).toBeUndefined();
  });
});
