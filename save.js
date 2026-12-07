(function(g){
'use strict';
const D=typeof module!=='undefined'?require('./data.js'):g.GameData;
const E=typeof module!=='undefined'?require('./engine.js'):g.GameEngine;
const VERSION=1,MAX_BYTES=131072;
const copy=x=>JSON.parse(JSON.stringify(x));
function validate(p){
 if(!p||p.version!==VERSION||!p.state)throw Error('存檔版本不相容');
 const s=p.state;
 if(!D.characters.some(c=>c.id===s.character)||!Object.hasOwn(D.scenes,s.scene)||typeof s.name!=='string'||s.name.length>12||typeof s.runId!=='string'||s.runId.length>120)throw Error('角色或場景資料錯誤');
 for(const k of ['energy','elapsedMs','speedRemaining','lightRemaining'])if(!Number.isFinite(s[k])||s[k]<0)throw Error('存檔數值錯誤');
 if(s.energy>100||s.elapsedMs>31536000000||s.speedRemaining>20000||s.lightRemaining>25000)throw Error('存檔數值超出範圍');
 for(const k of ['clues','notes','met','skillScenes','observed','npcQuizSolved','riskEventCleared','inventory','levelRecords'])if(!Array.isArray(s[k])||s[k].length>1000)throw Error('存檔清單錯誤');
 for(const k of ['attempts','npcQuizAttempts','riskEventProgress','riskEventFailures','riskSelections'])if(!s[k]||typeof s[k]!=='object'||Array.isArray(s[k]))throw Error('存檔紀錄錯誤');
 const allowed={clues:Object.keys(D.mysteries),observed:Object.keys(D.mysteries),met:Object.keys(D.people),npcQuizSolved:Object.keys(D.people),skillScenes:Object.keys(D.scenes),riskEventCleared:Object.keys(D.riskEvents)};
 for(const [key,ids] of Object.entries(allowed))if(s[key].some(id=>!ids.includes(id)))throw Error('存檔含未知關卡');
 if(s.notes.some(x=>typeof x!=='string'))throw Error('筆記格式錯誤');
 for(const k of ['attempts','npcQuizAttempts','riskEventFailures'])for(const n of Object.values(s[k]))if(!Number.isSafeInteger(n)||n<0)throw Error('答題次數錯誤');
 for(const [id,n] of Object.entries(s.riskEventProgress))if(!D.riskEvents[id]||!Number.isInteger(n)||n<0||n>D.riskEvents[id].steps.length)throw Error('事件階段錯誤');
 for(const [id,choices] of Object.entries(s.riskSelections)){
  const step=D.riskEvents[id]?.steps[s.riskEventProgress[id]||0];
  if(!Array.isArray(choices)||choices.length>5||new Set(choices).size!==choices.length||choices.some(key=>!step?.options.some(o=>o.id===key)))throw Error('事件選項錯誤');
 }
 if(s.inventory.some(item=>!item||typeof item.id!=='string'||item.name!==undefined&&typeof item.name!=='string'||!Number.isSafeInteger(item.quantity)||item.quantity<1))throw Error('物品資料錯誤');
 if(s.levelRecords.some(r=>!r||typeof r.id!=='string'||!['solved','survived'].includes(r.status)))throw Error('關卡紀錄錯誤');
 if(s.activeRiskEvent!==null&&!Object.hasOwn(D.riskEvents,s.activeRiskEvent))throw Error('事件識別錯誤');
 if(s.ending!==null&&!Object.hasOwn(D.endings,s.ending)||s.pendingEnding!==null&&!Object.hasOwn(D.endings,s.pendingEnding))throw Error('結局資料錯誤');
 if(!p.position||!Number.isFinite(p.position.x)||!Number.isFinite(p.position.y)||!E.canStand(s.scene,p.position.x,p.position.y))throw Error('位置資料錯誤');
 if(!Array.isArray(p.history)||p.history.length>50)throw Error('結局紀錄錯誤');
 if(p.history.some(r=>!r||typeof r.runId!=='string'||!Object.hasOwn(D.endings,r.ending)||!Number.isFinite(r.elapsedMs)||r.elapsedMs<0))throw Error('結局紀錄內容錯誤');
 if(new TextEncoder().encode(JSON.stringify(p)).length>MAX_BYTES)throw Error('存檔超過容量限制');
 return p;
}
function snapshot(state,position,now,history=[]){
 const s=copy(state);
 s.elapsedMs=s.ending?s.elapsedMs:Math.max(0,now-state.startedAt);
 s.speedRemaining=Math.max(0,(s.speedUntil||0)-now);s.lightRemaining=Math.max(0,(s.lightUntil||0)-now);
 delete s.startedAt;delete s.speedUntil;delete s.lightUntil;delete s.saving;
 // 送榜暫存不屬於遊戲進度，載入後可依相同 runId 安全重送。
 delete s.scoreRecord;
 const records=copy(history);
 if(s.ending&&!records.some(r=>r.runId===s.runId))records.push({runId:s.runId,ending:s.ending,elapsedMs:s.elapsedMs,character:s.character,clues:s.clues.length,at:new Date().toISOString()});
 return validate({version:VERSION,state:s,position:copy(position),history:records.slice(-50),savedAt:new Date().toISOString()});
}
function restore(payload,now){
 const p=copy(validate(payload)),s=p.state;
 s.startedAt=now-s.elapsedMs;s.speedUntil=now+s.speedRemaining;s.lightUntil=now+s.lightRemaining;
 delete s.speedRemaining;delete s.lightRemaining;s.saving=false;
 return {state:s,position:p.position,history:p.history};
}
class Cloud {
 constructor(config,{fetcher=g.fetch?.bind(g),storage=g.sessionStorage}={}){this.config=config;this.fetcher=fetcher;this.storage=storage;this.session=null;this.revision=null;this.busy=false;this.blocked=false;}
 get key(){return 'shanhai-auth-'+new URL(this.config.supabaseUrl).hostname;}
 remember(){try{if(this.session)this.storage.setItem(this.key,JSON.stringify(this.session));else this.storage.removeItem(this.key);}catch{}}
 async request(path,{method='GET',body,token}={}){
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),12000);
  try{const r=await this.fetcher(this.config.supabaseUrl+path,{method,headers:{apikey:this.config.supabaseKey,...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:controller.signal});
   const value=await r.json().catch(()=>null);
   if(!r.ok){const err=Error(value?.code==='40001'?'另一台裝置已有新進度，請先讀取雲端，再繼續冒險。':r.status===401?'登入已過期，請重新登入。':r.status===403?'此帳號沒有存檔權限，請確認資料庫設定。':r.status===404?'雲端存檔尚未啟用，請教師先執行 SQL 更新。':value?.msg||value?.message||'雲端服務暫時無法使用');err.code=value?.code;err.status=r.status;throw err;}return value;
  }catch(e){if(e.name==='AbortError')throw Error('雲端連線逾時，請稍後重試');throw e;}finally{clearTimeout(timeout);}
 }
 async authenticate(email,password,signup=false){
  if(this.busy)throw Error('正在存讀中，請稍候');
  const r=await this.request(signup?'/auth/v1/signup':'/auth/v1/token?grant_type=password',{method:'POST',body:{email,password}});
  if(!r.access_token)return false;
  this.session={access_token:r.access_token,refresh_token:r.refresh_token,expires_at:Date.now()+r.expires_in*1000,user:r.user};this.revision=null;this.blocked=true;this.remember();return true;
 }
 async resume(){try{this.session=JSON.parse(this.storage.getItem(this.key)||'null');if(this.session){await this.token();this.blocked=true;}}catch{this.session=null;this.remember();}return this.session;}
 async token(){
  if(!this.session)throw Error('請先登入自己的存檔帳號');
  if(this.session.expires_at<Date.now()+60000){
   const r=await this.request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:this.session.refresh_token}});
   if(r.user.id!==this.session.user.id)throw Error('帳號不一致，請重新登入');
   this.session={access_token:r.access_token,refresh_token:r.refresh_token,expires_at:Date.now()+r.expires_in*1000,user:r.user};this.remember();
  }return this.session.access_token;
 }
 async load(){
  if(this.busy)throw Error('正在存讀中，請稍候');this.busy=true;this.blocked=true;
  try{const token=await this.token();const rows=await this.request('/rest/v1/shanhai_saves?select=payload,revision,updated_at&user_id=eq.'+encodeURIComponent(this.session.user.id),{token});
   if(!Array.isArray(rows)||rows.length>1)throw Error('雲端存檔回應錯誤');
   const row=rows[0];if(row)validate(row.payload);
   this.revision=row?.revision||0;this.blocked=false;return row||null;
  }finally{this.busy=false;}
 }
 async save(payload){
  validate(payload);if(this.busy)throw Error('正在存讀中，請稍候');
  if(this.blocked||this.revision===null)throw Error('請先讀取雲端，確認最新進度後才能存檔');this.busy=true;
  try{const token=await this.token();const rows=await this.request('/rest/v1/rpc/shanhai_save_progress',{method:'POST',token,body:{p_payload:payload,p_expected_revision:this.revision}});
   if(!Array.isArray(rows)||!Number.isSafeInteger(rows[0]?.revision))throw Error('雲端存檔回應錯誤，請重新讀取確認');
   this.revision=rows[0].revision;return rows[0];
  }catch(e){this.blocked=true;throw e;}finally{this.busy=false;}
 }
 async logout(){if(this.busy)throw Error('正在存讀中，請稍候');const token=this.session?.access_token;this.session=null;this.revision=null;this.blocked=true;this.remember();if(token)try{await this.request('/auth/v1/logout?scope=local',{method:'POST',token});}catch{}}
}
const api={VERSION,MAX_BYTES,validate,snapshot,restore,Cloud};if(typeof module!=='undefined')module.exports=api;else g.GameSave=api;
})(typeof window!=='undefined'?window:globalThis);
