import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import ts from 'typescript';
const sourceRoot=existsSync(new URL('../src/',import.meta.url))?'../src/':'../';
function load(path,dependencies={}) {
 const content=readFileSync(new URL(sourceRoot+path,import.meta.url),'utf8');
 const code=ts.transpileModule(content,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const output={};new Function('require','exports',code)(name=>{assert.ok(name in dependencies,name);return dependencies[name];},output);return output;
}
const {safeReturnTo}=load('lib/auth/return-to.ts');
const id='00000000-0000-4000-8000-000000000001';
const context={params:Promise.resolve({id})};
function savedRoute({user={id:'account-a'},error=null,exists=true,anonymous=false}={}) {
 const calls=[],saved=new Set();
 const client={auth:{getUser:async()=>({data:{user:user?{...user,is_anonymous:anonymous}:null},error:null})},rpc:async(name,args)=>{calls.push({name,args});return {data:exists?[{id}]:[],error:null};},from:table=>{
  const filters={};let removing=false;
  const query={select(){return query;},eq(k,v){filters[k]=v;return query;},maybeSingle:async()=>({data:saved.has(filters.user_id+':'+filters.event_id)?{event_id:id}:null,error}),delete(){removing=true;return query;},upsert:async(payload,options)=>{calls.push({table,payload,options});if(!error)saved.add(payload.user_id+':'+payload.event_id);return {error};},then(resolve){calls.push({table,filters,removing});if(removing&&!error)saved.delete(filters.user_id+':'+filters.event_id);resolve({error});}};return query;
 }};
 const route=load('app/api/events/[id]/saved/route.ts',{'next/server':{NextResponse:{json:(data,opts)=>Response.json(data,opts)}},'@/lib/supabase/server':{createClient:async()=>client}});
 const request=(body,extra={})=>new Request('https://capry.test/api/events/'+id+'/saved',{method:'POST',headers:{origin:'https://capry.test',host:'capry.test','content-type':'application/json',...extra},body:typeof body==='string'?body:JSON.stringify(body)});
 return {...route,request,calls,saved};
}
test('los destinos después de entrar están limitados a rutas internas conocidas',()=>{
 for(const path of ['/guardados','/mis-eventos','/?publicar=1#mapa','/evento/'+id])assert.equal(safeReturnTo(path),path);
 for(const path of ['https://evil.test','//evil.test','/\\evil.test','javascript:alert(1)','/guardados?redirect=evil',{},null,'/%2f%2fevil.test'])assert.equal(safeReturnTo(path),'/');
});
test('guardar, volver a leer, repetir y quitar mantiene el estado de la cuenta',async()=>{
 const r=savedRoute();
 assert.equal((await (await r.GET(new Request('https://capry.test'),context)).json()).saved,false);
 for(let i=0;i<2;i++)assert.equal((await r.POST(r.request({saved:true,user_id:'forged-user'}),context)).status,200);
 assert.equal(r.saved.size,1);
 assert.equal((await (await r.GET(new Request('https://capry.test'),context)).json()).saved,true);
 const write=r.calls.find(x=>x.payload);assert.equal(write.payload.user_id,'account-a');assert.equal(write.options.ignoreDuplicates,true);
 const response=await r.POST(r.request({saved:false}),context);assert.equal(response.status,200);assert.equal(r.saved.size,0);
 assert.equal(response.headers.get('cache-control'),'private, no-store');
 assert.equal(r.calls.find(x=>x.removing).filters.user_id,'account-a');
});
for(const options of [{user:null},{anonymous:true}])test('los guardados requieren una cuenta no anónima: '+JSON.stringify(options),async()=>{
 const r=savedRoute(options);assert.equal((await r.GET(new Request('https://capry.test'),context)).status,401);assert.equal((await r.POST(r.request({saved:true}),context)).status,401);assert.equal(r.calls.length,0);
});
test('la escritura rechaza otro origen, formato incorrecto y entradas malformadas',async()=>{
 const r=savedRoute();
 assert.equal((await r.POST(r.request({saved:true},{origin:'https://evil.test'}),context)).status,403);
 assert.equal((await r.POST(r.request({saved:true},{'content-type':'text/plain'}),context)).status,415);
 for(const body of [{saved:'true'},[],{},'bad json'])assert.equal((await r.POST(r.request(body),context)).status,400);
 assert.equal((await r.POST(r.request({saved:true}),{params:Promise.resolve({id:'bad'})})).status,400);
 assert.equal(r.calls.length,0);
});
test('no se guardan fiestas inexistentes y se informa un fallo de base sin simular éxito',async()=>{
 const absent=savedRoute({exists:false});assert.equal((await absent.POST(absent.request({saved:true}),context)).status,404);
 const broken=savedRoute({error:{message:'offline'}});assert.equal((await broken.POST(broken.request({saved:true}),context)).status,503);assert.equal(broken.saved.size,0);
});
function collectionClient(kind,{failed=false}={}) {
 const calls=[],ids=Array.from({length:12},(_,i)=>String(i));let active=0,max=0;
 const query={select(){return query;},eq(k,v){calls.push({filter:k,value:v});return query;},order(){return query;},limit(n){calls.push({limit:n});return Promise.resolve({data:ids.map(event_id=>({event_id})),error:failed?new Error('offline'):null});}};
 const client={from(table){calls.push({table});return query;},async rpc(name,args){calls.push({name,args});if(name==='my_event_ids')return {data:ids.map(id=>({id})),error:failed?new Error('offline'):null};active++;max=Math.max(max,active);await new Promise(resolve=>setImmediate(resolve));active--;return {data:[{id:args.p_event_id}],error:null};}};
 const {readCollection}=load('lib/events/collection.ts',{'./public-event':{toPublicEvent:row=>row},'./designs':{withEventDesigns:async(_,events)=>events}});
 return {calls,read:()=>readCollection(client,'owner',kind),max:()=>max};
}
test('Guardados filtra por dueño y obtiene las fichas con concurrencia limitada',async()=>{
 const c=collectionClient('saved');const events=await c.read();assert.equal(events.length,12);assert.ok(c.calls.some(x=>x.filter==='user_id'&&x.value==='owner'));assert.ok(c.calls.some(x=>x.limit===50));assert.ok(c.max()<=5);
});
test('Mis eventos consulta la función de identidad del servidor sin aceptar otro usuario',async()=>{
 const c=collectionClient('mine');await c.read();assert.ok(c.calls.some(x=>x.name==='my_event_ids'&&x.args===undefined));assert.ok(!c.calls.some(x=>x.table==='events'));
});
test('un fallo al recuperar la colección se distingue de una lista vacía',async()=>{
 await assert.rejects(collectionClient('saved',{failed:true}).read(),/offline/);
 await assert.rejects(collectionClient('mine',{failed:true}).read(),/offline/);
});
test('iniciar sesión vuelve al destino elegido y conserva ese destino ante un error',async()=>{
 let fail=false;
 const actions=load('app/auth/actions.ts',{'@/lib/auth/return-to':{safeReturnTo},'next/navigation':{redirect:url=>{throw new Error('REDIRECT '+url);}},'@/lib/supabase/server':{createClient:async()=>({auth:{signInWithPassword:async()=>({error:fail?{}:null})}})}});
 const form=new FormData();form.set('email','student@example.test');form.set('password','fixture-password');form.set('next','/guardados');
 await assert.rejects(actions.signIn(form),/REDIRECT \/guardados/);fail=true;
 await assert.rejects(actions.signIn(form),/error=acceso&next=%2Fguardados/);
});
