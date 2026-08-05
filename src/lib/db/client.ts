import "server-only";
import postgres, { type Sql } from "postgres";

let client: Sql | undefined;

export function db(): Sql {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error("DATABASE_URL ist nicht konfiguriert.");
  }

  client ??= postgres(connectionString, {
    max: 5,
    prepare: false,
    idle_timeout: 20,
  });

  return client;
}
