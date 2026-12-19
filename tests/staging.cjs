const {PGlite}=require('@electric-sql/pglite')
const assert=require('node:assert/strict')
const fs=require('node:fs')

async function check(){
  const db=new PGlite()
  const a='00000000-0000-4000-8000-000000000001', b=a.slice(0,-1)+'2'
  await db.exec(`create role authenticated; create role anon;
    create schema auth; create table auth.users(id uuid primary key);
    insert into auth.users values ('${a}'),('${b}');
    create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
    grant usage on schema auth to authenticated;`)
  const sql=fs.readFileSync('review/staging.sql','utf8')
  await db.exec(sql)
  const denied=q=>assert.rejects(db.query(q),{code:'42501'})
  const rpc=(owner,n)=>`select workspace_compare_swap('${owner}',${n},'{}') as revision`
  await db.exec(`set role authenticated; set test.uid='${a}'`)
  assert.equal((await db.query(rpc(a,0))).rows[0].revision,1)
  assert.equal((await db.query(rpc(a,0))).rows[0].revision,null)
  // Only one writer can advance a given revision. A stale retry must
  // leave the winning payload intact, even for the same owner.
  const update=label=>db.query(`select workspace_compare_swap('${a}',1,jsonb_build_object('label',$1::text)) as revision`,[label])
  assert.equal((await update('first')).rows[0].revision,2)
  assert.equal((await update('stale')).rows[0].revision,null)
  assert.deepEqual((await db.query('select data from workspace_sync')).rows[0].data,{label:'first'})
  await denied('delete from workspace_sync')
  await db.exec(`insert into trips(owner_id,name,data) values ('${a}','test','{}')`)
  await denied('update workspace_sync set revision=5')
  await db.exec(`set test.uid='${b}'`)
  for(const table of ['trips','workspace_sync']){
    assert.equal((await db.query('select * from '+table)).rows.length,0)
  }
  await denied(rpc(a,2))
  await denied(`insert into trips(owner_id,name,data) values ('${a}','test','{}')`)
  await denied(`insert into workspace_sync values ('${b}',1,'{}')`)
  await db.exec('reset role;set role anon')
  await denied(rpc(b,0))
  await db.close()
  console.log('PASS isolated staging schema, CAS, API role grants and owner-only RLS')
}
check().catch(e=>{console.error(e.message);process.exitCode=1})
