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
  linkContainer: requireElement({ root, selector: "#generated-url-container", type: HTMLElement }),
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
  await vi.waitFor(() => expect(submit.disabled).toBe(false));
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
    expect(elements.linkContainer.classList).toContain("hide");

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
    expect(elements.linkContainer.classList).not.toContain("hide");
    expect(elements.link.textContent).toBe("http://localhost:3000?textId=text-1");
    expect(elements.link.href).toBe("http://localhost:3000/?textId=text-1");
    expect(trackedEvents).toEqual([{ name: "text_created" }]);
  });

  it("should reset the length counters after a text is created", async () => {
    const { title } = elements;
    const getTitleLimitText = () => title.parentElement?.textContent;

    title.value = "ab";
    title.dispatchEvent(new Event("input"));
    expect(getTitleLimitText()).toBe("2/500");

    await createText();

    expect(getTitleLimitText()).toBe("0/500");
  });

  it("should render an error if text creation fails", async () => {
    const { error, submit, text, title } = elements;

    api.failNextRequest(new Error("Test error"));
    expect(error.classList).toContain("hide");

    text.value = "Text text";
    title.value = "Test title";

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

    submit.click();

    expect(title.getAttribute("aria-invalid")).toBe("true");
    expect(text.getAttribute("aria-invalid")).toBe("true");

    title.value = "ab";
    title.dispatchEvent(new Event("input"));

    expect(title.getAttribute("aria-invalid")).toBe("false");
    expect(text.getAttribute("aria-invalid")).toBe("true");
  });

  it.each([
    ["title", 500],
    ["description", 4000],
    ["text", 4000],
  ] as const)("should limit %s to %i code points and show the count", (name, limit) => {
    const element = elements[name];

    for (const character of ["a", "😀"]) {
      const expected = character.repeat(limit);
      element.value = `  ${expected}x  `;
      element.dispatchEvent(new Event("input"));

      expect(element.value).toBe(expected);
      expect(element.parentElement?.textContent).toBe(`${limit}/${limit}`);
      expect(element.getAttribute("aria-invalid")).toBe("false");
    }
  });

  it("should count only the text to send when the cut leaves a trailing space", () => {
    const { text, title } = elements;
    text.value = `${"a".repeat(3999)} b`;
    text.dispatchEvent(new Event("input"));
    title.value = "Title";
    title.dispatchEvent(new Event("input"));

    expect(text.parentElement?.textContent).toBe("3999/4000");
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

    await vi.waitFor(() => expect(error.textContent).toContain("Copy it manually"));
    expect(copy.textContent).not.toContain("(copied)");
    expect(trackedEvents).toEqual([{ name: "text_created" }]);
  });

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
    expect(error.textContent).toBe("");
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
