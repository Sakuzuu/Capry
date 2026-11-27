import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import ts from 'typescript';
const root=existsSync(new URL('../src/',import.meta.url))?'../src/':'../';
function load(path,dependencies={}) {
 const code=ts.transpileModule(readFileSync(new URL(root+path,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const output={};new Function('require','exports',code)(name=>{assert.ok(name in dependencies,name);return dependencies[name];},output);return output;
}
const pagination=load('lib/events/collection-pagination.ts');
const {collectionPageSize,parseCollectionCursor,appendCollectionPage}=pagination;
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const at='2026-11-26T23:59:59.123456+00:00';
function collection({count=13,error=null}={}) {
 const calls=[],designs=[];
 const rows=Array.from({length:count},(_,i)=>({id:id(i+1),cursor_at:at}));
 const client={rpc:async(name,args)=>{calls.push({name,args});return {data:rows,error};}};
 const {readCollection}=load('lib/events/collection.ts',{'./collection-pagination':pagination,'./public-event':{toPublicEvent:row=>row},'./designs':{withEventDesigns:async(_,events)=>{designs.push(events);return events;}}});
 return {calls,designs,read:(kind='mine',cursor=null)=>readCollection(client,kind,cursor)};
}
test('las primeras 12 fichas requieren una sola consulta de agregados y una de portadas',async()=>{
 const c=collection(),page=await c.read();
 assert.equal(page.events.length,12);assert.equal(c.calls.length,1);assert.equal(c.designs.length,1);assert.equal(c.designs[0].length,12);
 assert.equal(c.calls[0].name,'collection_event_page');assert.equal(c.calls[0].args.p_limit,collectionPageSize+1);
 assert.equal(page.nextCursor,at+'~'+id(12));assert.ok(!('cursor_at' in page.events[0]));
});
test('Guardados utiliza la misma consulta privada sin recibir identificadores de cuenta',async()=>{
 const c=collection();await c.read('saved');assert.deepEqual(c.calls[0].args,{p_kind:'saved',p_before_at:null,p_before_id:null,p_limit:13});
});
test('el cursor conserva microsegundos y el desempate por identificador',async()=>{
 const cursor=parseCollectionCursor(at+'~'+id(12)),c=collection();await c.read('mine',cursor);
 assert.equal(c.calls[0].args.p_before_at,at);assert.equal(c.calls[0].args.p_before_id,id(12));
});
for(const count of [0,1,12])test('la última página de '+count+' fichas no anuncia más resultados',async()=>{
 const c=collection({count}),page=await c.read();assert.equal(page.events.length,count);assert.equal(page.nextCursor,null);
});
test('los errores de consulta conservan la distinción entre fallo y colección vacía',async()=>{
 const c=collection({error:new Error('offline')});await assert.rejects(c.read(),/offline/);assert.equal(c.designs.length,0);
});
test('los cursores manipulados se rechazan antes de consultar',()=>{
 assert.equal(parseCollectionCursor(null),null);
 for(const value of ['',at,'foo~'+id(1),at+'~bad',at+'~'+id(1)+'~extra','x'.repeat(101),'2026-99-99T00:00:00Z~'+id(1)])assert.throws(()=>parseCollectionCursor(value));
});
test('al añadir páginas se conservan el orden y las fichas ya visibles sin duplicados',()=>{
 const first=[{id:id(1)},{id:id(2)}],next=[{id:id(2)},{id:id(3)},{id:id(3)}];
 const merged=appendCollectionPage(first,next);assert.deepEqual(merged.map(e=>e.id),[id(1),id(2),id(3)]);assert.equal(merged[0],first[0]);assert.equal(first.length,2);
});
function route({user={id:id(99)},anonymous=false,authError=null,failure=false}={}) {
 const calls=[];
 const client={auth:{getUser:async()=>({data:{user:user?{...user,is_anonymous:anonymous}:null},error:authError})}};
 const handler=load('app/api/collections/[kind]/route.ts',{'next/server':{NextResponse:{json:(data,options)=>Response.json(data,options)}},'@/lib/supabase/server':{createClient:async()=>client},'@/lib/events/collection-pagination':pagination,'@/lib/events/collection':{readCollection:async(c,kind,cursor)=>{assert.equal(c,client);calls.push({kind,cursor});if(failure)throw new Error('database');return {events:[],nextCursor:null};}}});
 const get=(kind='mine',query='')=>handler.GET({nextUrl:new URL('https://capry.test/api/collections/'+kind+query)},{params:Promise.resolve({kind})});
 return {calls,get};
}
for(const options of [{user:null},{anonymous:true},{authError:new Error('expired')}])test('la API rechaza sesiones inexistentes, anónimas o vencidas '+JSON.stringify(options),async()=>{
 const r=route(options),response=await r.get();assert.equal(response.status,401);assert.equal(r.calls.length,0);assert.equal(response.headers.get('cache-control'),'private, no-store');
});
test('la API valida la lista y el cursor antes de consultar',async()=>{
 const r=route();assert.equal((await r.get('other')).status,400);assert.equal((await r.get('mine','?cursor=bad')).status,400);assert.equal(r.calls.length,0);
});
test('la API no permite cambiar de dueño ni el tamaño del lote desde la URL',async()=>{
 const r=route(),response=await r.get('saved','?user_id=other&limit=5000');assert.equal(response.status,200);assert.deepEqual(r.calls,[{kind:'saved',cursor:null}]);assert.equal(response.headers.get('vary'),'Cookie');
});
test('la API devuelve un error recuperable sin convertir fallos en listas vacías',async()=>{
 const r=route({failure:true}),response=await r.get();assert.equal(response.status,503);assert.match((await response.json()).error,/Vuelve a intentarlo/);
});
