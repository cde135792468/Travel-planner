const assert = require('node:assert/strict')
const places = require('../api/places.js')
async function test() {
  let calls = 0
  global.fetch = async (url, options) => {
    calls++
    assert.equal(url.origin,'https://photon.komoot.io')
    assert.equal(url.searchParams.get('q'),'京都 & 大阪')
    assert.equal(options.headers.cookie,undefined)
    assert.equal(options.headers.authorization,undefined)
    return {ok:true,json:async()=>({features:[{properties:{name:'京都',extra:1},geometry:{coordinates:[135,35]}}]})}
  }
  const res = {setHeader(){}, status(code){this.code=code;return this}, json(body){return body}}
  const req = {method:'GET',query:{q:'京都 & 大阪'},headers:{cookie:'fixture',authorization:'fixture'}}
  const body = await places(req,res)
  assert.equal(res.code,200)
  assert.deepEqual(body.features[0].properties,{name:'京都'})
  assert.deepEqual(body.features[0].geometry.coordinates,[135,35])
  await places({...req,method:'POST'},res)
  assert.equal(res.code,400)
  await places({...req,query:{q:['bad']}},res)
  assert.equal(calls,1)
  global.fetch = async()=>{throw Error('offline')}
  await places(req,res)
  assert.equal(res.code,502)
  console.log('PASS map lookup input, credentials, response and network errors')
}
test().catch(e=>{console.error(e);process.exitCode=1})
