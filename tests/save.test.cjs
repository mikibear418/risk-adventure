const test=require('node:test'),assert=require('node:assert/strict');
const E=require('../engine.js'),D=require('../data.js'),S=require('../save.js');
const config={supabaseUrl:'https://example.supabase.co',supabaseKey:'public-test-key'};
const storage=()=>{const m=new Map();return {getItem:k=>m.get(k)||null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};};
function payload(){const s=E.create('學生','soma',100);s.runId='run-test-123';return S.snapshot(s,{x:120,y:490,face:1},1000);}
test('完整狀態跨裝置往返，離線時間不耗體力與技能有效期',()=>{
 const s=E.create('手機玩家','mio',100);s.runId='device-run-123';s.inventory=[{id:'radio',quantity:1}];s.levelRecords=[{id:'mystery-school',status:'solved'}];
 E.observe(s,'school');E.solveNpcRisk(s,'guard',D.people.guard.riskQuiz.answer);s.activeRiskEvent='quake';
 E.resolveRiskEvent(s,'quake',D.riskEvents.quake.steps[0].options.filter(o=>o.correct).map(o=>o.id));s.riskSelections.quake=['a'];s.speedUntil=21000;
 const p=S.snapshot(s,{x:120,y:490,face:-1},1000);const r=S.restore(p,500000);
 assert.equal(r.state.startedAt,499100);assert.equal(r.state.energy,s.energy);assert.equal(r.state.speedUntil,520000);
 for(const k of ['inventory','levelRecords','riskEventProgress','riskSelections','npcQuizSolved','notes','observed'])assert.deepEqual(r.state[k],s[k]);
 assert.deepEqual(r.position,{x:120,y:490,face:-1});assert.equal(r.state.activeRiskEvent,'quake');
});
test('六事件均可從第二階段接續，錯誤次數為有效數值且保留',()=>{
 for(const [id,event] of Object.entries(D.riskEvents)){
  const p=payload(),s=S.restore(p,100).state;const correct=event.steps[0].options.filter(o=>o.correct).map(o=>o.id);
  E.resolveRiskEvent(s,id,[event.steps[0].options.find(o=>!o.correct).id]);assert.equal(s.riskEventFailures[id],1);
  E.resolveRiskEvent(s,id,correct);s.activeRiskEvent=id;
  const r=S.restore(S.snapshot(s,p.position,200),10000).state;assert.equal(E.riskEventStep(r,id).index,1);
  assert.equal(E.resolveRiskEvent(r,id,event.steps[1].options.filter(o=>o.correct).map(o=>o.id)).status,'survived');
 }
});
test('結局時間固定、回合識別與最近50次結局保留且不重複',()=>{
 const p=payload(),s=S.restore(p,1000).state;E.finish(s,'stop',4000);
 const first=S.snapshot(s,p.position,60000);const next=S.snapshot(s,p.position,90000,first.history);
 assert.equal(next.state.elapsedMs,3900);assert.equal(next.history.length,1);assert.equal(next.history[0].runId,s.runId);
 assert.equal(S.snapshot(s,p.position,90000,Array.from({length:50},(_,i)=>({runId:'old-'+i,ending:'stop',elapsedMs:100}))).history.length,50);
});
test('拒絕損壞、未知版本、不合法數值、位置與階段',()=>{
 for(const mutate of [p=>p.version=8,p=>p.state.character='unknown',p=>p.state.scene='unknown',p=>p.state.energy=-1,p=>p.state.riskEventProgress.quake=3,p=>p.state.npcQuizAttempts.guard=null,p=>p.position.x=-1,p=>p.state.notes=['x'.repeat(140000)]]){
  const p=payload();mutate(p);assert.throws(()=>S.restore(p,0));
 }
});
function service(){const rows=new Map();let offline=false;const calls=[];
 const fetcher=async(url,options)=>{
  if(offline)throw Error('offline');const u=new URL(url),body=options.body?JSON.parse(options.body):null,token=options.headers.Authorization?.slice(7);calls.push({url,options});
  const response=(status,data)=>({ok:status<400,status,json:async()=>data});
  if(u.pathname==='/auth/v1/token')return response(200,{access_token:body.email||'alice',refresh_token:'refresh',expires_in:3600,user:{id:body.email||'alice',email:body.email}});
  if(u.pathname==='/auth/v1/logout')return response(204,null);
  if(u.pathname==='/rest/v1/shanhai_saves')return response(200,rows.has(token)?[rows.get(token)]:[]);
  if(u.pathname==='/rest/v1/rpc/shanhai_save_progress'){
   if((rows.get(token)?.revision||0)!==body.p_expected_revision)return response(409,{code:'40001'});
   const row={payload:body.p_payload,revision:body.p_expected_revision+1,updated_at:new Date().toISOString()};rows.set(token,row);return response(200,[{revision:row.revision,updated_at:row.updated_at}]);
  }return response(404,{message:'not found'});
 };return {fetcher,rows,calls,setOffline:x=>offline=x};
}
test('手機存檔→電腦載入、不同學生隔離、舊裝置禁止覆寫',async()=>{
 const api=service(),phone=new S.Cloud(config,{fetcher:api.fetcher,storage:storage()}),desktop=new S.Cloud(config,{fetcher:api.fetcher,storage:storage()}),bob=new S.Cloud(config,{fetcher:api.fetcher,storage:storage()});
 await phone.authenticate('alice','password');await assert.rejects(phone.save(payload()),/先讀取/);assert.equal(await phone.load(),null);await phone.save(payload());
 await desktop.authenticate('alice','password');const row=await desktop.load();assert.equal(row.revision,1);assert.deepEqual(row.payload.state,payload().state);
 const p=payload();p.state.energy=42;await desktop.save(p);
 await assert.rejects(phone.save(payload()),/另一台裝置/);assert.equal(phone.blocked,true);assert.equal(api.rows.get('alice').payload.state.energy,42);
 await bob.authenticate('bob','password');assert.equal(await bob.load(),null);await bob.save(payload());assert.equal(api.rows.size,2);
 assert.equal((await phone.load()).payload.state.energy,42);assert.equal(phone.blocked,false);
 for(const c of api.calls.filter(c=>c.url.includes('/rest/')))assert.match(c.options.headers.Authorization,/^Bearer /);
});
test('網路失敗保留版本並停止上傳，讀取成功後才恢復',async()=>{
 const api=service(),c=new S.Cloud(config,{fetcher:api.fetcher,storage:storage()});await c.authenticate('alice','password');await c.load();api.setOffline(true);
 await assert.rejects(c.save(payload()),/offline/);assert.equal(c.revision,0);assert.equal(c.blocked,true);assert.equal(c.busy,false);
 api.setOffline(false);await c.load();await c.save(payload());assert.equal(c.revision,1);
});
test('重新載入恢復登入但不允許直接覆寫，登出移除登入憑證',async()=>{
 const api=service(),st=storage(),c=new S.Cloud(config,{fetcher:api.fetcher,storage:st});await c.authenticate('alice','password');await c.load();
 const next=new S.Cloud(config,{fetcher:api.fetcher,storage:st});await next.resume();assert.equal(next.session.user.id,'alice');assert.equal(next.blocked,true);assert.equal(next.revision,null);
 await next.logout();assert.equal(st.getItem(next.key),null);await assert.rejects(next.load(),/請先登入/);
});
test('進行中儲存禁止並行儲存或切換學生',async()=>{
 const api=service();let release;const c=new S.Cloud(config,{fetcher:async(u,o)=>{if(u.includes('/rpc/'))await new Promise(r=>release=r);return api.fetcher(u,o);},storage:storage()});
 await c.authenticate('alice','password');await c.load();const pending=c.save(payload());await new Promise(r=>setImmediate(r));
 await assert.rejects(c.logout(),/正在存讀/);await assert.rejects(c.save(payload()),/正在存讀/);release();await pending;
});
