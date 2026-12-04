/* Browser regression: npm's Playwright package must be available; uses installed Chrome. */
const {chromium}=require('playwright'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),path=require('node:path'),fs=require('node:fs');
const root=path.join(__dirname,'..'),port=4187,base='http://127.0.0.1:'+port;
const fixture=(id,ms,name='測試旅人',type='good')=>({run_id:id,player_name:name,character_name:'澤見蒼真',ending_type:type,clear_time_ms:ms,clues_collected:type==='good'?3:1,created_at:'2026-12-04T00:00:00.000Z'});
(async()=>{const server=spawn(process.execPath,['server.cjs'],{cwd:root,env:{...process.env,PORT:String(port)},stdio:'pipe'});let browser;const passed=[],errors=[];try{
await new Promise((resolve,reject)=>{server.stdout.once('data',resolve);server.once('error',reject);server.once('exit',code=>reject(Error('server exit '+code)));});
browser=await chromium.launch({channel:'chrome',headless:true});const context=await browser.newContext({viewport:{width:1280,height:900}}),page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
let mode='ok',posted=[],cloudRows=[fixture('fixture-slow',20020),fixture('fixture-fast',10001,'<img src=x>')];
await context.route('https://*.supabase.co/rest/v1/**',async route=>{if(mode==='offline')return route.abort('failed');if(mode==='denied')return route.fulfill({status:403,contentType:'application/json',body:'{"code":"42501"}'});if(mode==='malformed')return route.fulfill({status:200,contentType:'application/json',body:'{"bad":true}'});if(mode==='slow')await new Promise(r=>setTimeout(r,250));const req=route.request(),url=new URL(req.url());if(req.method()==='POST'){const r=req.postDataJSON();posted.push(r);if(!cloudRows.some(x=>x.run_id===r.run_id))cloudRows.push(r);return route.fulfill({status:201,body:''});}const id=url.searchParams.get('run_id'),type=url.searchParams.get('ending_type');let rows=cloudRows;if(id)rows=rows.filter(r=>r.run_id===id.slice(3));if(type)rows=rows.filter(r=>r.ending_type===type.slice(3));return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(rows)});});
async function load(){await page.goto(base);await page.locator('#rank').waitFor();}
async function start(){await page.locator('#name').fill('瀏覽器驗證');await page.locator('#start-form button').click();await page.locator('[data-character="soma"]').click();await page.locator('#depart').click();}
async function object(id){await page.evaluate(id=>interact(getEntities().find(e=>e.id===id)),id);}
async function choice(index=0){await page.locator('#choices button').nth(index).click();}
await load();await page.locator('#rank').click();await page.waitForFunction(()=>document.querySelectorAll('#rank-table tbody tr').length===2);assert.equal(await page.locator('#rank-table tbody tr').first().locator('td').nth(4).innerText(),'00:10.001');assert.equal(await page.locator('#rank-table img').count(),0);passed.push('初始化、桌面版正確度與線索優先欄位、共用榜毫秒同分排序與輸出跳脫');
await page.locator('#close-modal').click();await start();
await object('quake');
await page.getByRole('button',{name:/進入第一階段/}).click();
const quake=await page.evaluate(()=>GameData.riskEvents.quake);
for(const option of quake.steps[0].options.filter(x=>x.correct)){
 await page.locator('#choices .risk-choice').filter({hasText:option.text}).click();
}
assert.equal(await page.locator('#choices .risk-choice[aria-pressed="true"]').count(),3);
await page.getByRole('button',{name:'提交這組安全條件'}).click();
assert.match(await page.locator('#dialogue').innerText(),/第一階段通過/);
await page.getByRole('button',{name:/前往第 2 階段/}).click();
for(const option of quake.steps[1].options.filter(x=>x.correct)){
 await page.locator('#choices .risk-choice').filter({hasText:option.text}).click();
}
await page.getByRole('button',{name:'提交這組安全條件'}).click();
assert.match(await page.locator('#dialogue').innerText(),/安全脫離/);
assert.equal(await page.evaluate(()=>state.riskEventCleared.includes('quake')),true);
await page.getByRole('button',{name:/平安離開現場/}).click();
passed.push('地震雙階段複選事件需選齊條件、判斷後平安脫離');
for(const [scene,clue,exit,witness]of [['school','board','gate','guard'],['mountain','marker','trail','guide'],['sea','bag','radio','captain']]){await object(clue);assert.equal(await page.locator('#choices button').first().isDisabled(),true);await choice(1);await object(witness);await choice();const npcQuiz=await page.evaluate(id=>GameData.people[id].riskQuiz,witness);await page.getByRole('button',{name:npcQuiz.options.find(x=>x.id===npcQuiz.answer).text,exact:true}).click();assert.match(await page.locator('#dialogue').innerText(),/NPC 補充的關鍵提示/);await choice();await object(clue);await choice();const q=await page.evaluate(scene=>GameData.mysteries[scene],scene);await page.getByRole('button',{name:q.hypotheses.find(x=>x.id===q.answer).text,exact:true}).click();await page.getByRole('button',{name:q.supports.find(x=>x.id===q.support).text,exact:true}).click();await choice();await object(exit);await choice();}await object('commander');await choice(2);await page.waitForFunction(()=>document.querySelector('#save-status').textContent.includes('已進入共用'));assert.equal(posted.length,1);const saved=posted[0];assert.equal(saved.clues_collected,3);assert.equal(saved.ending_type,'good');assert.ok(saved.clear_time_ms>0);await page.locator('#rank').click();await page.waitForFunction(()=>document.querySelector('#rank-table').textContent.includes('瀏覽器驗證'));await page.locator('#close-modal').click();passed.push('NPC風險推理答對解鎖證詞 → 三線索主線完成 → 成績進入共用榜');
await page.locator('#again').click();await start();await page.evaluate(()=>{E.rescue(state);enterScene('station');});await object('commander');mode='denied';await choice(2);await page.waitForFunction(()=>document.querySelector('#save-status').textContent.includes('HTTP 403'));assert.equal(await page.locator('#submit-score').isEnabled(),true);const pendingBefore=await page.evaluate(()=>board.pending()[0]);await page.reload();mode='offline';await page.locator('#rank').click();await page.waitForFunction(()=>document.querySelector('#rank-status').textContent.includes('本機備援'));await page.locator('#type-tab').click();await page.waitForFunction(()=>document.querySelectorAll('#rank-table tbody tr').length===1);assert.match(await page.locator('#rank-status').innerText(),/並非共用排名/);mode='ok';await page.locator('#retry-pending').click();await page.waitForFunction(()=>document.querySelector('#rank-status').textContent.includes('待傳 0'));assert.equal(posted.filter(r=>r.run_id===pendingBefore.run_id).length,1);assert.equal(posted.find(r=>r.run_id===pendingBefore.run_id).created_at,pendingBefore.created_at);passed.push('普通結局、403與離線備援、重載後待傳重試、固定時間與去重');
mode='malformed';await page.locator('#refresh-ranks').click();await page.waitForFunction(()=>document.querySelector('#rank-status').textContent.includes('格式錯誤'));assert.equal(await page.locator('#rank-table tbody tr').count(),1);passed.push('錯誤 JSON 回應仍顯示本機備援');
mode='slow';await page.locator('#refresh-ranks').click();await page.locator('#close-modal').click();await page.locator('#help').click();await page.waitForTimeout(350);assert.equal(await page.locator('#modal-title').innerText(),'冒險操作手冊');await page.locator('#close-modal').click();passed.push('慢速讀榜完成後不覆蓋已關閉視窗或教學');
mode='ok';await page.locator('#rank').click();await page.waitForFunction(()=>document.querySelectorAll('#rank-table tbody tr').length>0);// 排行榜改為手機直式卡片；同時檢查完美結局徽章在兩種版型的可見性。
const special=fixture('perfect-test-visible-001',18000,'山海守望者');
await page.evaluate(row=>{rankType='good';document.querySelector('#rank-table').innerHTML=rankTable([row]);},special);
assert.equal(await page.locator('#rank-table .rank-desktop .perfect-rank-badge').count(),1);
assert.equal(await page.locator('#rank-table .rank-desktop th').nth(2).innerText(),'推理正確度');
assert.equal(await page.locator('#rank-table .rank-desktop th').nth(3).innerText(),'線索採集');
assert.equal(await page.locator('#rank-table .rank-mobile .perfect-rank-badge').count(),1);
for(const width of [1280,390,320]){
 await page.setViewportSize({width,height:844});
 const sizes=await page.evaluate(()=>({
  page:document.documentElement.scrollWidth,view:innerWidth,
  dialog:document.querySelector('#modal').getBoundingClientRect().width,
  wrap:document.querySelector('#rank-table').clientWidth,
  cards:document.querySelector('#rank-table .rank-mobile').getBoundingClientRect().width,
  badgeVisible:[...document.querySelectorAll('#rank-table .perfect-rank-badge')].filter(el=>el.getClientRects().length>0).length,
  mobileVisible:getComputedStyle(document.querySelector('#rank-table .rank-mobile')).display!=='none',
  tableVisible:getComputedStyle(document.querySelector('#rank-table .rank-desktop')).display!=='none',
  cardBorder:getComputedStyle(document.querySelector('#rank-table .rank-card.perfect-rank-row')).borderTopColor
 }));
 assert.ok(sizes.page<=width,JSON.stringify(sizes));
 assert.ok(sizes.dialog<=width,JSON.stringify(sizes));
 assert.equal(sizes.badgeVisible,1,JSON.stringify(sizes));
 assert.equal(sizes.mobileVisible,width<=650,JSON.stringify(sizes));
 assert.equal(sizes.tableVisible,width>650,JSON.stringify(sizes));
 if(width<=650)assert.ok(sizes.cards<=sizes.wrap,JSON.stringify(sizes));
}
await page.setViewportSize({width:390,height:844});
fs.mkdirSync(path.join(root,'verification'),{recursive:true});await page.screenshot({path:path.join(root,'verification/mobile-leaderboard.png')});
passed.push('1280/390/320px 排行榜可見、手機卡片無溢出、完美結局金色徽章');
await page.locator('#close-modal').click();await load();await start();const before=posted.length;
await page.evaluate(()=>finish('bad'));
await page.waitForFunction(()=>document.querySelector('#save-status').textContent.includes('登錄共用榜'));
assert.equal(await page.locator('#submit-score').isVisible(),true);
assert.equal(posted.length,before+1);assert.equal(posted.at(-1).ending_type,'failed');
assert.ok(posted.at(-1).run_id.startsWith('bad-'));
await page.locator('#again').click();await start();await page.evaluate(()=>finish('stop'));
await page.waitForFunction(()=>document.querySelector('#save-status').textContent.includes('登錄共用榜'));
assert.equal(posted.length,before+2);assert.equal(posted.at(-1).ending_type,'failed');
assert.ok(posted.at(-1).run_id.startsWith('stop-'));
await page.locator('#rank').click();await page.locator('#failed-tab').click();
await page.waitForFunction(()=>document.querySelector('#rank-table').textContent.includes('危險冒進')&&document.querySelector('#rank-table').textContent.includes('體力耗盡／中止'));
await page.locator('#close-modal').click();
passed.push('危險失敗／體力中止自動入第三榜、故事分類在手機與桌面可辨識');
const isolated=await browser.newContext();const p=await isolated.newPage();p.on('pageerror',e=>errors.push(e.message));await isolated.route('**/config.js*',r=>r.fulfill({status:200,contentType:'text/javascript',body:'/* configuration missing */'}));await p.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw Error('storage blocked');}}));await p.goto(base);await p.locator('#rank').click();await p.waitForFunction(()=>document.querySelector('#rank-status').textContent.includes('本機榜'));await p.locator('#close-modal').click();await p.evaluate(()=>{state=E.create('無儲存測試','soma',0);state.runId='browser-storage-test';state.clues=['school'];finish('normal');});await p.waitForFunction(()=>document.querySelector('#save-status').textContent.includes('僅暫存'));await p.locator('#rank').click();await p.waitForFunction(()=>document.querySelector('#rank-status').textContent.includes('本機榜'));await p.locator('#type-tab').click();await p.waitForFunction(()=>document.querySelector('#rank-table').textContent.includes('無儲存測試'));passed.push('缺少設定、localStorage 被封鎖仍能初始化、儲存與讀榜');
assert.deepEqual(errors,[]);console.log(JSON.stringify({passed,pageErrors:errors},null,2));fs.writeFileSync(path.join(root,'verification/browser-results.json'),JSON.stringify({passed,pageErrors:errors},null,2)+'\n');
}finally{if(browser)await browser.close();server.kill();}})().catch(e=>{console.error(e);process.exitCode=1;});
