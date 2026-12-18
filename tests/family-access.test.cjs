const assert = require('node:assert/strict')
const {can} = require('../prototype/family-access.js')
const trip = {id:'a',ownerId:'owner',members:[
 {userId:'e',tripId:'a',status:'active',role:'editor'},
 {userId:'v',tripId:'a',status:'active',role:'viewer'},
 {userId:'r',tripId:'a',status:'revoked',role:'editor'},
 {userId:'x',tripId:'b',status:'active',role:'editor'},
 {userId:'p',tripId:'a',status:'active',role:'owner'}
]}
for(const [id,action,expected] of [
 ['owner','invite',true],['owner','delete',true],['e','edit',true],
 ['e','invite',false],['v','read',true],['v','edit',false],
 ['r','read',false],['x','read',false],['p','delete',false],
 ['unknown','read',false],['owner','unknown',false]
]) assert.equal(can({id},trip,action),expected,id+':'+action)
assert.equal(can(null,trip,'read'),false)
console.log('12 family permission assertions passed')
