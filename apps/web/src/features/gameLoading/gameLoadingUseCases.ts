import { CreateTextDto, textSkeletonSchema } from "@guessir/game";

import { Game, LocalGame } from "#src/entities/game/exports.js";
import { parseTextId } from "#src/entities/textLink/exports.js";
import { Logger } from "@guessir/logger";
import { GameApi } from "./port";
import { RemoteGame } from "./RemoteGame";

const logger = Logger.root.scope("gameLoading");

const defaultText: CreateTextDto = {
  title: "Hello!",
  description: `I am a simple tool to turn any English text into a word guessing game.`,
  text: `In order to create your own text find the form below.`,
  allowShowingFirstLetters: true,
  allowShowingText: true,
};

const couldNotLoadRemoteTextText = `
  I could not load the remote text. Please, verify your URL or create a new text.
`;

export type GameLoadingUseCasesOptions = {
  api: GameApi;
};

/** Loads the game the page URL names. */
export class GameLoadingUseCases {
  private readonly deps: GameLoadingUseCasesOptions;

  constructor({ ...deps }: GameLoadingUseCasesOptions) {
    this.deps = deps;
  }

  /**
   * Returns the remote game of the text that the query string `search` names. Returns a local game
   * with the default text when it names none, or with an error text when the load fails.
   */
  async load(search: string): Promise<Game> {
    const textId = parseTextId(search);

    if (!textId) {
      return new LocalGame(defaultText);
    }

    try {
      logger.debug("Trying to load text...");

      // A slash or question mark in the page URL's id must stay inside one path segment.
      const textPath = `texts/${encodeURIComponent(textId)}`;
      const { api } = this.deps;
      const skeleton = await api.get(textPath, textSkeletonSchema);

      logger.debug("Text has been loaded", skeleton);

      return new RemoteGame({ api, textPath, skeleton });
    } catch (error) {
      logger.error("Failed to load the text", error);

      return new LocalGame({ ...defaultText, text: couldNotLoadRemoteTextText });
    }
  }
}

/** Returns the use cases that load a game through the API `options` names. */
export function newGameLoadingUseCases(options: GameLoadingUseCasesOptions): GameLoadingUseCases {
  return new GameLoadingUseCases(options);
}
