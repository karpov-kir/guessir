import {
  AnalyticsState,
  Mode,
  Platform,
  type StorageAdapter,
  type Transport,
} from "@kk-forge/artel-collector";
import { newCollector } from "@kk-forge/artel-collector/infra";
import { newRecordingCollector, queuedEvents } from "@kk-forge/artel-collector/testing";
import { afterEach, describe, expect, it, vi } from "vitest";

import { collectLogs, silentSink } from "@guessir/logger/testing";
import { FakeApi } from "#tests/utils/fakeApi.js";
import { fakeSystemTheme } from "#tests/utils/fakeSystemTheme.js";
import { FakeClipboard } from "#tests/utils/fakeClipboard.js";
import { newManualClock } from "#tests/utils/manualClock.js";
import { AnalyticsEvents } from "#src/entities/analytics/exports.js";
import { track } from "#src/shared/analytics.js";
import { requireElement } from "#src/shared/dom.js";
import { Logger, LogLevel } from "@guessir/logger";
import { compose } from "#src/entrypoints/page/compose.js";

const config = {
  apiBaseUrl: "https://api.guessir.test",
  analytics: {
    key: "site-test-aaaaaaaaaa",
    endpoint: "https://intake.guessir.test/v1/public/relay",
    version: "1.0.0",
  },
};

function usageStatisticsPage() {
  const { clock } = newManualClock();
  const storedValues = new Map<string, string>();
  const browserStore = {
    getItem: (key: string) => storedValues.get(key) ?? null,
    setItem: (key: string, value: string) => void storedValues.set(key, value),
  };
  const storage: StorageAdapter = {
    get: async (key) => browserStore.getItem(key) ?? undefined,
    set: async (key, value) => browserStore.setItem(key, value),
  };
  const transport = vi.fn<Transport>(async () => 204);
  const newAnalytics = () =>
    newCollector({
      key: config.analytics.key,
      version: config.analytics.version,
      mode: Mode.Anonymous,
      platform: Platform.Web,
      getPage: () => ({ page: location.pathname }),
      storage,
      transport,
      clock: {
        now: () => clock.now(),
        setTimeout: (callback, delay) => clock.schedule(callback, delay),
      },
    });

  return {
    browserStore,
    newAnalytics,
    transport,
    queued: () => queuedEvents(storage, config.analytics.key),
    async mount(analytics = newAnalytics()) {
      const body = document.body;
      const themeButton = document.createElement("button");

      await compose({
        api: new FakeApi(),
        location: { origin: "https://guessir.test", search: "" },
        clipboard: new FakeClipboard(),
        storage: () => browserStore,
        systemTheme: fakeSystemTheme(true),
        logSink: silentSink,
        analytics,
        config,
      }).mount({ body, themeButton });

      return {
        body,
        analytics,
        checkbox: () =>
          requireElement({ root: body, selector: "footer input", type: HTMLInputElement }),
      };
    },
  };
}

describe(compose, () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    document.body.replaceChildren();
    history.replaceState(null, "", "/");
  });

  it("should wire the theme toggle, render the game page, count the page view and bind the analytics track", async () => {
    const body = document.createElement("div");
    const themeButton = document.createElement("button");
    const analytics = newRecordingCollector();
    const storedValues = new Map<string, string>();

    await compose({
      api: new FakeApi(),
      location: { origin: "https://guessir.test", search: "" },
      clipboard: new FakeClipboard(),
      storage: () => ({
        getItem: (key) => storedValues.get(key) ?? null,
        setItem: (key, value) => void storedValues.set(key, value),
      }),
      systemTheme: fakeSystemTheme(true),
      logSink: silentSink,
      analytics,
      config,
    }).mount({ body, themeButton });

    expect(themeButton.getAttribute("aria-pressed")).toBe("true");
    expect(body.querySelector("main#guessir #game")).not.toBeNull();
    await expect.poll(() => analytics.events).toEqual([{ name: "page_view" }]);
    track(AnalyticsEvents.TextCreated);
    expect(analytics.events).toEqual([{ name: "page_view" }, { name: "text_created" }]);
  });

  it("discards queued usage and stops recording when switched off", async () => {
    const page = usageStatisticsPage();
    const { analytics, checkbox } = await page.mount();

    track(AnalyticsEvents.TextCreated);
    await analytics.getState();
    expect(await page.queued()).toEqual([{ name: "page_view" }, { name: "text_created" }]);

    expect(checkbox().checked).toBe(true);
    checkbox().click();
    await expect.poll(() => checkbox().disabled).toBe(false);

    history.pushState(null, "", "/while-off");
    track(AnalyticsEvents.WordRevealed);
    await analytics.getState();
    expect(await page.queued()).toEqual([]);
    await analytics.flush();

    expect(checkbox().checked).toBe(false);
    expect(page.transport.mock.calls).toHaveLength(1);
    const [request] = page.transport.mock.calls;
    const envelope: unknown = JSON.parse(request?.[0] ?? "{}");

    expect(envelope).toMatchObject({ events: [{ name: "opted_out", day: "1970-01-01" }] });
  });

  it("shows the stored opt-out after reload", async () => {
    const page = usageStatisticsPage();
    await page.newAnalytics().setState(AnalyticsState.OptedOut);
    page.transport.mockClear();

    const { analytics, checkbox } = await page.mount();
    track(AnalyticsEvents.TextCreated);
    await analytics.flush();

    expect(checkbox().checked).toBe(false);
    expect(await page.queued()).toEqual([]);
    expect(page.transport).not.toHaveBeenCalled();
  });

  it("waits for the saved choice before showing the checkbox", async () => {
    const page = usageStatisticsPage();
    const analytics = page.newAnalytics();
    const state = Promise.withResolvers<AnalyticsState>();
    vi.spyOn(analytics, "getState").mockReturnValueOnce(state.promise);

    const mounted = page.mount(analytics);
    await expect.poll(() => document.body.querySelector("#game")).not.toBeNull();
    const checkboxBeforeRead = document.body.querySelector("footer input");
    state.resolve(AnalyticsState.OptedOut);

    const { checkbox } = await mounted;
    expect(checkboxBeforeRead).toBeNull();
    expect(checkbox().checked).toBe(false);
  });

  it("records only new usage after switching back on", async () => {
    const page = usageStatisticsPage();
    await page.newAnalytics().setState(AnalyticsState.OptedOut);
    page.transport.mockClear();
    const { analytics, checkbox } = await page.mount();

    history.pushState(null, "", "/still-off");
    track(AnalyticsEvents.TextCreated);
    checkbox().click();
    await expect.poll(() => checkbox().disabled).toBe(false);

    history.pushState(null, "", "/back-on");
    track(AnalyticsEvents.WordRevealed);
    await analytics.getState();

    expect(checkbox().checked).toBe(true);
    expect(await page.queued()).toEqual([{ name: "page_view" }, { name: "word_revealed" }]);
    expect(page.transport).not.toHaveBeenCalled();
  });

  it("updates the checkbox when another tab switches off", async () => {
    const page = usageStatisticsPage();
    const { analytics, checkbox } = await page.mount();
    const otherTab = page.newAnalytics();

    await otherTab.setState(AnalyticsState.OptedOut);
    window.dispatchEvent(new StorageEvent("storage", { key: "unrelated" }));
    history.pushState(null, "", "/other-tab-off");
    track(AnalyticsEvents.TextCreated);
    await analytics.getState();

    await expect.poll(() => checkbox().checked).toBe(false);
    expect(await page.queued()).toEqual([]);
  });

  it("restores focus to the usage statistics checkbox after saving", async () => {
    const { checkbox } = await usageStatisticsPage().mount();

    checkbox().focus();
    checkbox().click();
    // jsdom keeps focus when a checkbox becomes disabled.
    checkbox().blur();
    const focus = vi.spyOn(checkbox(), "focus");

    await expect.poll(() => checkbox().disabled).toBe(false);
    expect(document.activeElement).toBe(checkbox());
    // The visitor may have scrolled away while the choice was being saved.
    expect(focus).toHaveBeenCalledExactlyOnceWith({ preventScroll: true });
  });

  it("ignores a second click while saving", async () => {
    const page = usageStatisticsPage();
    const { analytics, body, checkbox } = await page.mount();
    const guessInput = requireElement({
      root: body,
      selector: "#guess-input",
      type: HTMLInputElement,
    });
    const delivery = Promise.withResolvers<number>();
    page.transport.mockReturnValueOnce(delivery.promise);

    checkbox().focus();
    checkbox().click();
    checkbox().click();
    guessInput.focus();
    const statusWhileSaving = body.querySelector("footer [role=status]")?.textContent;
    const wasDisabled = checkbox().disabled;
    delivery.resolve(204);

    await expect.poll(() => checkbox().disabled).toBe(false);
    expect(wasDisabled).toBe(true);
    expect(document.activeElement).toBe(guessInput);
    expect(checkbox().checked).toBe(false);
    expect(await analytics.getState()).toBe(AnalyticsState.OptedOut);
    expect(statusWhileSaving).toBe("");
  });

  it("keeps the stored choice when a write fails", async () => {
    const page = usageStatisticsPage();
    const { body, checkbox } = await page.mount();
    vi.spyOn(page.browserStore, "setItem").mockImplementation(() => {
      throw new DOMException("Storage is full", "QuotaExceededError");
    });

    checkbox().click();
    await expect.poll(() => checkbox().disabled).toBe(false);

    expect(checkbox().checked).toBe(true);
    expect(body.querySelector("footer [role=status]")?.textContent).toBe(
      "Your choice could not be saved.",
    );
  });

  it("renders the game when storage is blocked", async () => {
    const page = usageStatisticsPage();
    vi.spyOn(page.browserStore, "getItem").mockImplementation(() => {
      throw new DOMException("Storage is blocked", "SecurityError");
    });

    const { body, checkbox } = await page.mount();

    expect(body.querySelector("main#guessir #game")).not.toBeNull();
    expect(checkbox().checked).toBe(true);
    expect(checkbox().disabled).toBe(false);
    expect(body.querySelector("footer [role=status]")?.textContent).toBe("");
  });

  it("should log through the sink it was given, from the info level up", () => {
    const logs = collectLogs();

    compose({ logSink: logs.sink, config });
    Logger.root.scope("Test").debug("dropped");
    Logger.root.scope("Test").info("kept");

    expect(logs.lines()).toEqual([
      { kind: "line", level: LogLevel.Info, scope: ["Test"], args: ["kept"] },
    ]);
  });

  it("should install the sink before it reads the environment, so an invalid one gets logged", () => {
    const logs = collectLogs();

    vi.stubEnv("GUESSIR_API_BASE_URL", "");

    expect(() => compose({ logSink: logs.sink })).toThrow("GUESSIR_API_BASE_URL");
    Logger.root.scope("Test").error("after the failure");

    expect(logs.lines()).toEqual([
      { kind: "line", level: LogLevel.Error, scope: ["Test"], args: ["after the failure"] },
    ]);
  });
});
