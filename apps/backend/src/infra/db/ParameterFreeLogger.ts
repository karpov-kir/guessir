import { inspect } from "node:util";

import { Logger } from "typeorm";

import { Logger as AppLogger } from "@guessir/logger";

/** Leaves query errors to the caller, which can report them without the stored texts. */
export class ParameterFreeLogger implements Logger {
  private readonly logger = AppLogger.root.scope("typeorm");

  logQuery() {}

  logQueryError() {}

  logQuerySlow() {}

  logSchemaBuild(message: string) {
    this.logger.info(message);
  }

  logMigration(message: string) {
    this.logger.info(message);
  }

  log(level: "log" | "info" | "warn", message: unknown) {
    if (level === "warn") {
      this.logger.warn(typeof message === "string" ? message : inspect(message));
    }
  }
}
