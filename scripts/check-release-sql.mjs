// Isolated PostgreSQL verification. No hosted credentials or database are used.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

let modulePath;
for (const bin of (process.env.PATH ?? '').split(path.delimiter)) {
  if (!bin.includes('_npx') || path.basename(bin) !== '.bin') continue;
  try { modulePath = createRequire(path.join(path.dirname(bin), 'verify.cjs')).resolve('@electric-sql/pglite'); break; }
  catch { /* Try the next npm exec path. */ }
}
if (!modulePath) throw new Error('Run npm run test:database to load the isolated PostgreSQL test tool.');
const { PGlite } = await import(pathToFileURL(modulePath).href);
const db = new PGlite();
const a = '11111111-1111-4111-8111-111111111111';
const b = '22222222-2222-4222-8222-222222222222';
const c = '33333333-3333-4333-8333-333333333333';
let passed = 0;
async function check(label, fn) { await fn(); console.log('PASS ' + label); passed++; }
async function asUser(id, fn) {
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id ?? '']);
  await db.exec(id ? 'set role authenticated' : 'set role anon');
  try { return await fn(); } finally { await db.exec('reset role'); }
}
const count = async sql => Number((await db.query(sql)).rows[0].count);
try {
  // Minimal Supabase-owned schemas; application setup/migrations are the real files.
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema storage;
    create table auth.users(id uuid primary key, raw_user_meta_data jsonb default '{}'::jsonb);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid;
    $$;
    create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner_id text);
    alter table storage.objects enable row level security;
    create function storage.foldername(name text) returns text[] language sql immutable as $$
      select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1];
    $$;
    grant usage on schema auth,storage,public to anon,authenticated,service_role;
    grant select,insert,delete on storage.objects to anon,authenticated;
    alter default privileges in schema public grant usage,select on sequences to authenticated;
  `);
  for (const file of ['supabase/setup_profiles.sql', 'supabase/setup_recipes.sql']) await db.exec(await readFile(file, 'utf8'));
  for (const file of (await readdir('supabase/migrations')).filter(file => file.endsWith('.sql')).sort()) {
    await db.exec(await readFile(path.join('supabase/migrations', file), 'utf8'));
  }
  console.log('PASS all active setup files and migrations apply'); passed++;
  await db.query('insert into auth.users(id) values ($1),($2),($3)', [a,b,c]);
  const insertRecipe = (owner, extra = {}) => db.query(`insert into public.recipes
    (user_id,name,author,category,minutes,servings,description,ingredients,steps,photo_path)
    values ($1,'Test stew','Test cook','Meals',30,2,'Test recipe',$2::jsonb,$3::jsonb,$4) returning id`,
    [owner, JSON.stringify(extra.ingredients ?? ['1 cup water']), JSON.stringify(['Boil the water']), extra.photo ?? null]);
  const aRecipe = Number((await asUser(a, () => insertRecipe(a, { photo: a + '/first.jpg' }))).rows[0].id);
  const bRecipe = Number((await asUser(b, () => insertRecipe(b))).rows[0].id);
  await check('guests can browse public recipes but cannot publish', async () => {
    await asUser(null, async () => {
      assert.equal(await count('select count(*) from public.recipes'), 2);
      await assert.rejects(() => insertRecipe(a));
    });
  });
  await check('ownership and moderation columns cannot be spoofed', async () => {
    await asUser(b, async () => {
      await assert.rejects(() => insertRecipe(a));
      assert.equal((await db.query('delete from public.recipes where id=$1 returning id', [aRecipe])).rows.length, 0);
      await assert.rejects(() => db.exec('update public.recipes set is_hidden=true'));
    });
  });
  await check('recipe arrays and uploaded-photo ownership are validated on the server', async () => {
    await asUser(a, async () => {
      for (const ingredients of [[], [3], [''], ['x'.repeat(501)]]) {
        await assert.rejects(() => insertRecipe(a, { ingredients }));
      }
      await assert.rejects(() => insertRecipe(a, { photo: b + '/victim.jpg' }));
      await assert.rejects(() => db.query('update public.profiles set avatar_path=$1 where id=$2',[b+'/victim.jpg',a]));
    });
  });
  await asUser(a, async () => {
    await db.query('insert into public.cook_follows(follower_id,cook_id) values ($1,$2)',[a,b]);
    await db.query('insert into public.direct_messages(recipient_id,body) values ($1,$2)',[b,'Hello']);
  });
  const messageId = Number((await db.query('select id from public.direct_messages limit 1')).rows[0].id);
  await check('reports accept a received message and stay private', async () => {
    await asUser(b, async () => {
      await db.query("select public.report_content('Harassment report',null,null,$1)",[messageId]);
      await assert.rejects(() => db.exec('select * from public.content_reports'));
      await assert.rejects(() => db.query("select public.report_content('Invalid report',null,null,$1)",[messageId+999]));
    });
    await asUser(c, () => assert.rejects(() => db.query("select public.report_content('Private message',null,null,$1)",[messageId])));
  });
  await check('report limits are enforced inside the database', async () => {
    await asUser(c, async () => {
      for (let index=0; index<10; index++) await db.query("select public.report_content('Spam recipe', $1)",[bRecipe]);
      await assert.rejects(() => db.query("select public.report_content('Spam recipe', $1)",[bRecipe]));
    });
  });
  await asUser(b, () => db.query('insert into public.cook_blocks(blocked_id) values ($1)',[a]));
  await check('blocks hide both directions and stop direct API message/follow inserts', async () => {
    for (const [user, peer] of [[a,b],[b,a]]) await asUser(user, async () => {
      assert.equal(await count('select count(*) from public.recipes'), 1);
      assert.equal(await count('select count(*) from public.direct_messages'), 0);
      assert.equal((await db.query('select * from public.my_recipe_inbox()')).rows.length, 0);
      assert.equal((await db.query('select * from public.my_recipe_followers()')).rows.length, 0);
      assert.equal(Number((await db.query('select public.my_unread_dm_count() as count')).rows[0].count), 0);
      await assert.rejects(() => db.query('insert into public.direct_messages(recipient_id,body) values ($1,$2)',[peer,'Bypass attempt']));
      await assert.rejects(() => db.query('insert into public.cook_follows(follower_id,cook_id) values ($1,$2)',[user,peer]));
    });
    await asUser(a, async () => assert.equal(await count('select count(*) from public.cook_blocks'), 0));
    await asUser(b, () => db.query('delete from public.cook_blocks where blocked_id=$1',[a]));
    await asUser(a, async () => assert.equal(await count('select count(*) from public.direct_messages'), 1));
  });
  await check('moderators can hide recipes from guests and signed-in users', async () => {
    await db.query('update public.recipes set is_hidden=true where id=$1',[bRecipe]);
    for (const user of [null,a,b]) await asUser(user, async () => assert.equal(await count('select count(*) from public.recipes'),1));
    await db.query('update public.recipes set is_hidden=false where id=$1',[bRecipe]);
  });
  await check('storage deletes are restricted and uploads require an active profile', async () => {
    await db.query("insert into storage.objects(bucket_id,name) values ('recipe-photos',$1),('recipe-photos',$2)",[a+'/first.jpg',b+'/keep.jpg']);
    await asUser(a, async () => {
      assert.equal((await db.query("delete from storage.objects where name=$1 returning id",[b+'/keep.jpg'])).rows.length,0);
      await db.query("select public.queue_uploaded_photo('recipe-photos',$1)",[a+'/first.jpg']);
      await assert.rejects(() => db.query("select public.queue_uploaded_photo('recipe-photos',$1)",[b+'/keep.jpg']));
      await assert.rejects(() => db.exec('select * from public.photo_cleanup_queue'));
    });
  });
  await check('photo replacement and recipe deletion queue cleanup and remove bookmarks', async () => {
    await asUser(a, () => db.query('update public.recipes set photo_path=$1 where id=$2',[a+'/replacement.jpg',aRecipe]));
    await asUser(b, () => db.query('insert into public.recipe_bookmarks(user_id,recipe_id) values ($1,$2)',[b,-aRecipe]));
    await asUser(a, () => db.query('delete from public.recipes where id=$1',[aRecipe]));
    assert.equal(await count('select count(*) from public.recipe_bookmarks'),0);
    assert.equal(await count('select count(*) from public.photo_cleanup_queue'),2);
  });
  await check('account cascade removes its data while preserving unrelated cooks and reports', async () => {
    await db.query('delete from auth.users where id=$1',[b]);
    assert.equal(await count('select count(*) from public.recipes'),0);
    assert.equal(await count('select count(*) from public.direct_messages'),0);
    assert.equal(await count('select count(*) from auth.users'),2);
    assert.equal(await count('select count(*) from public.content_reports'),11);
    await asUser(b, () => assert.rejects(() => db.query("insert into storage.objects(bucket_id,name) values ('recipe-photos',$1)",[b+'/stale-token.jpg'])));
  });
  console.log(`${passed} database checks passed. Hosted Supabase still needs acceptance testing.`);
} finally { await db.close(); }
