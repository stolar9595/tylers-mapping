import { expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const ownerId = "00000000-0000-4000-8000-000000000001";
const strangerId = "00000000-0000-4000-8000-000000000002";
const sharedId = "10000000-0000-4000-8000-000000000001";
const privateId = "10000000-0000-4000-8000-000000000002";
const migrations = [
  "0000_public_catalog_and_map_sessions.sql",
  "0005_add_map_collections.sql",
  "0006_bind_map_session_timestamps.sql",
  "0007_hide_collection_on_shared_maps.sql",
];

// Execute the actual production migrations in isolated PostgreSQL with synthetic accounts.
async function scenario(run: (db: PGlite, as: (role: string, uid?: string) => Promise<void>) => Promise<void>) {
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
    await db.query(
      `insert into public.map_sessions(id, user_id, name, is_public, collection) values
         ($1, $3, 'Shared', true, 'Secret client'), ($2, $3, 'Private', false, 'Secret client')`,
      [sharedId, privateId, ownerId],
    );
    const as = async (role: string, uid = "") => {
      await db.exec("RESET ROLE");
      await db.query("select set_config('request.jwt.claim.sub', $1, false)", [uid]);
      await db.exec(`SET ROLE ${role}`);
    };
    await run(db, as);
  } finally {
    await db.close();
  }
}

test("a visitor cannot read the saved-maps table, so collection labels stay private", async () =>
  scenario(async (db, as) => {
    await as("anon");
    const denied = await db.query("select collection from public.map_sessions").then(
      () => false,
      () => true,
    );
    expect(denied).toBe(true);
    await as("authenticated", strangerId);
    const rows = await db.query("select collection from public.map_sessions");
    expect(rows.rows.length).toBe(0);
  }));

test("a shared link shows the map without its collection label or owner", async () =>
  scenario(async (db, as) => {
    await as("anon");
    const shared = await db.query<Record<string, unknown>>("select * from public.get_shared_map($1)", [sharedId]);
    expect(Object.keys(shared.rows[0] ?? {}).sort().join(",")).toBe("is_mine,is_public,name,state");
    expect(shared.rows[0]?.["name"]).toBe("Shared");
    expect(shared.rows[0]?.["is_mine"]).toBe(false);
    const hidden = await db.query("select * from public.get_shared_map($1)", [privateId]);
    expect(hidden.rows.length).toBe(0);
  }));

test("the owner still opens a private map and sees its collection", async () =>
  scenario(async (db, as) => {
    await as("authenticated", ownerId);
    const mine = await db.query<Record<string, unknown>>("select * from public.get_shared_map($1)", [privateId]);
    expect(mine.rows[0]?.["is_mine"]).toBe(true);
    const list = await db.query("select collection from public.map_sessions");
    expect(list.rows.length).toBe(2);
  }));
