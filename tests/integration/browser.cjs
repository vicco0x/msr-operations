'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');
const base = (process.env.BASE_URL || 'http://127.0.0.1:19845/operations').replace(/\/$/, '');
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+\/operations$/);
const event = '/event/rec00000000000002';
const file = event + '/file/att00000000000001';
const short = '/e/' + 'a'.repeat(32);
const previews = process.env.PREVIEW_DIR;
const html = process.env.HTML_DIR;
const axe = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
if (previews) fs.mkdirSync(previews, { recursive: true });
if (html) fs.mkdirSync(path.join(html, 'operations'), { recursive: true });

function client(ctx) {
  const request = (route, scenario = 'guest', options = {}) => ctx.request.fetch(base + route, {
    maxRedirects: 0, timeout: 20000, ...options,
    headers: { 'X-Fixture-Case': scenario, ...options.headers }
  });
  async function login(scenario = 'guest', next = event, expected = '/operations' + event) {
    const begin = await request('/auth/login?next=' + encodeURIComponent(next));
    const url = new URL(begin.headers().location);
    assert.equal(url.origin, 'https://login.microsoftonline.com');
    const params = url.searchParams;
    assert.equal(params.get('redirect_uri'), 'https://example.invalid/operations/auth/callback');
    assert.equal(params.get('code_challenge_method'), 'S256');
    assert.equal(params.get('response_type'), 'code');
    for (const field of ['state', 'nonce', 'code_challenge']) assert(params.get(field).length >= 32);
    const cookie = (await ctx.cookies()).find(c => c.name === '__Secure-MSR');
    assert(cookie.secure && cookie.httpOnly && cookie.sameSite === 'Lax' && cookie.path === '/operations');
    const query = new URLSearchParams({
      state: scenario === 'bad_state' ? 'wrong' : params.get('state'),
      code: params.get('nonce') + '.' + params.get('code_challenge')
    });
    const callback = await request('/auth/callback?' + query, scenario);
    assert.equal(callback.headers().location, expected, 'callback ' + scenario);
  }
  return { request, login };
}

async function checkIdentity(ctx) {
  const { request, login } = client(ctx);
  assert.equal((await request('')).headers().location, '/operations/');
  assert.equal((await request('/operations/')).status(), 404);
  assert.equal((await request(short)).headers().location, '/operations' + event);
  assert.equal((await request(short, 'late')).status(), 404);
  assert.equal((await request(file)).status(), 401);
  assert.equal((await request(event)).status(), 401);
  assert.equal((await request('/auth/logout')).status(), 405);
  const codes = await request('/api/link-codes?count=2', 'guest', { method: 'POST' });
  assert.equal((await codes.json()).codes.length, 2);
  const hook = await request('/hooks/invita', 'guest', {
    method: 'POST', headers: { 'X-Hook-Secret': 'x'.repeat(32) }, data: { recordId: 'rec00000000000001' }
  });
  assert.equal((await hook.json()).status, 'disabled');
  for (const bad of ['bad_state','wrong_nonce','wrong_tenant','wrong_issuer','wrong_audience',
                     'no_oid','wrong_signature','old_token','microsoft']) {
    await login(bad, event, '/operations/auth/failed');
    assert.equal((await request(event)).status(), 401);
  }
  assert.match(await (await request('/auth/failed')).text(), /Riprova/);
  assert.match(await (await request('/auth/inactive')).text(), /Cambia account/);
  for (const blocked of ['unknown', 'duplicate', 'deactivated', 'removed']) {
    await login(blocked, event, '/operations/auth/inactive');
  }
  await login('internal', 'https://example.invalid/', '/operations/');
  assert.match(await (await request('/')).text(), /Capodanno Torino/);
  const manager = await (await request(event)).text();
  assert.match(manager, /Capodanno Torino/);
  assert.doesNotMatch(manager, /PRIVATE_|Montaggio e puntamento|Verifica cablaggi/);
  await login('empty');
  assert.match(await (await request('/')).text(), /Nessuna commessa assegnata/);
  assert.equal((await request(short)).headers().location, '/operations' + event);
  assert.equal((await request(event)).status(), 404);
  assert.equal((await request(file)).status(), 404);
  console.log('OK OIDC + PKCE, invalid tokens, internal manager, guest without assignments, disabled invitations');
}

async function checkSession(ctx) {
  const { request, login } = client(ctx);
  await login();
  assert.equal((await request('/auth/logout', 'guest', { method:'POST', headers:{Origin:'https://example.invalid.invalid'} })).status(),403);
  const attachment = await request(file);
  assert.equal(attachment.status(),200);
  assert.match(attachment.headers()['content-disposition'],/^attachment/);
  assert.equal(await attachment.text(),'MSR local attachment');
  assert.equal((await request(event+'/file/att00000000000002')).status(),404);
  assert.equal((await request('/event/rec00000000000011')).status(),404);
  assert.doesNotMatch(await (await request(event,'draft')).text(), /Montaggio e puntamento/);
  assert.equal((await request(event,'revoked')).status(),404);
  assert.equal((await request(file,'revoked')).status(),404);
  assert.doesNotMatch(await (await request('/','revoked')).text(), /Capodanno Torino/);
  const outage = await request(event,'outage');
  assert.equal(outage.status(),503);
  assert.doesNotMatch(await outage.text(), /Simulated outage|Capodanno Torino|PRIVATE_/);
  assert.equal((await request(event,'elapsed')).status(),401);
  for(const removed of ['deactivated','removed']) {
    await login();
    assert.equal((await request(event,removed)).headers().location,'/operations/auth/inactive');
    assert.equal((await request(event)).status(),401);
  }
  console.log('OK files, unpublished shifts, assignment revocation, session expiry, inactive identities, outage and CSRF');
}

async function checkWidths(page) {
  for (const width of [320,375,390,768,1024,1440]) {
    await page.setViewportSize({ width, height: 844 });
    for (const size of ['100%', '200%']) {
      await page.evaluate(value=>{document.documentElement.style.fontSize=value;}, size);
      const overflow = await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
      assert.equal(overflow,0,'Horizontal overflow at '+width+' and '+size);
    }
  }
  await page.evaluate(()=>document.documentElement.style.removeProperty('font-size'));
}

async function audit(page, name) {
  await checkWidths(page);
  await page.keyboard.press('Tab');
  assert(await page.evaluate(()=>document.activeElement.matches('a,button') &&
    getComputedStyle(document.activeElement).outlineStyle !== 'none'));
  await page.locator(':focus').blur();
  await page.evaluate(()=>scrollTo(0,0));
  if (html) fs.writeFileSync(path.join(html, name+'.html'),await page.content());
  await page.evaluate(axe);
  for (const [label, width, height] of [['mobile',390,844],['desktop',1440,900]]) {
    await page.setViewportSize({ width,height });
    if (previews) {
      const contentHeight = await page.evaluate(() => document.documentElement.scrollHeight);
      await page.setViewportSize({width, height:Math.max(height,contentHeight)});
      await page.screenshot({path:path.join(previews,'php-'+name+'-'+label+'.png')});
      await page.setViewportSize({width,height});
    }
    const result = await page.evaluate(async () => {
      const report = await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}});
      return { violations:report.violations.map(v=>v.id), manual:report.incomplete.map(v=>v.id) };
    });
    assert.deepEqual(result.violations,[]);
    const ratios = await page.evaluate(()=>{
      function luminance(color) {
        const [r,g,b] = color.match(/\d+/g).slice(0,3).map(n=>Number(n)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
        return .2126*r+.7152*g+.0722*b;
      }
      return [...document.querySelectorAll('h1,h2,.status,.auth-panel a,.auth-panel p,.nav-link,.logout-form button,dt,dd,.clock,.project-title,.action')].map(el=>{
        let bg=el;
        while(bg.parentElement && getComputedStyle(bg).backgroundColor==='rgba(0, 0, 0, 0)') bg=bg.parentElement;
        const a=luminance(getComputedStyle(el).color), b=luminance(getComputedStyle(bg).backgroundColor);
        return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
      });
    });
    assert(Math.min(...ratios)>=4.5,'Insufficient contrast of primary text');
    console.log(name, width, 'axe OK, manual:',result.manual.join(',')||'-','minimum primary contrast:',Math.min(...ratios).toFixed(2));
  }
}

async function checkAvailability(ctx) {
  const availability = (route, options = {}) => ctx.request.fetch(base + route, {
    maxRedirects:0, ...options,
    headers: {'X-Fixture-Case':'availability','X-Fixture-Sent':'1',...options.headers}
  });
  const hook = (data, sent = false) => availability('/hooks/invita',{
    method:'POST',data,headers:{'X-Hook-Secret':'x'.repeat(32), 'X-Fixture-Sent':sent?'1':''}
  });
  const before = await hook({recordId:'rec00000000000081'});
  assert.equal((await before.json()).status,'availability_pending');
  const prepared = await hook({availabilityRecordId:'rec00000000000082'});
  assert.equal(prepared.status(),200);
  const p = await prepared.json();
  assert.equal(p.status,'prepared');
  assert.equal(p.email,'availability@example.invalid');
  assert.match(p.message,/Capodanno Torino/);
  const route = new URL(p.url).pathname.replace('/operations','');
  assert.match(route,/^\/availability\/[0-9a-f]{64}$/);
  assert.equal((await hook({availabilityRecordId:'rec00000000000082'})).status(),409);
  const opened = await availability(route);
  assert.equal(opened.status(),200);
  assert.match(await opened.text(),/Sono disponibile/);
  assert.equal((await (await hook({recordId:'rec00000000000081'})).json()).status,'availability_pending');
  assert.equal((await availability(route,{method:'POST',form:{decision:'available'}})).status(),403);
  const confirmed=await availability(route,{method:'POST',headers:{Origin:new URL(base).origin},form:{decision:'available'}});
  assert.equal(confirmed.status(),303);
  assert.match(await (await availability(route)).text(),/Risposta già registrata/);
  assert.equal((await (await hook({recordId:'rec00000000000081'})).json()).status,'already_linked');
  console.log('Availability HTTP OK: prepare, GET has no effect, POST confirmation and invitation sync');
}

async function run() {
  const browser=await chromium.launch({channel:'chrome'});
  try {
    const ctx=await browser.newContext({hasTouch:true,viewport:{width:390,height:844}});
    ctx.setDefaultTimeout(20000);
    const errors=[];
    await ctx.route('**/*',route=>{
      if(route.request().url().startsWith(base+'/')) return route.continue();
      errors.push('Unexpected request outside fixture');
      return route.abort();
    });
    const page=await ctx.newPage();
    page.on('pageerror',err=>errors.push(err.message));
    const { request,login }=client(ctx);
    const assets=['style.css','ui.js','icon.svg','manifest.webmanifest'];
    for(const asset of assets) {
      const r=await request('/'+asset);
      assert.equal(r.status(),200,asset);
      if(html) fs.writeFileSync(path.join(html,'operations',asset),await r.body());
    }
    const load=async(route,name,status)=>{
      const start=Date.now();
      const response=await page.goto(base+route);
      console.log(name,'fixture ms',Date.now()-start);
      assert.equal(response.status(),status);
      assert.match(response.headers()['cache-control'],/no-store/);
      assert.match(response.headers()['content-security-policy'],/frame-ancestors 'none'/);
      assert.doesNotMatch(await page.content(), /PRIVATE_|airtableusercontent|untrusted.pdf|\/operations\/operations\//);
      await audit(page,name);
    };
    await load('/','accesso',401);
    await login();
    await load('/','elenco',200);
    await load(event,'commessa',200);
    assert.match(await page.locator('#turni').innerText(),/Bilico/);
    await load('/event/rec00000000000011','negata',404);
    await page.setExtraHTTPHeaders({'X-Fixture-Case':'long'});
    await page.goto(base+event);
    assert((await page.locator('h1').innerText()).length>150);
    assert.equal(await page.locator('test').count(),0);
    await checkWidths(page);
    await page.setExtraHTTPHeaders({});
    const noJS=await browser.newContext({javaScriptEnabled:false,storageState:await ctx.storageState()});
    const q=await noJS.newPage();
    await q.goto(base+'/');
    await q.getByText('Capodanno Torino').click();
    assert.equal(await q.locator('[data-active]').innerText(),'Confermato');
    assert.match(await q.locator('#orari').innerText(),/31\/12\/2026/);
    assert.match(await q.locator('#turni').innerText(),/Tecnico luci/);
    assert.match(await q.locator('#file').innerText(),/Planimetria palco/);
    await noJS.close();
    await page.setViewportSize({width:390,height:844});
    await page.goto(base+'/');
    await page.getByText('Capodanno Torino').tap();
    await page.locator('a[href="#turni"]').tap();
    await page.waitForURL(base+event+'#turni');
    await page.getByText('Esci').tap();
    await page.getByText('Accedi con Microsoft').waitFor();
    assert.equal((await request(event)).status(),401);
    await page.goBack();
    await page.getByText('Accedi con Microsoft').waitFor();
    assert.deepEqual(errors,[]);
    console.log('OK touch, logout and history, JS disabled, keyboard, 6 widths at 100/200%, long content');
    await checkAvailability(ctx);
    await checkIdentity(ctx);
    await checkSession(ctx);
  } finally { await browser.close(); }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
