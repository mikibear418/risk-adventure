(function(g){
'use strict';
const KEY='shanhai-v3-scores',PENDING_KEY=KEY+'-pending',LIMIT=15,CUTOFF_MS=Date.parse('2026-12-03T16:00:00Z'); // 台灣 2026/12/4 00:00
function valid(r){return !!(r&&typeof r.run_id==='string'&&r.run_id.length>=8&&r.run_id.length<=120&&typeof r.player_name==='string'&&r.player_name.trim().length>0&&r.player_name.length<=12&&typeof r.character_name==='string'&&GameData.characters.some(c=>c.name===r.character_name)&&['good','normal','failed'].includes(r.ending_type)&&Number.isInteger(r.clear_time_ms)&&r.clear_time_ms>0&&r.clear_time_ms<=86400000&&Number.isInteger(r.clues_collected)&&r.clues_collected>=0&&r.clues_collected<=3&&(r.ending_type!=='good'||r.clues_collected===3)&&typeof r.created_at==='string'&&Number.isFinite(Date.parse(r.created_at))&&Date.parse(r.created_at)>=CUTOFF_MS);}
function accuracyPoints(record){
 const match=String(record?.run_id||'').match(/^(?:perfect-(?:v46-)?|bad-|stop-)?acc([0-3])-/);
 return match?Number(match[1]):-1; // 舊版沒有存正確度，不推測為 100%
}
function compare(a,b){
 const accuracyDiff=accuracyPoints(b)-accuracyPoints(a);
 if(accuracyDiff)return accuracyDiff;
 return b.clues_collected-a.clues_collected
   ||perfectLevel(b)-perfectLevel(a)
   ||a.clear_time_ms-b.clear_time_ms
   ||Date.parse(a.created_at)-Date.parse(b.created_at)
   ||(a.run_id<b.run_id?-1:a.run_id>b.run_id?1:0);
}
function sort(rows){return (Array.isArray(rows)?rows:[]).filter(valid).sort((a,b)=>a.ending_type.localeCompare(b.ending_type)||compare(a,b));}
function perfectLevel(r){return r.ending_type==='good'?(/^perfect-(?:v46-|acc[0-3]-v46-)/.test(String(r.run_id))?2:String(r.run_id).startsWith('perfect-')?1:0):0;}
function nickname(r){return r.player_name.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g,'');}
function retain(rows){const runs=new Set(),names=new Set(),counts={good:0,normal:0,failed:0};return sort(rows).filter(r=>{const key=JSON.stringify([r.ending_type,nickname(r)]);if(runs.has(r.run_id)||names.has(key)||counts[r.ending_type]>=LIMIT)return false;runs.add(r.run_id);names.add(key);counts[r.ending_type]++;return true;});}
class Board {
constructor(config={}){this.config={table:'shanhai_scores',...config};this.cloud=!!(this.config.supabaseUrl&&this.config.supabaseKey);this.memory=[];this.pendingMemory=[];this.storageOK=true;this.inflight=new Map();}
read(key,fallback){try{const raw=localStorage.getItem(key),parsed=raw?JSON.parse(raw):[];this.storageOK=true;return retain([...(Array.isArray(parsed)?parsed:[]),...fallback]);}catch(e){this.storageOK=false;return retain(fallback);}}
write(key,rows){try{localStorage.setItem(key,JSON.stringify(rows));}catch(e){this.storageOK=false;}}
local(){this.memory=this.read(KEY,this.memory);this.write(KEY,this.memory);return this.memory.slice();}
pending(){this.pendingMemory=this.read(PENDING_KEY,this.pendingMemory);this.write(PENDING_KEY,this.pendingMemory);return this.pendingMemory.slice();}
queue(record){this.pendingMemory=retain([...this.pending(),record]);this.write(PENDING_KEY,this.pendingMemory);}
dequeue(id){this.pendingMemory=this.pending().filter(r=>r.run_id!==id);this.write(PENDING_KEY,this.pendingMemory);}
save(record){if(!valid(record))return Promise.reject(Error('成績資料不完整：時間須介於 1 毫秒與 24 小時內'));if(this.inflight.has(record.run_id))return this.inflight.get(record.run_id);const task=this.saveOnce({...record}).finally(()=>this.inflight.delete(record.run_id));this.inflight.set(record.run_id,task);return task;}
async saveOnce(record){this.memory=retain([...this.local(),record]);this.write(KEY,this.memory);
if(this.cloud){this.queue(record);try{await this.request('POST','?on_conflict=run_id',record);const found=await this.request('GET','?select=run_id&run_id=eq.'+encodeURIComponent(record.run_id)+'&limit=1');if(!Array.isArray(found))throw Error('共用榜回傳格式錯誤');const included=found.some(r=>r.run_id===record.run_id);if(!included){const leaders=await this.list('cloud',record.ending_type);const best=leaders.find(row=>nickname(row)===nickname(record));if(best&&compare(best,record)<=0){this.dequeue(record.run_id);return 'cloud-best-kept';}if((this.lastCloudRows?.length??leaders.length)<LIMIT||compare(record,this.lastCloudRows?.at(-1)||leaders.at(-1))<0)throw Error('雲端資料表仍可能使用舊版「時間優先」清理規則；請套用最新版排行榜 SQL 遷移。');}this.dequeue(record.run_id);return included?'cloud':'cloud-outside';}catch(e){const kept=this.memory.some(r=>r.run_id===record.run_id);const err=Error((kept?(this.storageOK?'成績已保存在本機。':'成績僅暫存此頁，關閉後可能遺失。'):'成績未進入本機前15名。')+'共用排行榜確認失敗：'+e.message+'；可稍後重新送出。');err.localSaved=kept;throw err;}}
if(!this.memory.some(r=>r.run_id===record.run_id))return this.memory.some(r=>r.ending_type===record.ending_type&&nickname(r)===nickname(record))?'local-best-kept':'local-outside';return this.storageOK?'local':'memory';}
async retryPending(){if(!this.cloud)throw Error('尚未設定 Supabase');let uploaded=0,failed=0;for(const r of this.pending()){try{await this.save(r);uploaded++;}catch(e){failed++;break;}}return {uploaded,failed,remaining:this.pending().length};}
async list(source='local',type='good'){if(!['good','normal','failed'].includes(type))throw Error('結局類型不正確');let rows;if(source==='cloud'){if(!this.cloud)throw Error('尚未設定 Supabase');rows=await this.request('GET','?select=run_id,player_name,character_name,ending_type,clear_time_ms,clues_collected,created_at&ending_type=eq.'+encodeURIComponent(type)+'&created_at=gte.2026-12-03T16%3A00%3A00Z&clear_time_ms=gte.1&clear_time_ms=lte.86400000&order=created_at.asc,run_id.asc&limit=1000');if(!Array.isArray(rows))throw Error('共用榜回傳格式錯誤');this.lastCloudRows=sort(rows).filter(r=>r.ending_type===type);}else rows=this.local();return retain(rows).filter(r=>r.ending_type===type).slice(0,LIMIT);}
async request(method,query='',body){const c=this.config,base=String(c.supabaseUrl||'').trim().replace(/\/$/,'');if(!/^https:\/\/[a-z0-9.-]+$/i.test(base))throw Error('Supabase URL 必須是 HTTPS 專案網域');if(!/^[a-z_][a-z0-9_]*$/.test(c.table))throw Error('資料表名稱不正確');const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),8000);try{const response=await fetch(base+'/rest/v1/'+c.table+query,{method,signal:controller.signal,headers:{apikey:c.supabaseKey,...(c.supabaseKey.startsWith('eyJ')?{Authorization:'Bearer '+c.supabaseKey}:{}),'Content-Type':'application/json',...(method==='POST'?{Prefer:'return=minimal,resolution=ignore-duplicates'}:{})},body:body?JSON.stringify(body):undefined});if(!response.ok){const hint=response.status===401||response.status===403?'請檢查公開金鑰、資料表授權與 RLS':response.status===404?'請檢查專案及資料表是否存在':'請檢查資料表結構或服務狀態';throw Error('HTTP '+response.status+'，'+hint);}return method==='GET'?await response.json():null;}catch(e){if(e.name==='AbortError')throw Error('連線逾時');if(e instanceof TypeError)throw Error('無法連線 Supabase，請檢查網路、專案網域與專案狀態');throw e;}finally{clearTimeout(timeout);}}
}
g.Leaderboard={Board,valid,sort,compare,accuracyPoints,perfectLevel,nickname,retain,LIMIT,CUTOFF_MS};
})(window);

