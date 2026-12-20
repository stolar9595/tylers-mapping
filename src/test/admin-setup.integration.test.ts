import { expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const firstId = "00000000-0000-4000-8000-000000000001";
const laterId = "00000000-0000-4000-8000-000000000002";

// Execute the actual production migration in isolated PostgreSQL, not a copy of its rules.
async function scenario(run: (db: PGlite) => Promise<void>) {
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE SCHEMA auth;
      CREATE TABLE auth.users(id uuid primary key, created_at timestamptz, email_confirmed_at timestamptz, is_anonymous boolean default false);
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
        SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      GRANT USAGE ON SCHEMA auth TO authenticated;
      CREATE TYPE public.app_role AS ENUM ('admin', 'user');
      CREATE TABLE public.user_roles(id uuid default gen_random_uuid(), user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE, role public.app_role, unique(user_id, role));
      GRANT SELECT ON public.user_roles TO authenticated;
      ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
      CREATE POLICY own_roles ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid());
      INSERT INTO auth.users(id, created_at, email_confirmed_at) VALUES
        ('${firstId}', '2026-11-27T13:00:00Z', '2026-11-27T13:01:00Z'),
        ('${laterId}', '2026-11-27T13:02:00Z', '2026-11-27T13:03:00Z');
    `);
    await db.exec(
      await readFile(
        new URL(
          "../../drizzle/migrations/0001_secure_first_account_admin_setup.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    await run(db);
  } finally {
    await db.close();
  }
}
async function signIn(db: PGlite, id: string) {
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id]);
  await db.exec("SET ROLE authenticated");
}
async function denied(db: PGlite, query = "select public.claim_first_account_admin()") {
  try {
    await db.query(query);
    return false;
  } catch (error) {
    return typeof error === "object" && error !== null && "code" in error && error.code === "42501";
  }
}
async function status(db: PGlite) {
  const result = await db.query<{ status: string }>(
    "select public.get_admin_setup_status() as status",
  );
  return result.rows[0]?.status;
}

test("anonymous callers cannot claim admin", async () =>
  scenario(async (db) => {
    await db.exec("SET ROLE anon");
    expect(await denied(db)).toBe(true);
  }));
test("authenticated calls without a user cannot claim admin", async () =>
  scenario(async (db) => {
    await db.exec("SET ROLE authenticated");
    expect(await denied(db)).toBe(true);
  }));
test("later confirmed account cannot claim before the first account", async () =>
  scenario(async (db) => {
    await signIn(db, laterId);
    expect(await status(db)).toBe("unavailable");
    expect(await denied(db)).toBe(true);
  }));
test("first account must confirm email before claiming", async () =>
  scenario(async (db) => {
    await db.query("update auth.users set email_confirmed_at=null where id=$1", [firstId]);
    await signIn(db, firstId);
    expect(await status(db)).toBe("unconfirmed");
    expect(await denied(db)).toBe(true);
  }));
test("confirmed first account can claim admin", async () =>
  scenario(async (db) => {
    await signIn(db, firstId);
    expect(await status(db)).toBe("eligible");
    await db.query("select public.claim_first_account_admin()");
    expect(await status(db)).toBe("admin");
  }));
test("repeated claims create only one admin role", async () =>
  scenario(async (db) => {
    await signIn(db, firstId);
    await db.query("select public.claim_first_account_admin()");
    await db.query("select public.claim_first_account_admin()");
    const result = await db.query<{ count: number }>(
      "select count(*)::int as count from public.user_roles where user_id=auth.uid() and role='admin'",
    );
    expect(result.rows[0]?.count).toBe(1);
  }));
test("later accounts cannot claim after setup is completed", async () =>
  scenario(async (db) => {
    await signIn(db, firstId);
    await db.query("select public.claim_first_account_admin()");
    await signIn(db, laterId);
    expect(await denied(db)).toBe(true);
  }));
test("removing admin access cannot reopen first-account setup", async () =>
  scenario(async (db) => {
    await signIn(db, firstId);
    await db.query("select public.claim_first_account_admin()");
    await db.exec("RESET ROLE");
    await db.query("delete from public.user_roles where user_id=$1", [firstId]);
    await signIn(db, firstId);
    expect(await status(db)).toBe("unavailable");
    expect(await denied(db)).toBe(true);
  }));
test("authenticated users cannot write roles or setup directly", async () =>
  scenario(async (db) => {
    await signIn(db, laterId);
    expect(
      await denied(db, `insert into public.user_roles(user_id,role) values ('${laterId}','admin')`),
    ).toBe(true);
    expect(await denied(db, "update public.admin_setup set claimed_at=null")).toBe(true);
  }));
