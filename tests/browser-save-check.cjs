// Run: NODE_PATH=<bundled node_modules> node tests/browser-save-check.cjs
// Uses mocked Auth/Data API and placeholder art; no production data is written.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
let playwright;try{playwright=require('playwright');}catch{playwright=require(path.join(path.dirname(process.execPath),'../node_modules/playwright'));}const {chromium}=playwright;
const root=path.resolve(__dirname,'..'),rows=new Map(),errors=[];
const server=http.createServer((req,res)=>{const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname);const file=path.join(root,name==='/'?'index.html':name);if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}try{res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(fs.readFileSync(file));}catch{res.writeHead(404).end();}});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
 const desktop=await browser.newContext({viewport:{width:1440,height:1000}}),phone=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 async function page(context){const p=await context.newPage();p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/assets/**',r=>r.fulfill({status:200,contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==','base64')}));
  await p.route('https://*.supabase.co/**',async route=>{const req=route.request(),u=new URL(req.url()),b=req.postDataJSON(),token=req.headers().authorization?.slice(7);let status=200,data;
   if(u.pathname==='/auth/v1/token')data={access_token:b.email,refresh_token:'refresh',expires_in:3600,user:{id:b.email,email:b.email}};
   else if(u.pathname==='/auth/v1/logout')data={};
   else if(u.pathname==='/rest/v1/shanhai_saves')data=rows.has(token)?[rows.get(token)]:[];
   else if(u.pathname==='/rest/v1/rpc/shanhai_save_progress'){
    if((rows.get(token)?.revision||0)!==b.p_expected_revision){status=409;data={code:'40001'};}else{data={payload:b.p_payload,revision:b.p_expected_revision+1,updated_at:new Date().toISOString()};rows.set(token,data);data=[{revision:data.revision,updated_at:data.updated_at}];}
   }else data=[];
   await route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
  });await p.goto(url);return p;
 }
 const pc=await page(desktop),mobile=await page(phone);
 async function login(p,email){await p.locator('#save-menu').click();await p.locator('#save-email').fill(email);await p.locator('#save-password').fill('test-password');await p.locator('#save-login button.primary').click();await p.waitForFunction(()=>!document.getElementById('modal').open);}
 await login(mobile,'alice@example.test');await mobile.locator('#name').fill('手機學生');await mobile.locator('#start-form button').click();await mobile.locator('[data-character="soma"]').click();await mobile.locator('#depart').click();
 await mobile.evaluate(()=>{E.observe(state,'school');E.solveNpcRisk(state,'guard',D.people.guard.riskQuiz.answer);E.resolveRiskEvent(state,'quake',D.riskEvents.quake.steps[0].options.filter(o=>o.correct).map(o=>o.id));state.riskSelections.quake=['a'];state.inventory=[{id:'radio',quantity:1}];state.activeRiskEvent='quake';checkpoint();});
 await mobile.locator('#save-menu').click();await mobile.locator('#manual-save').click();await mobile.waitForFunction(()=>document.getElementById('sync-status').textContent.includes('雲端已儲存'));
 assert.equal(rows.size,1);const before=rows.get('alice@example.test');assert.equal(before.payload.state.riskEventProgress.quake,1);
 await login(pc,'alice@example.test');const restored=await pc.evaluate(()=>({state:JSON.parse(JSON.stringify(state)),screen,selected:document.querySelectorAll('.risk-choice[aria-pressed="true"]').length}));
 assert.equal(restored.state.name,'手機學生');assert.equal(restored.state.scene,'school');assert.equal(restored.state.riskEventProgress.quake,1);assert.equal(restored.selected,1);assert.deepEqual(restored.state.inventory,[{id:'radio',quantity:1}]);
 await pc.evaluate(()=>{state.energy=44;});await pc.locator('#save-menu').click();await pc.locator('#manual-save').click();await pc.waitForFunction(()=>document.getElementById('sync-status').textContent.includes('雲端已儲存'));
 await mobile.locator('#manual-save').click();await mobile.waitForFunction(()=>document.getElementById('sync-status').textContent.includes('另一台裝置'));assert.equal(rows.get('alice@example.test').payload.state.energy,44);
 await pc.locator('#logout-save').click();await pc.waitForFunction(()=>!document.getElementById('modal').open);assert.equal(await pc.evaluate(()=>state),null);await login(pc,'bob@example.test');assert.equal(await pc.evaluate(()=>state),null);assert.equal(rows.size,1);
 await mobile.locator('#close-modal').click();assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await mobile.reload();await mobile.locator('#save-menu').click();assert.equal(await mobile.locator('#manual-load').count(),1);await mobile.locator('#manual-load').click();await mobile.waitForFunction(()=>document.getElementById('sync-status').textContent.includes('已載入雲端'));assert.equal(await mobile.evaluate(()=>state.energy),44);
 assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,desktop:'1440x1000',phone:'390x844',checks:['同帳號跨裝置','事件第二階段與複選恢復','道具欄位','舊裝置衝突阻擋','換學生清空','重新整理後登入與讀檔','手機無水平溢出','無頁面例外'],productionWrites:0},null,2));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close());
