import { expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const adminId = "00000000-0000-4000-8000-000000000001";
const laterId = "00000000-0000-4000-8000-000000000002";
const migrations = [
  "0001_secure_first_account_admin_setup.sql",
  "0004_retire_first_account_admin_claim.sql",
];

// Execute the actual production migrations in isolated PostgreSQL, not a copy of their rules.
// With `claimed`, the first account claims admin before the claim path is retired, as in production.
async function scenario(claimed: boolean, run: (db: PGlite) => Promise<void>) {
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
        ('${adminId}', '2026-11-27T13:00:00Z', '2026-11-27T13:01:00Z'),
        ('${laterId}', '2026-11-27T13:02:00Z', '2026-11-27T13:03:00Z');
    `);
    for (const [index, file] of migrations.entries()) {
      if (index === 1 && claimed) {
        await signIn(db, adminId);
        await db.query("select public.claim_first_account_admin()");
        await db.exec("RESET ROLE");
      }
      await db.exec(
        await readFile(new URL(`../../drizzle/migrations/${file}`, import.meta.url), "utf8"),
      );
    }
    await run(db);
  } finally {
    await db.close();
  }
}
async function signIn(db: PGlite, id: string) {
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id]);
  await db.exec("SET ROLE authenticated");
}
// True only when the database refuses: no such function (42883) or no permission (42501).
async function refused(db: PGlite, query = "select public.claim_first_account_admin()") {
  try {
    await db.query(query);
    return false;
  } catch (error) {
    return (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error.code === "42883" || error.code === "42501")
    );
  }
}
async function status(db: PGlite) {
  const result = await db.query<{ status: string }>(
    "select public.get_admin_setup_status() as status",
  );
  return result.rows[0]?.status;
}
async function adminCount(db: PGlite) {
  await db.exec("RESET ROLE");
  const result = await db.query<{ count: number }>(
    "select count(*)::int as count from public.user_roles where role='admin'",
  );
  return result.rows[0]?.count;
}

test("the existing admin keeps admin access", async () =>
  scenario(true, async (db) => {
    await signIn(db, adminId);
    expect(await status(db)).toBe("admin");
    expect(await adminCount(db)).toBe(1);
  }));
test("a later account cannot claim admin", async () =>
  scenario(true, async (db) => {
    await signIn(db, laterId);
    expect(await status(db)).toBe("unavailable");
    expect(await refused(db)).toBe(true);
    expect(await adminCount(db)).toBe(1);
  }));
test("the first confirmed account cannot claim admin even when no admin exists", async () =>
  scenario(false, async (db) => {
    await signIn(db, adminId);
    expect(await status(db)).toBe("unavailable");
    expect(await refused(db)).toBe(true);
    expect(await adminCount(db)).toBe(0);
  }));
test("removing admin access does not reopen claiming", async () =>
  scenario(true, async (db) => {
    await db.query("delete from public.user_roles where user_id=$1", [adminId]);
    await signIn(db, adminId);
    expect(await status(db)).toBe("unavailable");
    expect(await refused(db)).toBe(true);
  }));
test("signed-out visitors cannot claim admin", async () =>
  scenario(false, async (db) => {
    await db.exec("SET ROLE anon");
    expect(await refused(db)).toBe(true);
  }));
test("signed-in users cannot write roles or setup directly", async () =>
  scenario(true, async (db) => {
    await signIn(db, laterId);
    expect(
      await refused(
        db,
        `insert into public.user_roles(user_id,role) values ('${laterId}','admin')`,
      ),
    ).toBe(true);
    expect(await refused(db, "update public.admin_setup set claimed_at=null")).toBe(true);
  }));
