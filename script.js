/* 單一場景迴圈、可見人物sprites、唯一線索、鍵盤與觸控、原創WAV音樂及合成配音。 */
'use strict';
const D=GameData,E=GameEngine,$=id=>document.getElementById(id);
const sound=new Sound($('audio-status')),board=new Leaderboard.Board(window.SHANHAI_CONFIG);
const canvas=$('map'),ctx=canvas.getContext('2d'),keys=new Set();
let state=null,selected=null,screen='home',dialogueOpen=false,player={x:120,y:490,face:1},path=[],autoEntity=null,lastFrame=0,moving=false,lastNear='',rankToken=0;
const images={},assetErrors=[];for(const [key,src]of Object.entries({sprites:'assets/sprites.png',scenes:'assets/scene-atlas.png',walk:'assets/walk-sprites.png',props:'assets/props-v3.3.png'})){const im=new Image();im.onload=()=>{images[key]=im;};im.onerror=()=>{assetErrors.push(src);$('load-error').classList.remove('hidden');$('load-error').textContent='素材載入失敗：'+assetErrors.join('、')+'。請完整解壓 ZIP 後重新開啟。';};im.src=src;}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function spriteStyle(i){return 'background-position:'+(i%5)*25+'% '+Math.floor(i/5)*(100/3)+'%';}
function setSprite(el,i){el.style.cssText=spriteStyle(i);}
function show(id){screen=id;for(const el of document.querySelectorAll('.screen'))el.classList.toggle('hidden',el.id!==id);keys.clear();path=[];autoEntity=null;window.scrollTo(0,0);}
function choices(items){$('choices').replaceChildren();for(const item of items){const b=document.createElement('button');b.type='button';b.className='choice'+(item.danger?' danger':'');b.textContent=item.text;b.disabled=!!item.disabled;b.onclick=item.action;$('choices').append(b);}}
function say(title,text,voiceId=null,index=null){dialogueOpen=true;keys.clear();path=[];autoEntity=null;$('dialogue').innerHTML=(index===null?'':'<div class="sprite npc-face" style="'+spriteStyle(index)+'"></div>')+'<strong class="speaker">'+esc(title)+'</strong><p class="dialogue-text">'+esc(text)+'</p>';$('replay').classList.toggle('hidden',!voiceId);if(voiceId)sound.speak(voiceId);else sound.stopVoice();}
function closeTalk(){dialogueOpen=false;sound.stopVoice();sound.setTrack(state.scene);$('dialogue').innerHTML='<strong class="speaker">探索日誌</strong><p>'+esc(D.scenes[state.scene].intro)+'</p>';$('replay').classList.add('hidden');choices([]);$('world').focus({preventScroll:true});}
function hud(){if(!state)return;$('inventory').innerHTML=(state.inventory||[]).map(item=>'<li>'+esc(item.name||item.id)+' × '+esc(item.quantity||1)+'</li>').join('')||'<li>尚未取得證據物品</li>';$('level-records').innerHTML=(state.levelRecords||[]).map(r=>'<li>'+esc(r.id.startsWith('risk-')?D.riskEvents[r.id.slice(5)]?.title||r.id:D.mysteries[r.id.slice(8)]?.title||r.id)+'：'+esc(({passed:'已完成',failed:'已結束（判斷未達成）',skipped:'已封存',solved:'已通過'})[r.status]||'已記錄')+'</li>').join('')||'<li>尚無通關紀錄</li>';const c=D.characters.find(x=>x.id===state.character);$('weather').textContent=D.scenes[state.scene].weather;$('energy').textContent=state.energy.toFixed(1);$('energy-meter').value=state.energy;$('clues').textContent=state.clues.length+' / 3';$('timer').textContent=E.format(state.ending?state.elapsedMs:performance.now()-state.startedAt);$('skill').disabled=state.skillScenes.includes(state.scene)||!!state.ending||dialogueOpen;$('skill').textContent=state.skillScenes.includes(state.scene)?'✓ 本場景已使用技能':'空白鍵 · '+c.skill;$('notes').innerHTML=state.notes.length?state.notes.map(n=>'<li>'+esc(n)+'</li>').join(''):'<li>還沒有調查線索。</li>';}
function enterScene(id){E.enter(state,id);player={x:120,y:490,face:1};path=[];autoEntity=null;lastNear='';const s=D.scenes[id];$('chapter').textContent=s.chapter;$('scene-title').textContent=s.title;$('world-label').textContent=s.name;$('quest').textContent=s.objective;$('optional-hint').textContent=s.quest;$('optional-help').open=false;const c=D.characters.find(x=>x.id===state.character);$('companion-name').textContent=c.name;setSprite($('companion-sprite'),c.sprite);$('skill-hint').textContent=c.description;show('game');say(s.name,s.intro,'scene-'+id);dialogueOpen=false;choices([]);$('world').focus({preventScroll:true});sound.setTrack(id);hud();}
function finish(type){if(!E.finish(state,type,performance.now()))return;type=state.ending;sound.stopVoice();sound.setTrack(['good','perfect'].includes(type)?'good':'sad');const e=D.endings[type];$('ending-type').textContent=e.label;$('ending-title').textContent=e.title;$('ending-story').textContent=state.name+'，'+e.text;$('knowledge').textContent=e.knowledge;const c=D.characters.find(x=>x.id===state.character);setSprite($('ending-sprite'),c.sprite);$('ending-stats').innerHTML='<span>'+esc(c.name)+'</span><span>時間 '+E.format(state.elapsedMs)+'</span><span>線索 '+state.clues.length+'/3</span><span>體力 '+state.energy.toFixed(1)+'</span><span>支線完成 '+Object.values(state.sideQuests).filter(q=>q.status==='passed').length+'／3</span>'+(type==='perfect'?'<span class="perfect-achievement-stat">✦ 山海守望者 · 隱藏成就解鎖</span>':type==='bad'?'<span class="failed-ending-stat">⚠ 危險冒進 · 失敗紀錄</span>':type==='stop'?'<span class="failed-ending-stat">⚑ 體力耗盡／冒險中止</span>':'');$('submit-score').classList.toggle('hidden',!['perfect','good','normal','bad','stop'].includes(type));$('submit-score').disabled=false;$('save-status').textContent='';$('submit-score').textContent='儲存通關成績';$('ending').classList.toggle('perfect-ending',type==='perfect');let achievement=$('perfect-achievement-banner');if(!achievement){achievement=document.createElement('div');achievement.id='perfect-achievement-banner';achievement.className='perfect-achievement-banner';achievement.setAttribute('role','status');$('ending-type').insertAdjacentElement('afterend',achievement);}achievement.hidden=type!=='perfect';achievement.innerHTML=type==='perfect'?'<span class="perfect-achievement-emblem" aria-hidden="true">✦</span><span><strong>SECRET PERFECT ENDING</strong><small>山海守望者 · 隱藏完美結局達成</small></span>':'';show('ending');if(type!=='perfect')sound.speak('ending-'+type);if(['perfect','good','normal','bad','stop'].includes(type))persistScore(state);}
function getEntities(){const s=D.scenes[state.scene];return [...s.npcs.map(([id,x,y])=>({id,x,y,type:'npc',name:D.people[id].name,sprite:D.people[id].sprite})),...s.objects.map(([id,name,x,y,art])=>({id,name,x,y,art,type:'object'}))];}
function nearest(){return getEntities().map(e=>({...e,d:Math.hypot(player.x-e.x,player.y-e.y)})).filter(e=>e.d<85).sort((a,b)=>a.d-b.d)[0];}
function investigate(which){const q=D.mysteries[which];E.observe(state,which);hud();say(q.title,q.observation+(state.clues.includes(which)?'\n\n你已記錄這一段推論，可再核對一次。':E.canReason(state,which)?'\n\n觀察與目擊說法已在筆記裡。你準備怎麼解釋？':'\n\n這份物件記錄還缺少一個現場來源。先找能核對內容的人，再回來提出判斷。'));choices([{text:'整理假設與證據',disabled:!E.canReason(state,which)||state.clues.includes(which),action:()=>hypotheses(which)},{text:'收起觀察，繼續查證',action:closeTalk}]);}
function hypotheses(which){const q=D.mysteries[which];say(q.title,q.question);choices([...E.order(state,q.hypotheses,which+'hypothesis').map(o=>({text:o.text,action:()=>supporting(which,o.id)})),{text:'返回物件觀察',action:()=>investigate(which)}]);}
function supporting(which,hypothesis){const q=D.mysteries[which],chosen=q.hypotheses.find(o=>o.id===hypothesis);say('推論依據','你的假設：'+chosen.text+'\n\n哪一組已取得的證據能支持這項假設？');choices([...E.order(state,q.supports,which+'support').map(o=>({text:o.text,action:()=>resolveReasoning(which,hypothesis,o.id)})),{text:'重新選擇假設',action:()=>hypotheses(which)}]);}
function resolveReasoning(which,hypothesis,support){const q=D.mysteries[which],result=E.deduce(state,which,hypothesis,support);hud();if(state.energy<=0){finish('stop');return;}say(result==='solved'?'推論已記錄':'還有一處對不上',result==='solved'?q.reflection:q.retry);choices([{text:result==='solved'?'帶著推論繼續探索':'回看觀察與證詞',action:result==='solved'?closeTalk:()=>investigate(which)}]);}
// A side story interrupts a newly discovered clue, not an NPC's testimony.
function afterDiscovery(source,resume){
 const run=state,encounter=E.discover(run,source);
 if(!encounter){resume();return;}
 const ev=D.riskEvents[encounter.id],id=encounter.id;
 const next=()=>{if(state===run&&!run.ending){sound.setTrack(run.scene);resume();hud();}};
 sound.setTrack('danger');
 say('✦ 支線異聞｜'+ev.title,ev.intro+'\n\n你找到一段未完成的事件紀錄。是否進入情境推演，替當時的旅人作出一次決定？封存或接受後，本次冒險都不能重新選擇。');
 choices([{text:'接下支線 · 閱讀事件',action:()=>{
  if(state!==run||!E.chooseRisk(run,id,true))return;
  say('✦ '+ev.title,ev.detail+'\n\n現在，由你決定旅人下一步做什麼。選定行動即確認，不可重來。');
  choices(encounter.order.map(key=>{const opt=ev.options.find(o=>o.id===key);return {text:opt.text,action:()=>{
    if(state!==run)return;
    const result=E.resolveRiskEvent(run,id,key);
    if(!['passed','failed'].includes(result.status))return;
    hud();if(run.energy<=0){finish('stop');return;}
    say('事件紀錄已更新｜'+ev.title,result.outcome+(result.loss?'\n\n推演代價：體力 −10。':'')+'\n\n這段異聞已結束，原有線索仍可繼續調查。');
    choices([{text:'合上紀錄，繼續探索',action:next}]);
  }};}));
 }},{text:'封存紀錄 · 繼續原任務',action:()=>{
  if(state!==run||!E.chooseRisk(run,id,false))return;hud();next();
 }}]);
}
function npcTalk(id){
 const p=D.people[id];E.recordWitness(state,id);hud();
 const resume=()=>{say(p.name+' · '+p.role,p.text,p.voice,p.sprite);
  const actions=[{text:'記下證詞，繼續探索',action:closeTalk}];
  if(id==='commander')actions.unshift({text:'確認救援結果，完成回報',action:()=>finish(state.pendingEnding||'normal')});
  choices(actions);
 };
 afterDiscovery('npc-'+id,resume);
}
const objectObservations={
 quake:'值日記錄上的時間停在16:18，旁邊留了一小段沒有寫完的句子。',
 fire:'平面圖標了兩座樓梯，旁邊的手寫時間不一樣。',
 barrier:'鐵鍊和封條仍在原位。地圖上另有一個箭頭。',
 flood:'紀錄板上幾道水線的時間不同，山徑仍在溪岸外。',
 ridge:'岔路的指示牌在霧中只剩下一半輪廓。',
 cave:'洞口的水痕比白石上的舊痕更高，你仍在警戒線外。'
};
function inspectObject(n){afterDiscovery('object-'+n.id,()=>{
 say(n.name,objectObservations[n.id]);choices([{text:'收起觀察紀錄',action:closeTalk}]);
});}
function interact(entity){if(screen!=='game'||state.ending||dialogueOpen)return;const n=entity||nearest();if(!n)return;sound.stopVoice();if(n.type==='npc'){npcTalk(n.id);return;}
if(objectObservations[n.id]){inspectObject(n);return;}
switch(n.id){
case 'board':if(state.scene==='station'){say('結案紀錄','完整資訊讓救援更有效率。請向江岑隊長回報。');choices([{text:'回到救援站',action:closeTalk}]);}else afterDiscovery('object-board',()=>investigate('school'));break;
case 'marker':afterDiscovery('object-marker',()=>investigate('mountain'));break;case 'bag':afterDiscovery('object-bag',()=>investigate('sea'));break;
case 'gate':case 'trail':{const next=state.scene==='school'?'mountain':'sea';say(n.name,state.clues.includes(state.scene)?'資訊已確認，可以沿著開放步道前進。':'你的筆記裡還有未核對的說法。要先往前，還是回頭補上推論缺口？');choices([{text:'前往'+D.scenes[next].name,action:()=>enterScene(next)},{text:'留下來完成調查',action:closeTalk}]);break;}
case 'radio':say('救援無線電',D.people.volunteer.text,D.people.volunteer.voice,16);choices([{text:'以現有資料通報，區分已知與待確認，再撤至救援站',action:()=>{E.rescue(state);enterScene('station');}},{text:'回到安全步道整理資訊',action:closeTalk}]);break;
case 'aid':state.energy=Math.min(100,state.energy+20);say('急救箱','你在救援人員協助下休息並補充保暖物資，回復 20 體力。');choices([{text:'回到救援站',action:closeTalk}]);hud();break;
case 'report':say('結案紀錄','請向江岑隊長回報，確認所有人安全後完成冒險。');choices([{text:'回到探索',action:closeTalk}]);break;
}}
function skill(){if(!state||dialogueOpen||screen!=='game')return;const c=D.characters.find(x=>x.id===state.character);const result=E.useSkill(state,performance.now());if(!result)return;say(c.name+' · '+c.skill,result,'skill-'+c.id,c.sprite);choices([{text:'帶著提示繼續探索',action:closeTalk}]);hud();}
function drawSprite(index,x,y,size=108,face=1,bob=0){ctx.fillStyle='#051a2966';ctx.beginPath();ctx.ellipse(x,y+4,size*.24,7,0,0,Math.PI*2);ctx.fill();const im=images.sprites;if(!im)return;const sw=im.naturalWidth/5,sh=im.naturalHeight/4;ctx.save();ctx.translate(x,y+bob);ctx.scale(face,1);ctx.drawImage(im,index%5*sw,Math.floor(index/5)*sh,sw,sh,-size/2,-size+8,size,size);ctx.restore();}
// The walking sheet is unevenly spaced. Crop through the transparent gaps
// around each character and pose so mirroring never shows a neighboring sprite.
const walkColumns = [
  [31, 174], [215, 346], [373, 519], [556, 702], [717, 865],
  [900, 1038], [1058, 1213], [1253, 1390], [1401, 1560], [1584, 1760]
];
const walkRows = [[6, 228], [230, 447], [448, 667], [670, 885]];
function drawWalking(index, x, y, face, time) {
  const im = images.walk;
  if (!im) {
    drawSprite(index, x, y, 118, face);
    return;
  }

  const frame=Math.floor(time/130)%4;
  const [left, right] = walkColumns[index];
  const [top, bottom] = walkRows[frame];
  const sourceWidth = right - left;
  const sourceHeight = bottom - top;
  const scale = 118 / 222;
  const width = sourceWidth * scale;
  const height = sourceHeight * scale;

  ctx.fillStyle = '#051a2966';
  ctx.beginPath();
  ctx.ellipse(x, y + 4, 27, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(face, 1);
  ctx.drawImage(im, left, top, sourceWidth, sourceHeight, -width / 2, 8 - height, width, height);
  ctx.restore();
}
function label(text,x,y,active=false){ctx.font='600 13px "Microsoft JhengHei",sans-serif';const w=ctx.measureText(text).width+20;ctx.fillStyle=active?'#edcd91':'#092837dc';ctx.beginPath();ctx.roundRect(x-w/2,y-16,w,24,6);ctx.fill();ctx.fillStyle=active?'#18323c':'#fff0cf';ctx.textAlign='center';ctx.fillText(text,x,y+1);ctx.textAlign='left';}
const propSpecs={board:[0,146],sign:[1,132],bag:[2,94],radio:[3,100],cave:[4,178],aid:[5,108],rock:[6,144],barrier:[7,144],gate:[8,140]};
function object(n,time){const im=images.props,spec=propSpecs[n.art];if(!im||!spec)return;const [index,baseSize]=spec,size=n.size||baseSize,sw=im.naturalWidth/3,sh=im.naturalHeight/3;ctx.drawImage(im,index%3*sw,Math.floor(index/3)*sh,sw,sh,n.x-size/2,n.y-size+8,size,size);}
function draw(time){const s=D.scenes[state.scene],im=images.scenes;ctx.clearRect(0,0,960,540);if(im){const [sx,sy,sw,sh]=s.crop;ctx.drawImage(im,sx,sy,sw,sh,0,0,960,540);}else{ctx.fillStyle='#294f5a';ctx.fillRect(0,0,960,540);}
let overlay=ctx.createLinearGradient(0,140,0,380);overlay.addColorStop(0,'#092a3a00');overlay.addColorStop(1,s.floor[0]+'ee');ctx.fillStyle=overlay;ctx.fillRect(0,140,960,400);
let floor=ctx.createLinearGradient(0,300,0,540);floor.addColorStop(0,s.floor[0]+'be');floor.addColorStop(1,s.floor[1]);ctx.fillStyle=floor;ctx.beginPath();ctx.moveTo(0,290);ctx.lineTo(960,275);ctx.lineTo(960,540);ctx.lineTo(0,540);ctx.closePath();ctx.fill();
ctx.strokeStyle='#c7d5ba17';ctx.lineWidth=1;for(let y=300;y<540;y+=42){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(960,y-15);ctx.stroke();}for(let x=0;x<1000;x+=95){ctx.beginPath();ctx.moveTo(480+(x-480)*.7,280);ctx.lineTo(x,540);ctx.stroke();}
if(state.scene==='sea'){ctx.strokeStyle='#ead090';ctx.lineWidth=3;ctx.setLineDash([10,8]);ctx.beginPath();ctx.moveTo(25,290);ctx.lineTo(925,290);ctx.stroke();ctx.setLineDash([]);}
for(const [x,y,w,h]of s.blocks)object({x:x+w/2,y:y+h,art:'rock',size:Math.max(w+20,h+40)},time);
const near=!dialogueOpen?nearest():null,items=getEntities();items.push({type:'player',x:player.x,y:player.y});items.sort((a,b)=>a.y-b.y);for(const n of items){if(n.type==='player'){const c=D.characters.find(c=>c.id===state.character);if(moving)drawWalking(c.sprite,n.x,n.y,player.face,time);else drawSprite(c.sprite,n.x,n.y,118);label(c.name,n.x,n.y-117,true);}else{if(n.type==='npc')drawSprite(n.sprite,n.x,n.y,112);else object(n,time);if(near?.id===n.id||n.type==='npc')label(n.name,n.x,n.y-(n.type==='npc'?116:100),near?.id===n.id);}}
if(state.scene==='mountain'){ctx.fillStyle='#d2e9e611';for(let i=0;i<3;i++){const x=(time/70+i*330)%1300-170;ctx.beginPath();ctx.ellipse(x,180+i*65,210,30,0,0,Math.PI*2);ctx.fill();}}
if(state.lightUntil>performance.now()){ctx.fillStyle='#ffdf8218';ctx.fillRect(0,0,960,540);}
const nearText=dialogueOpen?'閱讀右側對話並選擇行動':near?'E / 互動：'+near.name:'靠近人物或實體物件，按 E 互動';if(lastNear!==nearText){$('nearby').textContent=nearText;lastNear=nearText;}$('interact').disabled=dialogueOpen||!near;}
function routeTo(x,y){const size=20,start={x:Math.round(player.x/size),y:Math.round(player.y/size)},goal={x:Math.round(x/size),y:Math.round(y/size)},key=p=>p.x+','+p.y;const queue=[start],seen=new Set([key(start)]),prev=new Map();let end=start,best=Infinity;for(let i=0;i<queue.length;i++){const p=queue[i],dist=Math.hypot(p.x-goal.x,p.y-goal.y);if(dist<best){best=dist;end=p;}if(dist<=1)break;for(const [dx,dy]of [[1,0],[-1,0],[0,1],[0,-1]]){const n={x:p.x+dx,y:p.y+dy},k=key(n);if(!seen.has(k)&&E.canStand(state.scene,n.x*size,n.y*size)){seen.add(k);prev.set(k,p);queue.push(n);}}}const steps=[];while(key(end)!==key(start)){steps.push({x:end.x*size,y:end.y*size});end=prev.get(key(end));if(!end)break;}return steps.reverse();}
function move(dt,now){let dx=0,dy=0;if(keys.has('arrowleft')||keys.has('a'))dx--;if(keys.has('arrowright')||keys.has('d'))dx++;if(keys.has('arrowup')||keys.has('w'))dy--;if(keys.has('arrowdown')||keys.has('s'))dy++;if(dx||dy){path=[];autoEntity=null;}else if(path.length){const t=path[0];dx=t.x-player.x;dy=t.y-player.y;if(Math.hypot(dx,dy)<5){path.shift();if(!path.length&&autoEntity){const entity=autoEntity;autoEntity=null;if(Math.hypot(player.x-entity.x,player.y-entity.y)<90)interact(entity);}return;}}
const norm=Math.hypot(dx,dy);moving=norm>0;if(!norm)return;const speed=155*(now<state.speedUntil?1.35:1),step=Math.min(speed*dt,norm>2?norm:speed*dt),mx=dx/norm*step,my=dy/norm*step;let moved=false;if(E.canStand(state.scene,player.x+mx,player.y)){player.x+=mx;moved=true;}if(E.canStand(state.scene,player.x,player.y+my)){player.y+=my;moved=true;}if(dx)player.face=dx>0?1:-1;if(moved)E.drain(state,dt);if(state.energy<=0)finish('stop');}
function frame(now){const dt=Math.min(.04,(now-lastFrame)/1000||0);lastFrame=now;moving=false;if(screen==='game'&&state&&!state.ending){if(!dialogueOpen&&!$('modal').open&&!document.hidden)move(dt,now);draw(now);hud();}requestAnimationFrame(frame);}
requestAnimationFrame(frame);
$('start-form').onsubmit=async e=>{e.preventDefault();const name=$('name').value.trim();if(!name){$('name').focus();return;}sound.unlock();selected=null;$('depart').disabled=true;$('characters').innerHTML=D.characters.map(c=>'<button type="button" class="character-card" data-character="'+c.id+'" aria-pressed="false"><div class="sprite" style="'+spriteStyle(c.sprite)+'"></div><span class="tag">'+esc(c.skill)+' · '+c.age+'歲'+(c.gender==='male'?'男':'女')+'</span><h2>'+esc(c.name)+'</h2><p>'+esc(c.description)+'</p></button>').join('');for(const card of document.querySelectorAll('[data-character]'))card.onclick=()=>{selected=card.dataset.character;document.querySelectorAll('[data-character]').forEach(x=>{const on=x===card;x.classList.toggle('selected',on);x.setAttribute('aria-pressed',String(on));});$('selection-note').textContent=D.characters.find(c=>c.id===selected).name+' 與你同行';$('depart').disabled=false;};show('select');};
$('depart').onclick=()=>{if(!selected)return;state=E.create($('name').value,selected,performance.now());state.runId=window.crypto?.randomUUID?crypto.randomUUID():'run-'+Date.now()+'-'+Math.random().toString(36).slice(2);enterScene('school');};
$('back').onclick=()=>show('home');$('again').onclick=()=>{sound.stopVoice();sound.setTrack('school');state=null;show('home');};
function restart(){if(screen!=='game'){sound.stopVoice();show('home');return;}openModal('重新開始','<p>目前冒險與計時會清除，已儲存的排行榜紀錄會保留。</p><button id="confirm-restart" class="primary">確認重新開始</button>');$('confirm-restart').onclick=()=>{$('modal').close();state=null;sound.stopVoice();sound.setTrack('school');show('home');};}
$('brand').onclick=e=>{e.preventDefault();restart();};$('restart').onclick=restart;$('interact').onclick=()=>interact();$('skill').onclick=skill;$('replay').onclick=()=>sound.replay();
$('music').onclick=()=>{const on=sound.toggleMusic();$('music').textContent=on?'♫ 音樂開':'♫ 音樂靜音';$('music').setAttribute('aria-pressed',String(on));};$('voice').onclick=()=>{const on=sound.toggleVoice();$('voice').textContent=on?'配音開':'配音靜音';$('voice').setAttribute('aria-pressed',String(on));};
document.addEventListener('keydown',e=>{if(screen!=='game'||$('modal').open||/INPUT|TEXTAREA/.test(e.target.tagName))return;const k=({KeyW:'w',KeyA:'a',KeyS:'s',KeyD:'d',KeyE:'e',Space:' '})[e.code]||e.key.toLowerCase();if(['arrowup','arrowdown','arrowleft','arrowright','w','a','s','d','e',' '].includes(k)){e.preventDefault();if(k==='e'&&!e.repeat)interact();else if(k===' '&&!e.repeat)skill();else if(!dialogueOpen)keys.add(k);}});document.addEventListener('keyup',e=>keys.delete(({KeyW:'w',KeyA:'a',KeyS:'s',KeyD:'d',KeyE:'e',Space:' '})[e.code]||e.key.toLowerCase()));window.addEventListener('blur',()=>keys.clear());
for(const b of document.querySelectorAll('[data-move]')){const k={up:'w',left:'a',down:'s',right:'d'}[b.dataset.move];b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);if(!dialogueOpen)keys.add(k);};b.onpointerup=b.onpointercancel=()=>keys.delete(k);b.onlostpointercapture=()=>keys.delete(k);}
$('world').onpointerdown=e=>{if(screen!=='game'||dialogueOpen||$('modal').open)return;e.preventDefault();$('world').focus({preventScroll:true});const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*960,y=(e.clientY-r.top)/r.height*540;const n=getEntities().filter(n=>Math.abs(n.x-x)<(n.type==='object'?propSpecs[n.art][1]*.43:45)&&y>=n.y-(n.type==='object'?propSpecs[n.art][1]:110)&&y<=n.y+20).sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y))[0];if(n&&Math.hypot(player.x-n.x,player.y-n.y)<85){interact(n);return;}autoEntity=n||null;path=routeTo(n?n.x:x,n?n.y:Math.max(300,Math.min(500,y)));};
function openModal(title,html){keys.clear();path=[];autoEntity=null;$('modal-title').textContent=title;$('modal-body').innerHTML=html;$('modal').classList.toggle('rank-dialog',title==='山海通關排行榜');if(!$('modal').open)$('modal').showModal();}
$('close-modal').onclick=()=>$('modal').close();
$('help').onclick=()=>{openModal('冒險操作手冊','<div class="help-grid"><div><h3>探索與操作</h3><ul><li>WASD / 方向鍵：持續按住移動。</li><li>E / 地圖下方「互動」：靠近人物或實體物件後使用。</li><li>空白鍵 / 技能按鈕：本場景使用一次角色技能。</li><li>滑鼠 / 觸控：點地面自動走路；點人物或物件會走近並互動。</li><li>手機可按住地圖下方方向鍵。</li><li>對話時暫停移動，按行動選項繼續。</li></ul><h3>聲音與配音</h3><p>按「選擇同行角色」解鎖聲音。上方可獨立靜音音樂與配音。角色、NPC、旁白使用隨附的繁體中文合成語音，按「重播」可再聽一次。配音時音樂自動降低。</p><div class="settings"><label>音樂音量 <input id="bgm-volume" aria-label="音樂音量" type="range" min="0" max="1" step=".05" value="'+sound.volume+'"></label><label>配音音量 <input id="voice-volume" aria-label="配音音量" type="range" min="0" max="1" step=".05" value="'+sound.voiceVolume+'"></label><button id="test-audio">播放音樂／配音測試</button></div></div><div><h3>主線與結局</h3><details><summary>推理方法</summary><p>把物件記錄與目擊者說法放在一起：先查時間與來源，再提出假設，最後選出能同時支持假設的證據。選錯時可回到筆記查證；資訊不足仍可先通報。</p></details><h3>隨機支線異聞</h3><p>探索校園、山徑與海岸時，第一次或第二次發現不同證據來源將觸發一段隨機異聞。每區最多一次；可接下情境推演，也可直接封存，不會阻礙主線。接受後只能提交一次行動，不論結果都會結束事件；不適切的判斷扣除10體力。每次冒險的情境和行動順序都會重新抽取。既有NPC證詞不需作答即可取得，主線仍須交叉查證。</p><p>支線不直接增加排行榜推理正確度或線索數，也不會因封存而扣體力；完整探索及一次做出妥善判斷可能獲得隱藏成就。真實危險優先撤離與通報，支線只是模擬過往事件，不是必須冒險的任務。</p><h3>計時與排行榜</h3><p>進入校園開始計時，包含閱讀、教學、背景分頁時間，到結局停止。成功、普通及失敗／中止分榜，各自先比較三段主線首次推理正確度，再比較線索數，兩者同分先比較完美成就級別，再看時間。失敗／中止榜為安全教育反思紀錄，不與成功通關名次混合。到達結局即自動保存；共用榜失敗可重新送出。本機榜只在這個瀏覽器；Supabase 可連線時可用共用榜。</p><h3>探索建議</h3><p>觀察物件、找人交談，也可以自行嘗試不同選擇。想要幫助時再展開任務欄的提示；結局會回顧這次旅程的安全知識。</p></div></div>');
$('bgm-volume').oninput=e=>{sound.volume=Number(e.target.value);sound.duck(!sound.voice.paused);};$('voice-volume').oninput=e=>{sound.voiceVolume=Number(e.target.value);sound.voice.volume=sound.voiceVolume;};$('test-audio').onclick=()=>{sound.musicOn=true;$('music').textContent='♫ 音樂開';$('music').setAttribute('aria-pressed','true');sound.voiceOn=true;$('voice').textContent='配音開';$('voice').setAttribute('aria-pressed','true');sound.unlock();sound.speak('teacher');};};
let rankViewOverride=null;
// 手機瀏覽器若啟用「電腦版網站」，CSS viewport 可能被虛擬放大至 980px，
// 因而漏掉 max-width:650px。改以實際裝置 screen.width 與 touch 狀態補強。
function actualHandset(){
 const smallScreen=typeof window.screen!=='undefined'&&Math.min(window.screen.width||9999,window.screen.height||9999)<=700;
 const touch=!!navigator.maxTouchPoints||(typeof matchMedia==='function'&&matchMedia('(pointer:coarse)').matches);
 return smallScreen&&touch;
}
function applyRankView(){
 const mobile=rankViewOverride===null?actualHandset()||window.innerWidth<=650:rankViewOverride==='mobile';
 document.documentElement.classList.toggle('handset-rank-view',mobile);
 document.documentElement.classList.toggle('desktop-rank-view',rankViewOverride==='desktop');
 const modal=$('modal');
 modal.classList.toggle('rank-dialog',$('modal-title').textContent==='山海通關排行榜');
 const toggle=$('rank-view-toggle');
 if(toggle){toggle.textContent=mobile?'切換電腦表格':'切換手機卡片';toggle.setAttribute('aria-pressed',String(mobile));}
}
window.addEventListener('resize',()=>{if($('modal').open)applyRankView();});
let rankSource=board.cloud?'cloud':'local',rankType='good';
function rankTime(ms){return E.format(ms).split('.')[0]+'.'+String(ms%1000).padStart(3,'0');}
function isPerfectRank(row){return row?.ending_type==='good'&&typeof row.run_id==='string'&&row.run_id.trim().startsWith('perfect-');}
function rankTable(rows){
 const filtered=Array.isArray(rows)?rows:[];
 if(!filtered.length)return '<div class="rank-empty" role="status"><strong>這個分榜目前沒有有效成績</strong><p>完成救援後會自動儲存；如共用榜連線失敗，可以查看本機榜或重新整理。</p></div>';
 const entries=filtered.map((r,i)=>{
  const accurate=Leaderboard.accuracyPoints(r);const failure=r.ending_type==='failed'?(String(r.run_id).startsWith('bad-')?'危險冒進':String(r.run_id).startsWith('stop-')?'體力耗盡／中止':'失敗原因未詳'):'';
  return {
   place:i+1,name:esc(r.player_name),character:esc(r.character_name),
   time:rankTime(r.clear_time_ms),date:esc(new Date(r.created_at).toLocaleDateString('zh-TW')),
   clues:Number(r.clues_collected)+'/3',completion:Math.round(Number(r.clues_collected)/3*100)+'%',
   accuracy:accurate<0?'舊版未記錄':Math.round(accurate/3*100)+'%（'+accurate+'/3）',
   old:accurate<0,perfect:isPerfectRank(r),perfectLabel:Leaderboard.perfectLevel(r)===2?'嚴格完美結局':'舊版完美結局',failure
  };
 });
 const badge=r=>r.perfect?'<span class="perfect-rank-badge"><span aria-hidden="true">✦</span> <span>'+r.perfectLabel+'</span></span>':r.failure?'<span class="failed-rank-badge">'+esc(r.failure)+'</span>':'';
 const timeLabel='僅同正確度、同線索數、同完美級別時才比較時間';
 const table='<table class="rank-desktop"><caption class="fine">先比較首次推理正確度，再比較線索採集率；'+timeLabel+'。每榜前15名。</caption><thead><tr><th scope="col">名次</th><th scope="col">旅人／成就</th><th scope="col">推理正確度</th><th scope="col">線索採集</th><th scope="col">時間</th><th scope="col">角色</th></tr></thead><tbody>'+entries.map(r=>'<tr class="'+(r.perfect?'perfect-rank-row':'')+'"><td>'+String(r.place).padStart(2,'0')+'</td><td>'+r.name+badge(r)+'</td><td class="'+(r.old?'rank-unknown':'rank-accuracy')+'">'+r.accuracy+'</td><td>'+r.completion+'（'+r.clues+'）</td><td>'+r.time+'</td><td>'+r.character+'</td></tr>').join('')+'</tbody></table>';
 const cards='<div class="rank-mobile" role="list" aria-label="手機版排行榜">'+entries.map(r=>'<article class="rank-card '+(r.perfect?'perfect-rank-row':'')+'" role="listitem"><div class="rank-card-top"><span class="rank-place" aria-label="第'+r.place+'名">#'+r.place+'</span><strong class="rank-player">'+r.name+badge(r)+'</strong></div><div class="rank-card-metrics"><div><small>推理正確度</small><strong class="'+(r.old?'rank-unknown':'rank-accuracy')+'">'+r.accuracy+'</strong></div><div><small>線索採集</small><strong>'+r.completion+'（'+r.clues+'）</strong></div></div><div class="rank-card-meta"><span>角色：'+r.character+'</span><span>時間：'+r.time+'（同分參考）</span><span>日期：'+r.date+'</span></div></article>').join('')+'</div>';
 return table+cards;
}
function perfectLegend(){return '<p class="perfect-rank-legend"><span aria-hidden="true">✦</span> 金色徽章代表已達成的隱藏成就；新舊版本成績會分別標示。</p>';}

async function ranks(){const token=++rankToken,source=rankSource,type=rankType;openModal('山海通關排行榜','<div class="rank-tabs"><button id="local-tab" aria-pressed="'+(source==='local')+'">本機榜</button><button id="cloud-tab" aria-pressed="'+(source==='cloud')+'">共用榜</button><button id="type-tab">'+(type==='good'?'成功結局':type==='normal'?'普通結局':'失敗／中止')+' ▾</button><button id="failed-tab" aria-pressed="'+(type==='failed')+'">⚠ 失敗／中止榜</button><button id="refresh-ranks">重新整理</button><button id="rank-view-toggle" aria-pressed="false">切換手機卡片</button></div><p id="rank-status" class="rank-status" role="status">讀取中…</p><div id="rank-table" class="table-wrap" tabindex="0" role="region" aria-label="排行榜名次"></div>' + (type==='good'?perfectLegend():type==='failed'?'<p class="failed-rank-legend">本榜記錄冒險中的危險選擇與中止，不表示玩家在現實中死亡。失敗紀錄用於課堂反思，不與成功榜混合排名。</p>':'') + '<p class="fine">每個分榜同一暱稱僅顯示最佳一筆。排名原則：① 三關首次推理正確度 ② 線索蒐集數 ③ 同分時嚴格完美、舊版完美優先 ④ 再比較時間。成功、隱藏完美、普通、失敗／中止結局皆適用；舊版未記錄正確度的成績排在新制可驗證成績之後。</p><button id="retry-pending" class="hidden">重新送出待傳成績</button>');
applyRankView();
$('rank-view-toggle').onclick=()=>{
 const visible=document.documentElement.classList.contains('handset-rank-view');
 rankViewOverride=visible?'desktop':'mobile';
 applyRankView();
};
const active=()=>token===rankToken&&$('modal').open&&!!$('rank-status');
$('local-tab').onclick=()=>{rankSource='local';ranks();};$('cloud-tab').onclick=()=>{rankSource='cloud';ranks();};$('type-tab').onclick=()=>{rankType=rankType==='good'?'normal':rankType==='normal'?'failed':'good';ranks();};$('failed-tab').onclick=()=>{rankType='failed';ranks();};$('refresh-ranks').onclick=ranks;
const pending=board.pending().length;$('retry-pending').classList.toggle('hidden',!board.cloud||!pending);$('retry-pending').textContent='重新送出待傳成績（'+pending+'）';
$('retry-pending').onclick=async()=>{const button=$('retry-pending');button.disabled=true;$('rank-status').textContent='正在重新送出…';const result=await board.retryPending();if(!active())return;const nextToken=rankToken+1;await ranks();if(rankToken===nextToken&&$('rank-status'))$('rank-status').textContent+=' · 本次送出 '+result.uploaded+' 筆，待傳 '+result.remaining+' 筆';};
if(source==='cloud'){const cached=await board.list('local',type);if(!active())return;if(cached.length){$('rank-status').textContent='正在讀取共用榜…下方暫顯示本機備援，並非共用排名。';$('rank-table').innerHTML=rankTable(cached);}}
try{const rows=await board.list(source,type);if(!active())return;$('rank-status').textContent=source==='cloud'?'Supabase 共用榜 · 每榜同暱稱僅顯示最佳成績，最多15名':'本機榜 · 僅此瀏覽器，每榜同暱稱僅保留最佳成績，最多15名'+(board.storageOK?'':' · 儲存空間不可用，僅暫存於本次頁面');$('rank-table').innerHTML=rankTable(rows);}catch(e){if(!active())return;const rows=await board.list('local',type);if(!active())return;$('rank-status').textContent=e.message+'。以下顯示本機備援榜，並非共用排名；可重新整理再試。';$('rank-table').innerHTML=rankTable(rows);}}
if(!$('modal').dataset.rankCloseHook){$('modal').addEventListener('close',()=>{rankToken++;});$('modal').dataset.rankCloseHook='1';}
$('rank').onclick=ranks;
async function persistScore(runState){if(!runState||runState.saved||runState.saving||!['perfect','good','normal','bad','stop'].includes(runState.ending))return;runState.saving=true;runState.scoreRecord=runState.scoreRecord||E.score(runState);if(state===runState){$('submit-score').disabled=true;$('save-status').textContent='正在保存成績…';}
try{const source=await board.save(runState.scoreRecord);runState.saved=true;if(state!==runState)return;$('submit-score').textContent='成績已處理';$('save-status').textContent=source==='cloud'?(runState.ending==='perfect'?'✦ 隱藏完美結局已記錄！成功榜顯示金色徽章。':['bad','stop'].includes(runState.ending)?'冒險失敗／中止紀錄已登錄共用榜；可到排行榜查看風險反思。':'成績已送出共用榜；每個分榜同一暱稱僅顯示最佳一筆。'):['cloud-best-kept','local-best-kept'].includes(source)?'同一暱稱已有更優秀成績，排行榜保留最佳一筆。':source==='cloud-outside'?'已送出；未進共用榜前15名，不保留於共用資料庫。':source==='local'?(runState.ending==='perfect'?'✦ 隱藏完美結局已儲存在本機榜，開啟成功榜即可看到金色徽章。':['bad','stop'].includes(runState.ending)?'冒險失敗／中止紀錄已保存至本機榜。':'成績已自動保存在本機榜。'):source==='local-outside'?'未進本機榜前15名，這筆成績不會保留。':'儲存空間受限，成績僅暫存此頁，關閉後不保留。';}catch(e){if(state!==runState)return;$('save-status').textContent=e.message;$('submit-score').disabled=false;$('submit-score').textContent='重新送出共用排行榜';}finally{runState.saving=false;}}
$('submit-score').onclick=()=>persistScore(state);

