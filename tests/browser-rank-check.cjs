// Mocked leaderboard API and placeholder art; writes no production data.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
let playwright;try{playwright=require('playwright');}catch{playwright=require(path.join(path.dirname(process.execPath),'../node_modules/playwright'));}
const root=path.resolve(__dirname,'..'),errors=[],requests=[];
const server=http.createServer((req,res)=>{const p=path.join(root,new URL(req.url,'http://localhost').pathname==='/'?'index.html':decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(!p.startsWith(root+path.sep)){res.writeHead(403).end();return;}try{res.setHeader('Content-Type',p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':'text/html');res.end(fs.readFileSync(p));}catch{res.writeHead(404).end();}});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
 const browser=await playwright.chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'msedge'}),headless:true});
 try{for(const mobile of [false,true]){
  const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1440,height:1000},isMobile:mobile,hasTouch:mobile}),p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
  const row=(id,name,ms)=>({run_id:id,player_name:name,character_name:'澤見蒼真',ending_type:'good',clues_collected:3,clear_time_ms:ms,created_at:'2026-12-07T00:00:00Z'});
  const rows=[row('acc3-old-slow-123','同學',20000),row('acc3-old-fast-123','同學',10000),row('perfect-acc3-v46-new-123','同學',90000),row('perfect-acc3-legacy-123','另一位',12000)];
  await p.route('**/assets/**',r=>r.fulfill({status:200,contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==','base64')}));
  await p.route('https://*.supabase.co/**',async route=>{const req=route.request(),u=new URL(req.url());requests.push(u.pathname);let data=[];
   if(req.method()==='POST'){rows.push(req.postDataJSON());}else if(u.searchParams.has('run_id')){data=rows.filter(r=>r.run_id===u.searchParams.get('run_id').slice(3)).map(r=>({run_id:r.run_id}));}else{data=rows.filter(r=>r.ending_type===u.searchParams.get('ending_type')?.slice(3));}
   await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
  });
  await p.goto(url);assert.equal(await p.locator('#save-menu').count(),0);await p.locator('#rank').click();await p.waitForFunction(()=>document.querySelectorAll('.rank-card').length===2);
  const visible=mobile?p.locator('.rank-card:visible'):p.locator('.rank-desktop tbody tr:visible');assert.equal(await visible.count(),2);assert.match(await visible.first().innerText(),/嚴格完美結局/);assert.match(await visible.nth(1).innerText(),/舊版完美結局/);
  assert.equal(await p.locator('.perfect-rules').count(),0);assert.doesNotMatch(await p.locator('#modal-body').innerText(),/首次答對|零失敗|至少75|嚴格挑戰條件|必須同時完成/);
  await p.locator('#close-modal').click();await p.locator('#name').fill('新旅人');await p.locator('#start-form button').click();await p.locator('[data-character="soma"]').click();await p.locator('#depart').click();
  await p.evaluate(()=>{
   state=E.create('新旅人','soma',performance.now());state.runId='browser-strict-123';
   for(const id of Object.keys(D.people))E.recordWitness(state,id);
   for(const scene of ['school','mountain','sea']){E.enter(state,scene);E.observe(state,scene);E.deduce(state,scene,D.mysteries[scene].answer,D.mysteries[scene].support);}
   for(const scene of ['school','mountain','sea']){E.enter(state,scene);const q=E.discover(state,'test',()=>0);E.chooseRisk(state,q.id,true);E.resolveRiskEvent(state,q.id,D.riskEvents[q.id].answer);}
   state.energy=75;E.rescue(state);finish('good');
  });assert.equal(await p.evaluate(()=>state.ending),'perfect');assert.equal(await p.locator('#perfect-achievement-banner').isVisible(),true);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await ctx.close();
 }assert.deepEqual(errors,[]);assert.ok(!requests.some(p=>p.startsWith('/auth/')||p.includes('shanhai_saves')));console.log(JSON.stringify({passed:true,viewports:['1440x1000','390x844'],checks:['同暱稱只顯示最佳一筆','新舊完美徽章','不顯示隱藏結局條件','最終結局重算與畫面','無登入同步請求','無水平溢出或頁面例外'],productionWrites:0},null,2));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close());
