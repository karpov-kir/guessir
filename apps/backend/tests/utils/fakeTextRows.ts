import { vi } from "vitest";

import type { Text, TextRows } from "#src/features/texts/exports.js";

export type FakeTextRows = ReturnType<typeof fakeTextRows>;

/** Returns stored texts kept in memory, holding `texts` to start with. */
export function fakeTextRows(texts: Text[] = []) {
  const rows = new Map(texts.map((text) => [text.id, text]));

  return {
    texts: rows,
    getById: vi.fn<TextRows["getById"]>(async (id) => rows.get(id)),
    insert: vi.fn<TextRows["insert"]>(async (text) => {
      rows.set(text.id, text);
    }),
  };
}
