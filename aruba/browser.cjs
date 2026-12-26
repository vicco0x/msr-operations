const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
 const base='http://127.0.0.1:19845/applicazione';
 const p=await browser.newPage();
 p.setDefaultTimeout(4000);
 const req=p.request;
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 const get=path=>req.get(base+path,{maxRedirects:0});
 const event='/operations/event/rec00000000000002';
 assert.equal((await get(event)).status(),401);
 const login=await get('/auth/login?next='+event);
 const url=new URL(login.headers().location);
 assert.equal(url.searchParams.get('redirect_uri'),'https://example.invalid/applicazione/auth/callback');
 assert.equal(url.searchParams.get('code_challenge_method'),'S256');
 assert.equal((await get('/auth/callback?state=bad&code=bad')).headers().location,'/applicazione/auth/failed');
 assert.match(await (await get('/auth/failed')).text(),/Riprova/);
 assert.match(await (await get('/auth/inactive')).text(),/Cambia account/);
 const hook=await req.post(base+'/hooks/invita',{headers:{'X-Hook-Secret':'x'.repeat(32)},data:{recordId:'rec00000000000001'}});
 assert.equal((await hook.json()).status,'disabled');
 const begin=await get('/auth/login?next='+event);
 const params=new URL(begin.headers().location).searchParams;
 const callback=await get('/auth/callback?state='+params.get('state')+'&code='+params.get('nonce'));
 assert.equal(callback.headers().location,'/applicazione'+event);
 for(const width of [375,1366]){
    await p.setViewportSize({width,height:850});
    await p.goto(base+'/operations');
    await p.getByText('Capodanno Torino').click();
    await p.getByText('Riepilogo').waitFor();
    assert.equal(await p.locator('test').count(),0);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    console.log(width,'OK');
 }
 await p.setViewportSize({width:320,height:800});
 await p.evaluate(()=>document.documentElement.style.fontSize='200%');
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 const offlineJS=await browser.newContext({javaScriptEnabled:false,storageState:await p.context().storageState()});
 const q=await offlineJS.newPage();
 await q.goto(base+'/operations');
 await q.getByText('Capodanno Torino').click();
 assert.equal(await q.locator('[data-active]').innerText(),'Confermato');
 assert.match(await q.locator('#orari').innerText(),/31\/12\/2026/);
 assert.equal(await q.locator('test').count(),0);
 await offlineJS.close();
 assert.deepEqual(errors,[]);
 assert.equal((await get('/operations/event/rec00000000000003')).status(),404);
 assert.equal((await get(event+'/file/att00000000000001')).status(),404);
 await p.getByText('Esci').click();
 await p.getByText('Accedi con Microsoft').waitFor();
 assert.equal((await get(event)).status(),401);
 console.log('Anonymous, login redirect, invalid callback, disabled hook, project permissions, logout OK');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
