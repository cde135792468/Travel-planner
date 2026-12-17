let listener, user, rows={}, writes=0, lose=false, race=false, hold=false, release
function authEvent(type,id){
  user=id?{id,email:id+'@example.test'}:null
  listener(type,user?{user}:null)
}
const auth={
  onAuthStateChange(fn){listener=fn;authEvent('INITIAL_SESSION',null)},
  signUp:async options=>{window.redirect=options.options.emailRedirectTo;return {data:{}}},
  signInWithPassword:async({email})=>{authEvent('SIGNED_IN',email.split('@')[0]);return {data:{session:{user}}}},
  signOut:async()=>{authEvent('SIGNED_OUT');return {}},
  getUser:async()=>({data:{user}}),
  resetPasswordForEmail:async(email,options)=>{window.link=options.redirectTo;return {}},
  updateUser:async({password})=>{window.updated=password.length;return {}}
}
window.supabase={createClient:()=>({
  auth,
  from(table){
    if(table!=='workspace_sync')throw Error('unexpected table')
    return {
      select(){return this},
      eq(k,id){this.owner=id;return this},
      limit(){return this},
      async abortSignal(signal){
        if(this.owner!==user.id)throw Error('owner')
        const data=rows[this.owner]?[structuredClone(rows[this.owner])]:[]
        if(hold)await new Promise(resolve=>{release=resolve;signal.addEventListener('abort',resolve)})
        return {data}
      }
    }
  },
  rpc(name,{p_owner:id,p_expected,p_data}){
    return {async abortSignal(){
      if(name!=='workspace_compare_swap'||id!==user.id)throw Error('owner')
      if(race){race=false;rows[id].revision++;rows[id].data.trips[0].name='遠端'}
      if((rows[id]?.revision||0)!==p_expected)return {data:null}
      rows[id]={revision:p_expected+1,data:p_data}
      writes++
      if(lose){lose=false;throw Error('connection lost')}
      return {data:rows[id].revision}
    }}
  }
})}
