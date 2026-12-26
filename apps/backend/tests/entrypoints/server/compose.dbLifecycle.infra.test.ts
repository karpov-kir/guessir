import { afterEach, describe, expect, inject, it } from "vitest";

import { collectLogs, silentSink } from "@guessir/logger/testing";
import { newMigratedTestDatabase, TestDatabase } from "#tests/utils/postgres.js";
import { steppingClock } from "#tests/utils/steppingClock.js";
import { testConfig } from "#tests/utils/testConfig.js";
import { systemClock } from "#src/infra/systemClock.js";
import { compose, ServerHandle } from "#src/entrypoints/server/compose.js";

describe("the server's database lifecycle", () => {
  let postgres: TestDatabase | undefined;
  let server: ServerHandle | undefined;

  afterEach(async () => {
    await server?.stop();
    await postgres?.drop();
    server = undefined;
    postgres = undefined;
  });

  it("should throw once the database has not answered for the startup wait", async () => {
    const logs = collectLogs();
    const config = testConfig({ ...inject("postgres"), host: "127.0.0.1", port: 1 });

    await expect(compose({ config, clock: steppingClock(), logSink: logs.sink })).rejects.toThrow(
      /^DB did not answer for 60000ms: /,
    );
    expect(logs.lines().filter(({ scope }) => scope[0] === "dbWatch").length).toBeGreaterThan(1);
  });

  it("should report the database lost once it has been gone for the limit", async () => {
    postgres = await newMigratedTestDatabase();
    let isDbGone = false;
    let reportLost: (error: unknown) => void = () => {};
    const lost = new Promise<{ error: unknown; isDbGone: boolean }>((resolve) => {
      reportLost = (error) => resolve({ error, isDbGone });
    });
    server = await compose({
      config: testConfig(postgres.settings),
      clock: steppingClock(),
      onDbLost: reportLost,
      logSink: silentSink,
    });
    await server.start();

    isDbGone = true;
    // Dropping the database closes the server's connections and fails every later ping, as a lost
    // database does
    await postgres.drop();
    postgres = undefined;

    const loss = await lost;

    // The loss comes only once the database is gone
    expect(loss.isDbGone).toBe(true);
    expect(loss.error).toBeInstanceOf(Error);
  }, 120_000);

  it("should not report the database lost after the server has stopped", async () => {
    postgres = await newMigratedTestDatabase();
    let lostCount = 0;
    server = await compose({
      config: testConfig(postgres.settings),
      clock: steppingClock(),
      onDbLost: () => {
        lostCount += 1;
      },
      logSink: silentSink,
    });
    await server.start();

    await server.stop();
    server = undefined;
    await postgres.drop();
    postgres = undefined;
    // The real wait spans more than the 30s loss limit on the stepping clock, about 1.5 real
    // seconds, so a watch left running would have reported the loss
    await systemClock.sleep(2_500);

    expect(lostCount).toBe(0);
  }, 120_000);
});
