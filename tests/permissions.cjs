const { PGlite } = require('@electric-sql/pglite')
const assert = require('node:assert/strict')
async function test(){
  const db = new PGlite()
  const a='00000000-0000-4000-8000-000000000001', b=a.slice(0,-1)+'2'
  await db.exec(`create role authenticated; create role anon;
    create schema auth;
    create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
    grant usage on schema auth to authenticated;
    create function public.rls_auto_enable() returns event_trigger language plpgsql security definer as $$begin end;$$;
    create table workspace_sync(owner_id uuid primary key,revision bigint,data jsonb,updated_at timestamptz default now());
    alter table workspace_sync enable row level security;
    grant select,insert,update on workspace_sync to authenticated;
    create policy workspace_read on workspace_sync for select to authenticated using(owner_id=(select auth.uid()));
    create policy workspace_insert on workspace_sync for insert to authenticated with check(owner_id=(select auth.uid()));
    create policy workspace_update on workspace_sync for update to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
    set role authenticated;set test.uid='${a}';
    insert into workspace_sync values ('${a}',1,'{}');
    update workspace_sync set revision=8;
    reset role;`)
  await db.exec(require('fs').readFileSync('review/permissions.sql','utf8'))
  const denied=sql=>assert.rejects(db.query(sql),{code:'42501'})
  const value=async sql=>(await db.query('select '+sql+' as v')).rows[0].v
  const rpc=(id,n)=>`workspace_compare_swap('${id}',${n},'{}')`
  await db.exec('set role authenticated')
  assert.equal(await value(rpc(a,8)),9)
  assert.equal(await value(rpc(a,8)),null)
  assert.equal(await value("has_function_privilege('rls_auto_enable()', 'execute')"),false)
  await denied('update workspace_sync set revision=20')
  await denied('delete from workspace_sync')
  await db.exec(`set test.uid='${b}'`)
  assert.equal(await value('(select count(*)::int from workspace_sync)'),0)
  await denied('select '+rpc(a,9))
  await denied(`insert into workspace_sync values ('${b}',1,'{}')`)
  assert.equal(await value(rpc(b,0)),1)
  assert.equal(await value(rpc(b,0)),null)
  await db.exec('reset role;set role anon')
  await denied('select '+rpc(b,1))
  await denied('select * from workspace_sync')
  await db.close()
  console.log('PASS isolated PostgreSQL permissions, RLS, CAS')
}
test().catch(e=>{console.error(e.message);process.exitCode=1})
