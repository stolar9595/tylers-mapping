import { expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

async function scenario(run: (db: PGlite) => Promise<void>) {
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated;
      CREATE SCHEMA auth; CREATE SCHEMA storage;
      GRANT USAGE ON SCHEMA auth, storage TO anon, authenticated;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
      CREATE FUNCTION public.has_role(uuid, text) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT $1 = '00000000-0000-4000-8000-000000000001'::uuid AND $2 = 'admin' $$;
      CREATE TABLE storage.objects(bucket_id text, name text);
      GRANT SELECT, INSERT, DELETE ON storage.objects TO anon, authenticated;
      ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
      CREATE TABLE public.catalog_datasets(type text, url text);
      GRANT SELECT ON public.catalog_datasets TO anon, authenticated;
      INSERT INTO storage.objects VALUES ('catalog-data','listed.geojson'), ('catalog-data','unlisted.geojson');
      INSERT INTO public.catalog_datasets VALUES ('geojson','https://example.test/storage/v1/object/authenticated/catalog-data/listed.geojson');
    `);
    await db.exec(
      await readFile(
        new URL("../../drizzle/migrations/0003_catalog_device_files.sql", import.meta.url),
        "utf8",
      ),
    );
    await run(db);
  } finally {
    await db.close();
  }
}

test("visitors read listed dataset files but not unlisted files", async () =>
  scenario(async (db) => {
    await db.exec("SET ROLE anon");
    const result = await db.query<{ name: string }>("select name from storage.objects");
    expect(result.rows.length).toBe(1);
    expect(result.rows[0]?.name).toBe("listed.geojson");
  }));

test("ordinary accounts cannot upload catalog files", async () =>
  scenario(async (db) => {
    await db.exec(
      "select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false); SET ROLE authenticated",
    );
    let denied = false;
    try {
      await db.exec("insert into storage.objects values ('catalog-data','blocked.geojson')");
    } catch {
      denied = true;
    }
    expect(denied).toBe(true);
  }));

test("admins can upload and remove catalog files", async () =>
  scenario(async (db) => {
    await db.exec(
      "select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false); SET ROLE authenticated",
    );
    await db.exec("insert into storage.objects values ('catalog-data','new.geojson')");
    const uploaded = await db.query("select name from storage.objects where name='new.geojson'");
    expect(uploaded.rows.length).toBe(1);
    await db.exec("delete from storage.objects where name='new.geojson'");
    const removed = await db.query("select name from storage.objects where name='new.geojson'");
    expect(removed.rows.length).toBe(0);
  }));
