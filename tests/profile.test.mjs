import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import ts from 'typescript';
const root=existsSync(new URL('../src/',import.meta.url))?'../src/':'../';
function load(path,deps={}) {
 const code=ts.transpileModule(readFileSync(new URL(root+path,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const exports={};new Function('require','exports',code)(name=>{assert.ok(name in deps,name);return deps[name];},exports);return exports;
}
const validation=load('lib/auth/profile-validation.ts');
const profile=load('lib/auth/profile.ts',{'./profile-validation':validation});
const uid='00000000-0000-4000-8000-000000000001',photo='00000000-0000-4000-8000-000000000002.jpg',old=uid+'/'+photo;
const jpeg=new Uint8Array(64);jpeg.set([255,216,255]);jpeg.set([255,217],62);
function setup({anonymous=false,user=true,uploadError=false,saveError=false}={}) {
 let current={id:uid,email:'isaac@example.test',is_anonymous:anonymous,user_metadata:{capry_nick:'Isaac',capry_avatar_path:old}};
 const calls=[];
 const storage={upload:async(path,bytes,options)=>{calls.push({type:'upload',path,bytes,options});return {error:uploadError?new Error('offline'):null};},remove:async paths=>{calls.push({type:'remove',paths});return {error:null};},createSignedUrl:async(path,expiry)=>{calls.push({type:'sign',path,expiry});return {data:{signedUrl:'https://photo.test/'+path},error:null};}};
 const client={auth:{getUser:async()=>({data:{user:user?current:null},error:null}),updateUser:async({data})=>{calls.push({type:'update',data});if(saveError)return {data:{user:null},error:new Error('offline')};current={...current,user_metadata:{...current.user_metadata,...data}};return {data:{user:current},error:null};}},storage:{from:bucket=>{assert.equal(bucket,'capry-avatars');return storage;}}};
 const route=load('app/api/profile/route.ts',{'next/server':{NextResponse:{json:(body,init)=>Response.json(body,init)}},'@/lib/supabase/server':{createClient:async()=>client},'@/lib/auth/profile-validation':validation,'@/lib/auth/profile':profile});
 const request=(nick='Nuevo nick',file=null,remove=false)=>{const form=new FormData();form.set('nick',nick);form.set('userId','forged-account');form.set('removeAvatar',String(remove));if(file)form.set('avatar',file);return new Request('https://capry.test/api/profile',{method:'POST',headers:{origin:'https://capry.test',host:'capry.test'},body:form});};
 return {...route,calls,request,current:()=>current,client};
}
test('el nick se normaliza y no admite valores fuera de los límites',()=>{
 assert.equal(validation.validateNick('  José   Paz_1 ').nick,'José Paz_1');
 for(const nick of ['a','x'.repeat(25),'<script>alert(1)</script>',null,'name\u0000'])assert.ok(validation.validateNick(nick).error);
});
test('solo se firman fotos bajo el directorio de la cuenta',async()=>{
 assert.equal(validation.ownAvatarPath(uid,old),old);
 for(const path of [old+'/',old+'/extra','../'+photo,'https://remote.test/a.jpg','foreign/'+photo])assert.equal(validation.ownAvatarPath(uid,path),null);
 const r=setup();const u={...r.current(),user_metadata:{capry_nick:'Isaac',capry_avatar_path:'foreign/'+photo}};
 const result=await profile.readProfile(r.client,u);assert.equal(result.avatarUrl,null);assert.equal(r.calls.filter(x=>x.type==='sign').length,0);
});
for(const options of [{user:false},{anonymous:true}])test('Configuración exige una cuenta no anónima '+JSON.stringify(options),async()=>{
 const r=setup(options);assert.equal((await r.GET()).status,401);assert.equal((await r.POST(r.request())).status,401);assert.equal(r.calls.length,0);
});
test('guardar nick conserva la foto existente y la lectura devuelve el perfil actualizado',async()=>{
 const r=setup();const response=await r.POST(r.request('  Isaac_Paz  '));assert.equal(response.status,200);
 const data=await response.json();assert.equal(data.nick,'Isaac_Paz');assert.equal(data.userId,uid);assert.equal(r.current().user_metadata.capry_avatar_path,old);
 assert.equal((await (await r.GET()).json()).nick,'Isaac_Paz');assert.equal(response.headers.get('cache-control'),'private, no-store');
 assert.ok(!('userId' in r.calls.find(x=>x.type==='update').data));
});
test('subir una foto guarda una ruta aleatoria propia y retira la anterior después del perfil',async()=>{
 const r=setup();const response=await r.POST(r.request('Isaac',new File([jpeg],'source.jpg',{type:'image/jpeg'})));assert.equal(response.status,200);
 const upload=r.calls.find(x=>x.type==='upload');assert.ok(upload.path.startsWith(uid+'/'));assert.notEqual(upload.path,old);assert.equal(upload.options.upsert,false);
 assert.ok(r.calls.findIndex(x=>x.type==='remove')>r.calls.findIndex(x=>x.type==='update'));
 assert.equal(r.current().user_metadata.capry_avatar_path,upload.path);assert.ok(r.calls.find(x=>x.type==='remove').paths.includes(old));
});
test('un error de guardado retira solo el nuevo borrador y conserva el perfil anterior',async()=>{
 const r=setup({saveError:true});const response=await r.POST(r.request('Cambio',new File([jpeg],'photo.jpg',{type:'image/jpeg'})));assert.equal(response.status,503);
 assert.equal(r.current().user_metadata.capry_nick,'Isaac');assert.equal(r.current().user_metadata.capry_avatar_path,old);
 const removed=r.calls.filter(x=>x.type==='remove').flatMap(x=>x.paths);assert.ok(!removed.includes(old));assert.ok(removed.includes(r.calls.find(x=>x.type==='upload').path));
});
test('un error de subida no cambia el nick ni elimina la foto anterior',async()=>{
 const r=setup({uploadError:true});assert.equal((await r.POST(r.request('Cambio',new File([jpeg],'photo.jpg',{type:'image/jpeg'})))).status,503);
 assert.equal(r.calls.some(x=>x.type==='update'),false);assert.equal(r.current().user_metadata.capry_avatar_path,old);
});
test('quitar la foto mantiene el nick y aplica el cambio antes de retirar el archivo',async()=>{
 const r=setup();assert.equal((await r.POST(r.request('Isaac',null,true))).status,200);assert.equal(r.current().user_metadata.capry_avatar_path,null);assert.equal(r.current().user_metadata.capry_nick,'Isaac');assert.deepEqual(r.calls.find(x=>x.type==='remove').paths,[old]);
});
test('el endpoint rechaza otro origen, nick inválido, SVG y cuerpos excesivos',async()=>{
 const r=setup();const foreign=new Request(r.request(),{headers:{origin:'https://evil.test',host:'capry.test'}});assert.equal((await r.POST(foreign)).status,403);
 assert.equal((await r.POST(r.request('a'))).status,422);
 assert.equal((await r.POST(r.request('Isaac',new File(['<svg/>'],'x.svg',{type:'image/svg+xml'})))).status,400);
 assert.equal((await r.POST(r.request('Isaac',new File([new Uint8Array(700000)],'large.jpg',{type:'image/jpeg'})))).status,413);
 assert.equal(r.calls.some(x=>x.type==='update'),false);
});
