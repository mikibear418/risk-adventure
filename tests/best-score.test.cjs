const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const D=require('../data.js'),E=require('../engine.js');
function board(fetch=async()=>({ok:true,json:async()=>[]})){
 const mem=new Map(),c={window:{},GameData:D,localStorage:{getItem:k=>mem.get(k)||null,setItem:(k,v)=>mem.set(k,v)},fetch,AbortController,setTimeout,clearTimeout};vm.createContext(c);vm.runInContext(fs.readFileSync(path.join(__dirname,'../leaderboard.js'),'utf8'),c);return {api:c.window.Leaderboard,mem};
}
const row=(id,changes={})=>({run_id:id,player_name:'同學',character_name:D.characters[0].name,ending_type:'good',clear_time_ms:20000,clues_collected:3,created_at:'2026-12-07T00:00:00Z',...changes});
test('同暱稱只保留最佳：先正確度，再線索、完美級別，最後時間',()=>{
 const {api}=board();const rows=[row('acc1-fastest-123',{clear_time_ms:1}),row('acc3-ordinary-fast',{clear_time_ms:100}),row('perfect-acc3-legacy-123',{clear_time_ms:200}),row('perfect-acc3-v46-new-123',{clear_time_ms:100000})];
 assert.equal(api.retain(rows).length,1);assert.equal(api.retain(rows)[0].run_id,'perfect-acc3-v46-new-123');assert.equal(api.accuracyPoints(rows[3]),3);
 const same=[row('acc3-slow-123',{clear_time_ms:300}),row('acc3-fast-123',{clear_time_ms:100})];assert.equal(api.retain(same)[0].run_id,'acc3-fast-123');
});
test('各分榜分開去重，忽略前後空白；不同大小寫仍為不同暱稱',()=>{
 const {api}=board(),rows=api.retain([row('acc3-one-123',{player_name:' 同學 '}),row('acc3-two-123'),row('acc1-normal-123',{ending_type:'normal',clues_collected:1}),row('stop-acc0-failed-123',{ending_type:'failed',clues_collected:0}),row('acc3-case-A123',{player_name:'A'}),row('acc3-case-a123',{player_name:'a'})]);
 assert.equal(rows.length,5);assert.equal(rows.filter(r=>r.ending_type==='good').length,3);
});
test('先去重再取15名，舊本機資料與待傳紀錄都只留每人最佳',async()=>{
 const {api,mem}=board();const duplicates=Array.from({length:30},(_,i)=>row('acc3-duplicate-'+i,{clear_time_ms:100+i}));
 const others=Array.from({length:20},(_,i)=>row('acc3-other-'+i,{player_name:'玩家'+i,clear_time_ms:1000+i}));
 mem.set('shanhai-v3-scores',JSON.stringify([...duplicates,...others]));mem.set('shanhai-v3-scores-pending',JSON.stringify(duplicates));
 const b=new api.Board();assert.equal((await b.list()).length,15);assert.equal(new Set((await b.list()).map(r=>r.player_name)).size,15);assert.equal(b.pending().length,1);
 assert.equal(await b.save(row('acc3-worse-123',{clear_time_ms:99999})),'local-best-kept');
});
test('共用榜舊重複資料也不會重複顯示',async()=>{
 const {api}=board(async()=>({ok:true,json:async()=>[row('acc3-cloud-slow',{clear_time_ms:200}),row('acc3-cloud-fast',{clear_time_ms:100})]}));
 const b=new api.Board({supabaseUrl:'https://demo.supabase.co',supabaseKey:'test'});const rows=await b.list('cloud');assert.equal(rows.length,1);assert.equal(rows[0].run_id,'acc3-cloud-fast');
});
test('伺服器保留較佳同名成績時，較差回合不會無限重送',async()=>{
 const best=row('acc3-best-on-server',{clear_time_ms:1});const {api}=board(async url=>({ok:true,json:async()=>url.includes('ending_type=')?[best]:[]}));
 const b=new api.Board({supabaseUrl:'https://demo.supabase.co',supabaseKey:'test'});assert.equal(await b.save(row('acc3-worse-on-server')),'cloud-best-kept');assert.equal(b.pending().length,0);
});
function strict(){
 const s=E.create('旅人','soma',0);s.runId='strict-full-run-123';
 for(const id of Object.keys(D.people))E.solveNpcRisk(s,id,D.people[id].riskQuiz.answer);
 for(const scene of ['school','mountain','sea']){E.enter(s,scene);E.observe(s,scene);E.deduce(s,scene,D.mysteries[scene].answer,D.mysteries[scene].support);}
 for(const [id,ev] of Object.entries(D.riskEvents))for(const step of ev.steps)E.resolveRiskEvent(s,id,step.options.filter(o=>o.correct).map(o=>o.id));s.energy=75;return s;
}
test('嚴格完美條件每一項都必須成立，不能漏NPC或事件、補考或體力不足',()=>{
 assert.equal(E.canPerfect(strict()),true);
 for(const mutate of [s=>s.npcQuizSolved.pop(),s=>s.npcQuizAttempts.guard=2,s=>s.attempts.sea=2,s=>s.riskEventFailures.quake=1,s=>s.riskEventCleared.pop(),s=>s.riskEventProgress.quake=1,s=>s.energy=74.999,s=>s.observed.pop()]){const s=strict();mutate(s);assert.equal(E.canPerfect(s),false);}
});
test('抵達救援站後補齊NPC仍能升級，結局在最後回報時重算',()=>{
 const s=strict();s.met=s.met.filter(id=>!['commander','rescued'].includes(id));s.npcQuizSolved=s.npcQuizSolved.filter(id=>!['commander','rescued'].includes(id));delete s.npcQuizAttempts.commander;delete s.npcQuizAttempts.rescued;
 E.rescue(s);assert.equal(s.pendingEnding,'good');for(const id of ['commander','rescued'])E.solveNpcRisk(s,id,D.people[id].riskQuiz.answer);
 E.finish(s,s.pendingEnding,1000);assert.equal(s.ending,'perfect');assert.match(E.score(s).run_id,/^perfect-acc3-v46-/);
 const low=strict();E.rescue(low);low.energy=74;E.finish(low,'perfect',1000);assert.equal(low.ending,'good');
 const bypass=strict();E.finish(bypass,'perfect',1000);assert.equal(bypass.ending,'good');
});
test('網站不再載入登入、同步或進度存檔入口',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'),script=fs.readFileSync(path.join(__dirname,'../script.js'),'utf8');
 assert.ok(!html.includes('save-menu'));assert.ok(!html.includes('save.js?'));assert.ok(!script.includes('cloudSave'));assert.ok(!script.includes('/auth/v1/'));assert.ok(html.includes('leaderboard.js?v=4.6'));
});
