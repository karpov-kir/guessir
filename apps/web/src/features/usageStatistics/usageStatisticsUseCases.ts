import { AnalyticsState, type Collector } from "@kk-forge/artel-collector";

import { newElement } from "#src/shared/dom.js";

import "./usageStatistics.css";

export type UsageStatisticsUseCasesOptions = {
  preference: Pick<Collector<"anonymous">, "getState" | "setState">;
};

export class UsageStatisticsUseCases {
  private readonly deps: UsageStatisticsUseCasesOptions;

  constructor({ ...deps }: UsageStatisticsUseCasesOptions) {
    this.deps = deps;
  }

  /** Adds the usage statistics choice at the end of the page. */
  async attach(container: HTMLElement) {
    const { preference } = this.deps;
    const checkbox = newElement("input", {
      type: "checkbox",
      "aria-describedby": "usage-statistics-status",
    });
    const label = newElement(
      "label",
      { class: "chip" },
      checkbox,
      "Send anonymous usage statistics",
    );
    const status = newElement("p", { id: "usage-statistics-status", role: "status" });
    const footer = newElement("footer", { id: "usage-statistics" }, label, status);
    async function refreshChoice() {
      const state = await preference.getState();

      checkbox.checked = state === AnalyticsState.Anonymous;
      return state;
    }

    checkbox.addEventListener("change", () => {
      const requestedState = checkbox.checked ? AnalyticsState.Anonymous : AnalyticsState.OptedOut;
      const wasFocused = document.activeElement === checkbox;

      checkbox.disabled = true;
      status.textContent = "";
      void preference.setState(requestedState).then(async () => {
        const savedState = await refreshChoice();

        status.textContent = savedState === requestedState ? "" : "Your choice could not be saved.";
        checkbox.disabled = false;
        if (wasFocused && document.activeElement === document.body) {
          checkbox.focus({ preventScroll: true });
        }
      });
    });
    window.addEventListener("storage", () => void refreshChoice());
    await refreshChoice();
    container.append(footer);
  }
}

export function newUsageStatisticsUseCases(
  options: UsageStatisticsUseCasesOptions,
): UsageStatisticsUseCases {
  return new UsageStatisticsUseCases(options);
}
