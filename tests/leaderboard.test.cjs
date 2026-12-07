const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),D=require('../data.js');
function setup(fetch=async()=>({ok:true,json:async()=>[]})){const mem=new Map();const c={window:{},GameData:D,localStorage:{getItem:k=>mem.get(k)||null,setItem:(k,v)=>mem.set(k,v)},fetch,AbortController,setTimeout,clearTimeout};vm.createContext(c);vm.runInContext(fs.readFileSync(require('path').join(__dirname,'../leaderboard.js'),'utf8'),c);return {...c,mem,api:c.window.Leaderboard};}
const r=(id='run-test-1234',ms=10000)=>({run_id:id,player_name:id.slice(-12),character_name:'澤見蒼真',ending_type:'good',clear_time_ms:ms,clues_collected:3,created_at:'2026-12-04T00:00:00.000Z'});
test('本機榜儲存、時間排序與同回合去重',async()=>{const c=setup(),b=new c.api.Board({});await b.save(r());await b.save(r());await b.save(r('run-test-5678',5000));const rows=await b.list();assert.equal(rows.length,2);assert.equal(rows[0].clear_time_ms,5000);});
test('錯誤或惡意本機資料不使排行榜崩潰',async()=>{const c=setup();c.mem.set('shanhai-v3-scores','not-json');const b=new c.api.Board({});assert.equal((await b.list()).length,0);c.mem.set('shanhai-v3-scores',JSON.stringify([r(),{player_name:'broken'},null]));assert.equal((await b.list()).length,1);});
test('共用榜失敗仍保存本機，重試不會重複',async()=>{let count=0;const c=setup(async()=>{count++;return {ok:false,status:403};}),b=new c.api.Board({supabaseUrl:'https://demo.supabase.co',supabaseKey:'public-key',table:'shanhai_scores'});await assert.rejects(b.save(r()),/已保存在本機/);await assert.rejects(b.save(r()),/HTTP 403/);assert.equal((await b.list()).length,1);assert.equal(count,2);});
test('publishable key 不當作 JWT；舊anon key使用 Bearer',async()=>{for(const key of ['sb_publishable_test','eyJ.anon.jwt']){let headers;const c=setup(async(u,o)=>{headers=o.headers;return {ok:true,json:async()=>[{run_id:'run-test-1234'}]};}),b=new c.api.Board({supabaseUrl:'https://demo.supabase.co',supabaseKey:key,table:'shanhai_scores'});assert.equal(await b.save(r()),'cloud');assert.equal(headers.apikey,key);assert.equal('Authorization' in headers,key.startsWith('eyJ'));}});
test('儲存空間禁用時明確使用記憶體備援',async()=>{const c=setup();c.localStorage.getItem=()=>{throw Error('disabled');};c.localStorage.setItem=()=>{throw Error('disabled');};const b=new c.api.Board({});assert.equal(await b.save(r()),'memory');assert.equal((await b.list()).length,1);});

test('每個分榜實際僅儲存最快15筆，超過的資料被移除',async()=>{const c=setup(),b=new c.api.Board({});for(let i=0;i<40;i++){await b.save(r('run-good-'+i,1000+i));await b.save({...r('run-normal-'+i,2000+i),ending_type:'normal',clues_collected:1});}const stored=JSON.parse(c.mem.get('shanhai-v3-scores'));assert.equal(stored.length,30);assert.equal((await b.list('local','good')).length,15);assert.equal((await b.list('local','normal')).length,15);assert.ok(!stored.some(x=>x.run_id==='run-good-39'));assert.ok(!stored.some(x=>x.run_id==='run-normal-39'));});
test('更快紀錄擠下第15名，較慢成績不儲存',async()=>{const c=setup(),b=new c.api.Board({});for(let i=0;i<15;i++)await b.save(r('run-original-'+i,1000+i));assert.equal(await b.save(r('run-too-slow',99999)),'local-outside');await b.save(r('run-new-fast',500));const rows=await b.list();assert.equal(rows.length,15);assert.equal(rows[0].run_id,'run-new-fast');assert.ok(!rows.some(x=>x.run_id==='run-original-14'));});
test('既有大量本機紀錄會遷移並實際縮減儲存內容',async()=>{const c=setup();c.mem.set('shanhai-v3-scores',JSON.stringify(Array.from({length:200},(_,i)=>r('run-legacy-'+i,1000+i))));const b=new c.api.Board({});assert.equal((await b.list()).length,15);assert.equal(JSON.parse(c.mem.get('shanhai-v3-scores')).length,15);});
test('共用榜查詢限制15；未入榜回傳明確結果',async()=>{const seen=[];const c=setup(async(u,o)=>{seen.push({u,o});return {ok:true,json:async()=>u.includes('ending_type=')?Array.from({length:15},(_,i)=>r('run-cloud-top-'+i,1000+i)):[]};}),b=new c.api.Board({supabaseUrl:'https://demo.supabase.co',supabaseKey:'public-key',table:'shanhai_scores'});assert.equal(await b.save(r()),'cloud-outside');await b.list('cloud','good');assert.ok(seen.at(-1).u.endsWith('&limit=1000'));assert.equal(seen.at(-1).o.method,'GET');});

test('同分按實際時間而非時區字串排序；非法時間不入榜',async()=>{const c=setup();const a={...r('run-offset-a'),created_at:'2026-12-04T08:00:00+08:00'},b={...r('run-offset-b'),created_at:'2026-12-04T01:00:00Z'};assert.equal(c.api.sort([b,a])[0].run_id,a.run_id);for(const ms of [0,-1,NaN,Infinity,'100',86400001])assert.equal(c.api.valid(r('run-invalid',ms)),false);assert.equal(c.api.sort(null).length,0);assert.equal(new c.api.Board().cloud,false);});
test('localStorage 可讀但不可寫時，後續讀取不會丟失記憶體成績',async()=>{const c=setup();c.localStorage.setItem=()=>{throw Error('quota');};const b=new c.api.Board({});assert.equal(await b.save(r()),'memory');assert.equal((await b.list()).length,1);});
test('離線待傳成績可在重新載入後重送，確認後清除且不重複',async()=>{let online=false,posts=0;const c=setup(async(u,o)=>{if(!online)throw Error('offline');if(o.method==='POST')posts++;return {ok:true,json:async()=>[{run_id:r().run_id}]};});const cfg={supabaseUrl:'https://demo.supabase.co',supabaseKey:'public-key'};const b=new c.api.Board(cfg);await assert.rejects(b.save(r()),/offline/);assert.equal(b.pending().length,1);const reloaded=new c.api.Board(cfg);online=true;const result=await reloaded.retryPending();assert.equal(result.uploaded,1);assert.equal(result.remaining,0);assert.equal(posts,1);assert.equal(new c.api.Board(cfg).pending().length,0);assert.equal((await reloaded.list()).length,1);});
test('同一回合並行點擊只發出一次 POST，保留固定紀錄時間',async()=>{let posts=0,resolve;const wait=new Promise(r=>resolve=r);const c=setup(async(u,o)=>{if(o.method==='POST'){posts++;await wait;}return {ok:true,json:async()=>[{run_id:r().run_id}]};});const b=new c.api.Board({supabaseUrl:'https://demo.supabase.co',supabaseKey:'public-key'});const first=b.save(r()),second=b.save(r());assert.equal(first,second);resolve();await first;assert.equal(posts,1);});
test('格式錯誤與 RLS/表格錯誤必須明確失敗，不能偽裝空榜',async()=>{for(const status of [401,403,404,500]){const c=setup(async()=>({ok:false,status})),b=new c.api.Board({supabaseUrl:'https://demo.supabase.co',supabaseKey:'public-key'});await assert.rejects(b.list('cloud'),new RegExp('HTTP '+status));}const c=setup(async()=>({ok:true,json:async()=>({error:'broken'})})),b=new c.api.Board({supabaseUrl:'https://demo.supabase.co',supabaseKey:'public-key'});await assert.rejects(b.list('cloud'),/格式錯誤/);});
test('逾時會中止且保留本機與待傳紀錄',async()=>{const c=setup((u,o)=>new Promise((_,reject)=>o.signal.addEventListener('abort',()=>reject({name:'AbortError'}))));c.setTimeout=fn=>setTimeout(fn,5);const b=new c.api.Board({supabaseUrl:'https://demo.supabase.co',supabaseKey:'public-key'});await assert.rejects(b.save(r()),/連線逾時/);assert.equal((await b.list()).length,1);assert.equal(b.pending().length,1);});

test('寫入成功但 RLS 隱藏成績時，不能誤稱未入前15名',async()=>{const c=setup(async()=>({ok:true,json:async()=>[]})),b=new c.api.Board({supabaseUrl:'https://demo.supabase.co',supabaseKey:'public-key'});await assert.rejects(b.save(r()),/資料表仍可能使用舊版/);assert.equal(b.pending().length,1);assert.equal((await b.list()).length,1);});

test('成功與普通結局皆先比正確度，再比線索，時間只用於同分',async()=>{
 const c=setup(),b=new c.api.Board({});
 const make=(id,clues,ms,type='normal')=>({...r(id,ms),ending_type:type,clues_collected:clues});
 await b.save(make('normal-1clue-fast',1,1000));
 await b.save(make('normal-2clue-slow',2,90000));
 await b.save(make('normal-2clue-fast',2,30000));
 const normal=await b.list('local','normal');
 assert.deepEqual(Array.from(normal,x=>x.run_id),['normal-2clue-fast','normal-2clue-slow','normal-1clue-fast']);
 await b.save(make('good-slower',3,90000,'good'));
 await b.save(make('good-faster',3,1000,'good'));
 const good=await b.list('local','good');
 assert.deepEqual(Array.from(good,x=>x.run_id),['good-faster','good-slower']);
});
test('普通榜只保存最高達成率的15筆，低達成率快時間不能擠掉高達成率',async()=>{
 const c=setup(),b=new c.api.Board({});
 for(let i=0;i<15;i++)await b.save({...r('normal-high-'+i,10000+i*1000),ending_type:'normal',clues_collected:2});
 await b.save({...r('normal-low-speedy',500),ending_type:'normal',clues_collected:1});
 const rows=await b.list('local','normal');
 assert.equal(rows.length,15);
 assert.ok(rows.every(x=>x.clues_collected===2));
});
test('共用榜抓取候選紀錄後由前端比對正確度與線索',async()=>{
 const urls=[];
 const c=setup(async(url)=>{urls.push(url);return {ok:true,json:async()=>[]}});
 const b=new c.api.Board({supabaseUrl:'https://demo.supabase.co',supabaseKey:'public-key'});
 await b.list('cloud','normal');
 assert.match(urls[0],/order=created_at.asc,run_id.asc&limit=1000/);
 await b.list('cloud','good');
 assert.match(urls[1],/order=created_at.asc,run_id.asc&limit=1000/);
});

test('正確度比完成率與速度優先，兩結局都適用；舊版未知不虛構100%',async()=>{
 const c=setup(),b=new c.api.Board({});
 const make=(id,clues,ms,type='normal')=>({...r(id,ms),ending_type:type,clues_collected:clues});
 await b.save(make('acc1-run-slow-correct',1,300000));
 await b.save(make('acc0-run-fast-moreclues',2,1000));
 await b.save(make('normal-old-unknown',2,500));
 const normal=await b.list('local','normal');
 assert.deepEqual(Array.from(normal,x=>x.run_id),['acc1-run-slow-correct','acc0-run-fast-moreclues','normal-old-unknown']);
 await b.save(make('acc3-run-good-slow',3,800000,'good'));
 await b.save(make('acc2-run-good-fast',3,800,'good'));
 const good=await b.list('local','good');
 assert.deepEqual(Array.from(good,x=>x.run_id),['acc3-run-good-slow','acc2-run-good-fast']);
 assert.equal(c.api.accuracyPoints(good[0]),3);
 assert.equal(c.api.accuracyPoints(normal[2]),-1);
});
test('同正確度時線索先於時間，同線索才依時間決定',async()=>{
 const c=setup(),b=new c.api.Board({});
 for(const row of [
 {...r('acc1-normal-moreclue-slow',99999),ending_type:'normal',clues_collected:2},
 {...r('acc1-normal-lessclue-fast',10),ending_type:'normal',clues_collected:1},
 {...r('acc1-normal-moreclue-fast',90000),ending_type:'normal',clues_collected:2}
 ])await b.save(row);
 assert.deepEqual(Array.from(await b.list('local','normal'),x=>x.run_id),
 ['acc1-normal-moreclue-fast','acc1-normal-moreclue-slow','acc1-normal-lessclue-fast']);
});

test('死亡風險／中止記錄分榜，與成功、普通分榜各自保留15名',async()=>{
 const c=setup(),b=new c.api.Board({});
 const failure=(type,id,ms)=>({...r(type+'-acc1-'+id,ms),ending_type:'failed',clues_collected:1});
 await b.save(failure('bad','danger-0001',18000));
 await b.save(failure('stop','energy-0002',5000));
 const failed=await b.list('local','failed');
 assert.equal(failed.length,2);
 assert.ok(failed.some(x=>x.run_id.startsWith('bad-')));
 assert.ok(failed.some(x=>x.run_id.startsWith('stop-')));
 assert.equal((await b.list('local','good')).length,0);
 assert.equal((await b.list('local','normal')).length,0);
});
test('第三榜仍是風險推理正確度和線索優先，不鼓勵以快速失敗衝排名',async()=>{
 const c=setup(),b=new c.api.Board({});
 for(const [id,accuracy,clues,ms] of [['bad-high',2,2,120000],['bad-low',0,3,1000],['stop-mid',1,2,3000]]){
  await b.save({...r((id.startsWith('bad')?'bad-':'stop-')+'acc'+accuracy+'-'+id,ms),ending_type:'failed',clues_collected:clues});
 }
 const rank=await b.list('local','failed');
 assert.deepEqual(Array.from(rank,x=>c.api.accuracyPoints(x)),[2,1,0]);
});
test('第三榜雲端查詢使用 failed 類型，不會修改原分榜',async()=>{
 const urls=[];
 const c=setup(async url=>{urls.push(url);return {ok:true,json:async()=>[]}});
 const b=new c.api.Board({supabaseUrl:'https://demo.supabase.co',supabaseKey:'test-key'});
 await b.list('cloud','failed');
 assert.ok(urls[0].includes('ending_type=eq.failed'));
});

test('12/4 前的歷史紀錄不再進榜、當天 00:00（台灣時間）仍保留',async()=>{
 const c=setup(),b=new c.api.Board({});
 const old={...r('acc2-legacy-dec3-123',10000),created_at:'2026-12-03T15:59:59.999Z'};
 const boundary={...r('acc2-dec4-boundary-123',12000),created_at:'2026-12-03T16:00:00.000Z'};
 const after={...r('acc2-dec4-later-123',15000),created_at:'2026-12-04T15:00:00.000Z'};
 c.mem.set('shanhai-v3-scores',JSON.stringify([old,boundary,after]));
 const ranked=await b.list('local','good');
 assert.equal(ranked.length,2);
 assert.ok(ranked.every(x=>x.run_id!==old.run_id));
 assert.ok(ranked.some(x=>x.run_id===boundary.run_id));
 assert.ok(ranked.some(x=>x.run_id===after.run_id));
 assert.equal(c.api.valid(old),false);
});
test('12/4 前的待傳舊成績不會重新寫入雲端',async()=>{
 const c=setup(),b=new c.api.Board({});
 c.mem.set('shanhai-v3-scores-pending',JSON.stringify([
  {...r('acc1-old-pending-123'),created_at:'2026-12-03T15:59:59Z'}
 ]));
 assert.equal(b.pending().length,0);
 assert.equal(JSON.parse(c.mem.get('shanhai-v3-scores-pending')).length,0);
});

