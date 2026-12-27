import type { Collector } from "@kk-forge/artel-collector";
import { trackPageViews } from "@kk-forge/artel-collector/infra";

import {
  newThemeUseCases,
  type SystemThemeQuery,
  type ThemeStorage,
} from "#src/features/theme/exports.js";
import { newUsageStatisticsUseCases } from "#src/features/usageStatistics/exports.js";
import {
  browserStorage,
  pageLocation,
  systemClipboard,
  systemDarkTheme,
} from "#src/infra/browser.js";
import { newAnalytics } from "#src/infra/analytics.js";
import { readEnv } from "#src/infra/env.js";
import { FetchHttpClient } from "#src/infra/fetchHttp.js";
import { systemClock } from "#src/infra/systemClock.js";
import type { Clock } from "#src/shared/Clock.js";
import { bindTrack } from "#src/shared/analytics.js";
import { Logger, LogLevel, type LogSink } from "@guessir/logger";
import { newConsoleSink } from "@guessir/logger/infra";
import { type GamePageDependencies, mountGamePage } from "#src/orchestration/gamePage/exports.js";
import { type PageConfig, parseConfig } from "./config";

export type PageOverrides = Partial<
  Omit<GamePageDependencies, "clock"> & {
    clock: Clock;
    /** Stands in for the analytics collector that sends to the intake. */
    analytics: Collector<"anonymous">;
    /** Stands in for the config the build's environment holds. */
    config: PageConfig;
    storage: () => ThemeStorage;
    systemTheme: SystemThemeQuery;
    /** Takes the log records in place of the console, so a test can read or drop them. */
    logSink: LogSink;
  }
>;

/**
 * Builds the page over the browser and API or the stand-ins in `overrides`, and installs the global
 * log sink at once. Throws when the build's environment is invalid. Renders nothing until `mount`.
 */
export function compose(overrides: PageOverrides = {}) {
  const clock = overrides.clock ?? systemClock;

  Logger.install(overrides.logSink ?? newConsoleSink({ clock, name: "GS" }), LogLevel.Info);
  const config = overrides.config ?? parseConfig(readEnv());

  return {
    /**
     * Binds analytics, counts the page view and renders the game page with the theme and usage
     * statistics controls.
     */
    async mount({ body, themeButton }: { body: HTMLElement; themeButton: HTMLButtonElement }) {
      const analytics = overrides.analytics ?? newAnalytics(config.analytics);

      bindTrack((event, params) => void analytics.track(event, params));
      trackPageViews(analytics);
      newThemeUseCases({
        button: themeButton,
        root: document.documentElement,
        getStorage: overrides.storage ?? browserStorage,
        systemTheme: overrides.systemTheme ?? systemDarkTheme(),
      }).attach();
      await mountGamePage(body, {
        api: overrides.api ?? new FetchHttpClient({ baseUrl: config.apiBaseUrl }),
        location: overrides.location ?? pageLocation(),
        clipboard: overrides.clipboard ?? systemClipboard(),
        clock,
      });
      await newUsageStatisticsUseCases({ preference: analytics }).attach(body);
    },
  };
}
