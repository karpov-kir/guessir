import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { LogLevel } from "@guessir/logger";
import { collectLogs } from "@guessir/logger/testing";
import { newMigratedTestDatabase, TestDatabase } from "#tests/utils/postgres.js";
import { testConfig } from "#tests/utils/testConfig.js";
import { compose, ServerHandle } from "#src/entrypoints/server/compose.js";

describe("the server over Postgres", () => {
  let postgres: TestDatabase;
  let server: ServerHandle;
  const logs = collectLogs();

  beforeAll(async () => {
    postgres = await newMigratedTestDatabase();
    server = await compose({ config: testConfig(postgres.settings), logSink: logs.sink });
    // The test config's port 0 lets the system pick a free port
    await server.start();
  }, 120_000);

  afterAll(async () => {
    await server?.stop();
    await postgres?.drop();
  });

  it("should log a refused insert in TypeORM and the HTTP handler without the submitted text", async () => {
    await postgres.query("ALTER TABLE texts ADD CHECK (title <> 'private title')");
    const response = await server.handle({
      method: "POST",
      url: "/texts",
      payload: { title: "private title", text: "private answer" },
    });

    expect(response.statusCode).toBe(500);
    const errors = logs.lines(LogLevel.Error);
    expect(errors.map(({ scope }) => scope)).toEqual([["typeorm"], ["ExceptionsHandler"]]);
    expect(errors[0]?.args).toEqual([expect.stringContaining("SQLSTATE 23514")]);
    expect(JSON.stringify(errors)).not.toContain("private");
  });

  it("should store a text and play it back", async () => {
    const created = await server.handle({
      method: "POST",
      url: "/texts",
      payload: {
        title: "Title",
        text: "One two one",
        allowShowingFirstLetters: true,
        allowShowingText: true,
      },
    });
    const { id } = created.json<{ id: string }>();
    const guess = await server.handle({
      method: "POST",
      url: `/texts/${id}/guesses`,
      payload: { word: "one" },
    });

    expect(created.statusCode).toBe(201);
    expect(guess.json()).toEqual({
      words: [
        { index: 0, word: "One" },
        { index: 4, word: "one" },
      ],
    });
  });

  it("should answer a text stored without a description with no description key", async () => {
    const created = await server.handle({
      method: "POST",
      url: "/texts",
      payload: { title: "Title", text: "One two" },
    });
    const skeleton = await server.handle({
      method: "GET",
      url: `/texts/${created.json<{ id: string }>().id}`,
    });

    expect(skeleton.statusCode).toBe(200);
    expect(skeleton.json()).not.toHaveProperty("description");
  });
});
