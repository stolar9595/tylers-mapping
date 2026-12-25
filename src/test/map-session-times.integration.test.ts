import { expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const ownerId = "00000000-0000-4000-8000-000000000001";
const forged = "2099-01-01T00:00:00.000Z";
const migrations = [
  "0000_public_catalog_and_map_sessions.sql",
  "0006_bind_map_session_timestamps.sql",
];

// Execute the actual production migrations in isolated PostgreSQL, signed in as an ordinary account.
async function scenario(run: (db: PGlite) => Promise<void>) {
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE SCHEMA auth;
      GRANT USAGE ON SCHEMA auth TO anon, authenticated;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      CREATE TABLE public.catalog_datasets(id uuid);
      CREATE FUNCTION public.touch_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;
    `);
    for (const file of migrations)
      await db.exec(
        await readFile(new URL(`../../drizzle/migrations/${file}`, import.meta.url), "utf8"),
      );
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [ownerId]);
    await db.exec("SET ROLE authenticated");
    await run(db);
  } finally {
    await db.close();
  }
}

async function times(db: PGlite) {
  const result = await db.query<{ created: string; updated: string }>(
    `select to_char(created_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as created,
            to_char(updated_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as updated
     from public.map_sessions`,
  );
  return result.rows[0];
}

test("a new saved map ignores times sent by the account that saves it", async () =>
  scenario(async (db) => {
    await db.query(
      "insert into public.map_sessions(user_id, created_at, updated_at) values ($1, $2, $2)",
      [ownerId, forged],
    );
    const row = await times(db);
    expect(row?.updated.startsWith("2099")).toBe(false);
    expect(row?.created.startsWith("2099")).toBe(false);
  }));

test("changing a saved map ignores times sent with the change", async () =>
  scenario(async (db) => {
    await db.query("insert into public.map_sessions(user_id) values ($1)", [ownerId]);
    const before = await times(db);
    await db.query("update public.map_sessions set name = 'Renamed', created_at = $1, updated_at = $1", [
      forged,
    ]);
    const after = await times(db);
    expect(after?.updated.startsWith("2099")).toBe(false);
    expect(after?.created).toBe(before?.created ?? "");
  }));
