import { newElement } from "#src/shared/dom.js";

type ScoreRendererOptions = {
  wordLikeCount: number;
};

export class ScoreRenderer {
  private readonly wordLikeCount: number;
  private readonly currentScore = newElement("div", { id: "current-score" }, "0");
  private readonly percent = newElement("span", { id: "score-percent" });
  private readonly progressBar = newElement("div", { id: "score-progress-bar" });
  private readonly progress: HTMLDivElement;
  private score: number = 0;
  private readonly containerElement: HTMLElement;

  constructor(options: ScoreRendererOptions) {
    this.wordLikeCount = options.wordLikeCount;
    this.containerElement = document.createElement("div");
    this.containerElement.id = "score-container";

    this.progress = newElement(
      "div",
      {
        id: "score-progress",
        role: "progressbar",
        "aria-label": "Words found",
        "aria-valuemin": 0,
        "aria-valuemax": this.wordLikeCount,
      },
      this.progressBar,
    );
    this.initElement();
  }

  public getElement(): HTMLElement {
    return this.containerElement;
  }

  public addScore(value: number) {
    this.score += value;

    this.currentScore.textContent = this.score.toString();
    this.renderProgress();
  }

  private initElement() {
    this.containerElement.replaceChildren(
      newElement(
        "div",
        { id: "score-badge" },
        this.currentScore,
        newElement(
          "div",
          { id: "score-total" },
          newElement("span", { "aria-hidden": "true" }, "/ "),
          newElement("span", { class: "visually-hidden" }, "of "),
          newElement("span", { id: "total-score" }, String(this.wordLikeCount)),
        ),
      ),
      newElement(
        "div",
        { id: "score-details" },
        newElement("div", { id: "score-label", "aria-live": "polite" }, this.percent, " found"),
        this.progress,
      ),
    );

    this.renderProgress();
  }

  private renderProgress() {
    // Rounded down, so 100% appears only once every word is found
    const percent = this.wordLikeCount ? Math.floor((this.score / this.wordLikeCount) * 100) : 0;

    this.percent.textContent = `${percent}%`;
    this.progress.setAttribute("aria-valuenow", this.score.toString());
    this.progressBar.style.width = `${percent}%`;
  }
}
