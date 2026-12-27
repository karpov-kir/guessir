import type { CreateTextDto } from "@guessir/game";

/** Means a stored text: the words of one game and the hints its author allows. */
export type Text = CreateTextDto & { id: string };

/** Holds the stored texts. The feature reads a text by its id and adds new ones. */
export type TextRows = {
  /** Returns the text with `id`, or undefined when there is none. */
  getById(id: string): Promise<Text | undefined>;
  insert(text: Text): Promise<void>;
};
