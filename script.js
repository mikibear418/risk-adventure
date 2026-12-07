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
function closeTalk(){if(state)state.activeRiskEvent=null;dialogueOpen=false;sound.stopVoice();sound.setTrack(state.scene);$('dialogue').innerHTML='<strong class="speaker">探索日誌</strong><p>'+esc(D.scenes[state.scene].intro)+'</p>';$('replay').classList.add('hidden');choices([]);$('world').focus({preventScroll:true});}
function hud(){if(!state)return;$('inventory').innerHTML=(state.inventory||[]).map(item=>'<li>'+esc(item.name||item.id)+' × '+esc(item.quantity||1)+'</li>').join('')||'<li>尚未取得證據物品</li>';$('level-records').innerHTML=(state.levelRecords||[]).map(r=>'<li>'+esc(r.id.startsWith('risk-')?D.riskEvents[r.id.slice(5)]?.title||r.id:D.mysteries[r.id.slice(8)]?.title||r.id)+'：已通過'+'</li>').join('')||'<li>尚無通關紀錄</li>';const c=D.characters.find(x=>x.id===state.character);$('weather').textContent=D.scenes[state.scene].weather;$('energy').textContent=Math.ceil(state.energy);$('energy-meter').value=state.energy;$('clues').textContent=state.clues.length+' / 3';$('timer').textContent=E.format(state.ending?state.elapsedMs:performance.now()-state.startedAt);$('skill').disabled=state.skillScenes.includes(state.scene)||!!state.ending||dialogueOpen;$('skill').textContent=state.skillScenes.includes(state.scene)?'✓ 本場景已使用技能':'空白鍵 · '+c.skill;$('notes').innerHTML=state.notes.length?state.notes.map(n=>'<li>'+esc(n)+'</li>').join(''):'<li>還沒有調查線索。</li>';}
function enterScene(id){E.enter(state,id);player={x:120,y:490,face:1};path=[];autoEntity=null;lastNear='';const s=D.scenes[id];$('chapter').textContent=s.chapter;$('scene-title').textContent=s.title;$('world-label').textContent=s.name;$('quest').textContent=s.objective;$('optional-hint').textContent=s.quest;$('optional-help').open=false;const c=D.characters.find(x=>x.id===state.character);$('companion-name').textContent=c.name;setSprite($('companion-sprite'),c.sprite);$('skill-hint').textContent=c.description;show('game');say(s.name,s.intro,'scene-'+id);dialogueOpen=false;choices([]);$('world').focus({preventScroll:true});sound.setTrack(id);hud();}
function finish(type,restored=false){if(!restored&&!E.finish(state,type,performance.now()))return;sound.stopVoice();sound.setTrack(['good','perfect'].includes(type)?'good':'sad');const e=D.endings[type];$('ending-type').textContent=e.label;$('ending-title').textContent=e.title;$('ending-story').textContent=state.name+'，'+e.text;$('knowledge').textContent=e.knowledge;const c=D.characters.find(x=>x.id===state.character);setSprite($('ending-sprite'),c.sprite);$('ending-stats').innerHTML='<span>'+esc(c.name)+'</span><span>時間 '+E.format(state.elapsedMs)+'</span><span>線索 '+state.clues.length+'/3</span><span>體力 '+Math.ceil(state.energy)+'</span>'+(type==='perfect'?'<span class="perfect-achievement-stat">✦ 山海守望者 · 隱藏成就解鎖</span>':type==='bad'?'<span class="failed-ending-stat">⚠ 危險冒進 · 失敗紀錄</span>':type==='stop'?'<span class="failed-ending-stat">⚑ 體力耗盡／冒險中止</span>':'');$('submit-score').classList.toggle('hidden',!['perfect','good','normal','bad','stop'].includes(type));$('submit-score').disabled=false;$('save-status').textContent='';$('submit-score').textContent='儲存通關成績';$('ending').classList.toggle('perfect-ending',type==='perfect');let achievement=$('perfect-achievement-banner');if(!achievement){achievement=document.createElement('div');achievement.id='perfect-achievement-banner';achievement.className='perfect-achievement-banner';achievement.setAttribute('role','status');$('ending-type').insertAdjacentElement('afterend',achievement);}achievement.hidden=type!=='perfect';achievement.innerHTML=type==='perfect'?'<span class="perfect-achievement-emblem" aria-hidden="true">✦</span><span><strong>SECRET PERFECT ENDING</strong><small>山海守望者 · 隱藏完美結局達成</small></span>':'';show('ending');if(type!=='perfect')sound.speak('ending-'+type);if(['perfect','good','normal','bad','stop'].includes(type))persistScore(state);checkpoint();}
function getEntities(){const s=D.scenes[state.scene];return [...s.npcs.map(([id,x,y])=>({id,x,y,type:'npc',name:D.people[id].name,sprite:D.people[id].sprite})),...s.objects.map(([id,name,x,y,art])=>({id,name,x,y,art,type:'object'}))];}
function nearest(){return getEntities().map(e=>({...e,d:Math.hypot(player.x-e.x,player.y-e.y)})).filter(e=>e.d<85).sort((a,b)=>a.d-b.d)[0];}
function investigate(which){const q=D.mysteries[which];E.observe(state,which);hud();say(q.title,q.observation+(state.clues.includes(which)?'\n\n你已記錄這一段推論，可再核對一次。':E.canReason(state,which)?'\n\n觀察與目擊說法已在筆記裡。你準備怎麼解釋？':'\n\n這份物件記錄還缺少一個現場來源。先找能核對內容的人，再回來提出判斷。'));choices([{text:'整理假設與證據',disabled:!E.canReason(state,which)||state.clues.includes(which),action:()=>hypotheses(which)},{text:'收起觀察，繼續查證',action:closeTalk}]);}
function hypotheses(which){const q=D.mysteries[which];say(q.title,q.question);choices([...E.order(state,q.hypotheses,which+'hypothesis').map(o=>({text:o.text,action:()=>supporting(which,o.id)})),{text:'返回物件觀察',action:()=>investigate(which)}]);}
function supporting(which,hypothesis){const q=D.mysteries[which],chosen=q.hypotheses.find(o=>o.id===hypothesis);say('推論依據','你的假設：'+chosen.text+'\n\n哪一組已取得的證據能支持這項假設？');choices([...E.order(state,q.supports,which+'support').map(o=>({text:o.text,action:()=>resolveReasoning(which,hypothesis,o.id)})),{text:'重新選擇假設',action:()=>hypotheses(which)}]);}
function resolveReasoning(which,hypothesis,support){const q=D.mysteries[which],result=E.deduce(state,which,hypothesis,support);hud();if(state.energy<=0){finish('stop');return;}say(result==='solved'?'推論已記錄':'還有一處對不上',result==='solved'?q.reflection:q.retry);choices([{text:result==='solved'?'帶著推論繼續探索':'回看觀察與證詞',action:result==='solved'?closeTalk:()=>investigate(which)}]);}
function npcRiskStart(id){
 const p=D.people[id],q=p.riskQuiz;
 if(!q){say(p.name+' · '+p.role,p.text,p.voice,p.sprite);choices([{text:'結束對話',action:closeTalk}]);return;}
 if(state.npcQuizSolved?.includes(id)){
  say(p.name+' · 已完成風險推理',p.text+'\n\n【已解鎖的完整提示】'+q.hint,null,p.sprite);
  const next=[{text:'將提示記在筆記裡，繼續探索',action:closeTalk}];
  if(id==='commander')next.unshift({text:'確認救援結果，完成回報',action:()=>finish(state.pendingEnding||'normal')});
  if(id==='stranger')next.push({text:'拒絕核對，擅闖封鎖路線（高風險）',danger:true,action:()=>riskEventStart('barrier')});
  choices(next);return;
 }
 say(p.name+' · '+p.role,p.text+'\n\n這段證詞有尚待判斷的風險。先完成互動推理，才會取得可用的提示；猜錯扣 10 點體力。',p.voice,p.sprite);
 const actions=[
  {text:'開始風險推理｜'+q.kind,action:()=>npcRiskQuestion(id)},
  {text:'先去觀察其他線索，稍後再問',action:closeTalk}
 ];
 if(id==='commander')actions.push({text:'已有足夠資訊，現在完成救援回報',action:()=>finish(state.pendingEnding||'normal')});
 if(id==='stranger')actions.push({text:'直接跟隨陌生人翻越圍籬（高風險）',danger:true,action:()=>riskEventStart('barrier')});
 choices(actions);
}
function npcRiskQuestion(id){
 const p=D.people[id],q=p.riskQuiz;
 say(p.name+'｜風險推理：'+q.kind,p.text+'\n\n【推理問題】'+q.question+'\n\n請選擇最能根據現有證據、同時降低風險的判斷。',null,p.sprite);
 choices([...E.order(state,q.options,'risk-'+id).map(opt=>({text:opt.text,action:()=>npcRiskAnswer(id,opt.id)})),{text:'暫不作答，回到證詞',action:()=>npcRiskStart(id)}]);
}
function npcRiskAnswer(id,choiceId){
 const p=D.people[id],q=p.riskQuiz,selected=q.options.find(o=>o.id===choiceId),result=E.solveNpcRisk(state,id,choiceId);
 if(result.status==='invalid')return npcRiskStart(id);
 hud();
 if(result.status==='correct'||result.status==='already'){
  sound.setTrack(state.scene);
  say(p.name+'｜推理正確 · 提示已解鎖',
   '【你選擇的判斷】'+selected.text+'\n\n【你的選擇為何合理】'+result.feedback+'\n\n【NPC 補充的關鍵提示】'+q.hint+'\n\n【風險管理回顧】這是一項「'+q.kind+'」的問題。應區分已確認與待確認的資訊，不因急迫就越過安全界線。'+(result.status==='correct'?'\n\n✓ 已記錄證詞與提示；目前體力 '+Math.ceil(state.energy)+'。':''),
   null,p.sprite);
  const actions=[{text:'了解，收起筆記繼續探索',action:closeTalk}];
  if(id==='commander')actions.unshift({text:'帶著正確結論完成救援回報',action:()=>finish(state.pendingEnding||'normal')});
  choices(actions);
  return;
 }
 if(state.energy<=0){finish('stop');return;}
 sound.setTrack('danger');
 say(p.name+'｜推理需要修正 · 體力 -10',
 '【你選擇的判斷】'+selected.text+'\n\n【這次判斷遺漏了什麼】'+result.feedback+'\n\n【風險後果】未核對就採用這項判斷，可能讓隊伍暴露在「'+q.kind+'」中。已扣除 10 點體力，剩餘 '+Math.ceil(state.energy)+' 點。\n\n【再次思考】回到我剛剛提到的時間、位置、證據來源及環境變化。你可以重試，但只有答對才能解鎖完整提示。',
 null,p.sprite);
 choices([{text:'重新比較三個選項（再答錯仍扣 10 點）',action:()=>npcRiskQuestion(id)},{text:'先離開，尋找其他證據',action:closeTalk}]);
}
function riskEventStart(id){
 const ev=D.riskEvents[id];if(!ev)return;
 sound.setTrack('danger');
 if(state.riskEventCleared?.includes(id)){
  say('✓ 已安全脫離｜'+ev.title,ev.success+'\n\n【回顧】'+ev.lesson);
  choices([{text:'保留撤退路線，繼續主線探索',action:closeTalk}]);return;
 }
 if(!state.riskEventProgress)state.riskEventProgress={};
 // 每次自願進入挑戰皆從第一階段開始；錯誤作答亦重置為第一階段。
 state.riskEventProgress[id]=0;state.activeRiskEvent=id;state.riskSelections[id]=[];
 say('⚠ 風險事件｜'+ev.title,ev.intro+'\n\n這不是單選題。每一階段需從五項措施中找出相互配合的正確條件，少選或誤選迷思都會造成失敗；失敗扣 10 體力並重闖本事件。');
 choices([{text:'進入第一階段 · 複選安全條件',action:()=>riskEventSelect(id)},{text:'判斷尚未充分，先退回安全區查證',action:closeTalk}]);
}
function riskEventSelect(id){
 const ev=D.riskEvents[id],entry=E.riskEventStep(state,id);
 if(!entry){riskEventStart(id);return;}
 const {index,step,total}=entry;
 say('⚠ '+ev.title+'｜第 '+(index+1)+' / '+total+' 階段',ev.intro+'\n\n'+step.prompt+'\n\n注意：可能有不只一項必選條件，外表合理的答案也可能是災防迷思。',null);
 state.activeRiskEvent=id;const chosen=new Set(state.riskSelections[id]||[]),holder=$('choices');holder.replaceChildren();
 const info=document.createElement('p');info.className='risk-selection-info';info.setAttribute('role','status');holder.append(info);
 const count=()=>{info.textContent='已選 '+chosen.size+' 項｜請選出所有必要且正確的措施，再提交判斷。'};
 for(const opt of E.order(state,step.options,'risk-event-'+id+'-'+index)){
  const button=document.createElement('button');button.type='button';button.className='choice risk-choice';
  button.setAttribute('aria-pressed',String(chosen.has(opt.id)));button.textContent=(chosen.has(opt.id)?'☑ ':'□ ')+opt.text;
  button.onclick=()=>{
   if(chosen.has(opt.id)){chosen.delete(opt.id);button.setAttribute('aria-pressed','false');button.textContent='□ '+opt.text;}
   else {chosen.add(opt.id);button.setAttribute('aria-pressed','true');button.textContent='☑ '+opt.text;}
   state.riskSelections[id]=[...chosen];checkpoint();commit.disabled=!chosen.size;count();
  };holder.append(button);
 }
 const commit=document.createElement('button');commit.type='button';commit.className='primary risk-commit';commit.textContent='提交這組安全條件';commit.disabled=!chosen.size;
 commit.onclick=()=>{commit.disabled=true;riskEventCommit(id,[...chosen]);};holder.append(commit);
 const back=document.createElement('button');back.type='button';back.className='choice';back.textContent='暫停挑戰，安全撤回地圖';back.onclick=closeTalk;holder.append(back);count();
}
function riskEventCommit(id,chosen){
 const ev=D.riskEvents[id],result=E.resolveRiskEvent(state,id,chosen);state.riskSelections[id]=[];checkpoint();hud();
 if(result.status==='invalid'){riskEventSelect(id);return;}
 if(result.status==='survived'||result.status==='already'){state.activeRiskEvent=null;
  sound.setTrack(state.scene);
  say('✓ 安全脫離｜'+ev.title,(result.success||ev.success)+'\n\n【通過的理由】'+(result.why||[]).join('；')+'\n\n【回到日常】'+(result.lesson||ev.lesson)+'\n\n你已安全離開本風險事件，並將經驗加入證據筆記。');
  choices([{text:'✓ 平安離開現場，回到探索',action:closeTalk}]);return;
 }
 if(result.status==='next'){
  say('第一階段通過｜條件完整','你選取的這組條件能同時成立。\n\n【理由】'+result.why.join('；')+'\n\n下一階段必須再選出能真正執行安全撤離的行動組合。');
  choices([{text:'前往第 '+(result.index+1)+' 階段',action:()=>riskEventSelect(id)},{text:'暫停事件，安全退出',action:closeTalk}]);return;
 }
 sound.setTrack('danger');
 if(state.energy<=0){finish('stop');return;}
 say('⚠ 危險決策｜此事件未通過', '【失敗原因】\n'+result.flaws.map((x,i)=>(i+1)+'. '+x).join('\n')+'\n\n【後果】體力 -10，剩餘 '+Math.ceil(state.energy)+'。\n\n事件將從第一階段重新開始。你可以重新比較所有必要條件，不能以單一看似正確的措施取代整體風險管理。');
 choices([{text:'重新闖關｜從第一階段再試一次',action:()=>riskEventSelect(id)},{text:'先撤回安全位置，重新整理資訊',action:closeTalk}]);
}
function interact(entity){if(screen!=='game'||state.ending||dialogueOpen)return;const n=entity||nearest();if(!n)return;sound.stopVoice();if(n.type==='npc'){npcRiskStart(n.id);return;}
if(D.riskEvents&&D.riskEvents[n.id]){riskEventStart(n.id);return;}
switch(n.id){
case 'board':investigate(state.scene==='station'?'sea':'school');if(state.scene==='station'){say('結案紀錄','完整資訊讓救援更有效率。請向江岑隊長回報。');choices([{text:'回到救援站',action:closeTalk}]);}break;
case 'marker':investigate('mountain');break;case 'bag':investigate('sea');break;
case 'gate':case 'trail':{const next=state.scene==='school'?'mountain':'sea';say(n.name,state.clues.includes(state.scene)?'資訊已確認，可以沿著開放步道前進。':'你的筆記裡還有未核對的說法。要先往前，還是回頭補上推論缺口？');choices([{text:'前往'+D.scenes[next].name,action:()=>enterScene(next)},{text:'留下來完成調查',action:closeTalk}]);break;}
case 'barrier':riskEventStart('barrier');break;
case 'ridge':riskEventStart('ridge');break;
case 'cave':riskEventStart('cave');break;
case 'radio':say('救援無線電',D.people.volunteer.text,D.people.volunteer.voice,16);choices([{text:'以現有資料通報，區分已知與待確認，再撤至救援站',action:()=>{E.rescue(state);enterScene('station');}},{text:'回到安全步道整理資訊',action:closeTalk}]);break;
case 'aid':state.energy=Math.min(100,state.energy+20);say('急救箱','你在救援人員協助下休息並補充保暖物資，回復 20 體力。');choices([{text:'回到救援站',action:closeTalk}]);hud();break;
case 'report':say('結案紀錄','請向江岑隊長回報，確認所有人安全後完成冒險。');choices([{text:'回到探索',action:closeTalk}]);break;
}}
function skill(){if(!state||dialogueOpen||screen!=='game')return;const c=D.characters.find(x=>x.id===state.character);const result=E.useSkill(state,performance.now());if(!result)return;say(c.name+' · '+c.skill,result,'skill-'+c.id,c.sprite);choices([{text:'帶著提示繼續探索',action:closeTalk}]);hud();}
function drawSprite(index,x,y,size=108,face=1,bob=0){ctx.fillStyle='#051a2966';ctx.beginPath();ctx.ellipse(x,y+4,size*.24,7,0,0,Math.PI*2);ctx.fill();const im=images.sprites;if(!im)return;const sw=im.naturalWidth/5,sh=im.naturalHeight/4;ctx.save();ctx.translate(x,y+bob);ctx.scale(face,1);ctx.drawImage(im,index%5*sw,Math.floor(index/5)*sh,sw,sh,-size/2,-size+8,size,size);ctx.restore();}
function drawWalking(index,x,y,face,time){const im=images.walk;if(!im){drawSprite(index,x,y,118,face);return;}const frame=Math.floor(time/130)%4,sw=im.naturalWidth/10,sh=im.naturalHeight/4,size=118,w=size*sw/sh;ctx.fillStyle='#051a2966';ctx.beginPath();ctx.ellipse(x,y+4,27,7,0,0,Math.PI*2);ctx.fill();ctx.save();ctx.translate(x,y);ctx.scale(face,1);ctx.drawImage(im,index*sw,frame*sh,sw,sh,-w/2,-size+8,w,size);ctx.restore();}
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
$('depart').onclick=()=>{if(!selected||syncBusy||cloudSave.busy||!prepareNewRun())return;state=E.create($('name').value,selected,performance.now());state.runId=window.crypto?.randomUUID?crypto.randomUUID():'run-'+Date.now()+'-'+Math.random().toString(36).slice(2);enterScene('school');checkpoint();};
$('back').onclick=()=>show('home');$('again').onclick=()=>{checkpoint();sound.stopVoice();sound.setTrack('school');state=null;show('home');};
function restart(){if(screen!=='game'){sound.stopVoice();show('home');return;}openModal('重新開始','<p>目前冒險與計時會清除，已儲存的排行榜紀錄會保留。</p><button id="confirm-restart" class="primary">確認重新開始</button>');$('confirm-restart').onclick=()=>{checkpoint();$('modal').close();state=null;sound.stopVoice();sound.setTrack('school');show('home');};}
$('brand').onclick=e=>{e.preventDefault();restart();};$('restart').onclick=restart;$('interact').onclick=()=>interact();$('skill').onclick=skill;$('replay').onclick=()=>sound.replay();
$('music').onclick=()=>{const on=sound.toggleMusic();$('music').textContent=on?'♫ 音樂開':'♫ 音樂靜音';$('music').setAttribute('aria-pressed',String(on));};$('voice').onclick=()=>{const on=sound.toggleVoice();$('voice').textContent=on?'配音開':'配音靜音';$('voice').setAttribute('aria-pressed',String(on));};
document.addEventListener('keydown',e=>{if(screen!=='game'||$('modal').open||/INPUT|TEXTAREA/.test(e.target.tagName))return;const k=({KeyW:'w',KeyA:'a',KeyS:'s',KeyD:'d',KeyE:'e',Space:' '})[e.code]||e.key.toLowerCase();if(['arrowup','arrowdown','arrowleft','arrowright','w','a','s','d','e',' '].includes(k)){e.preventDefault();if(k==='e'&&!e.repeat)interact();else if(k===' '&&!e.repeat)skill();else if(!dialogueOpen)keys.add(k);}});document.addEventListener('keyup',e=>keys.delete(({KeyW:'w',KeyA:'a',KeyS:'s',KeyD:'d',KeyE:'e',Space:' '})[e.code]||e.key.toLowerCase()));window.addEventListener('blur',()=>keys.clear());
for(const b of document.querySelectorAll('[data-move]')){const k={up:'w',left:'a',down:'s',right:'d'}[b.dataset.move];b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);if(!dialogueOpen)keys.add(k);};b.onpointerup=b.onpointercancel=()=>keys.delete(k);b.onlostpointercapture=()=>keys.delete(k);}
$('world').onpointerdown=e=>{if(screen!=='game'||dialogueOpen||$('modal').open)return;e.preventDefault();$('world').focus({preventScroll:true});const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*960,y=(e.clientY-r.top)/r.height*540;const n=getEntities().filter(n=>Math.abs(n.x-x)<(n.type==='object'?propSpecs[n.art][1]*.43:45)&&y>=n.y-(n.type==='object'?propSpecs[n.art][1]:110)&&y<=n.y+20).sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y))[0];if(n&&Math.hypot(player.x-n.x,player.y-n.y)<85){interact(n);return;}autoEntity=n||null;path=routeTo(n?n.x:x,n?n.y:Math.max(300,Math.min(500,y)));};
function openModal(title,html){keys.clear();path=[];autoEntity=null;$('modal-title').textContent=title;$('modal-body').innerHTML=html;$('modal').classList.toggle('rank-dialog',title==='山海通關排行榜');if(!$('modal').open)$('modal').showModal();}
$('close-modal').onclick=()=>$('modal').close();
$('help').onclick=()=>{openModal('冒險操作手冊','<div class="help-grid"><div><h3>探索與操作</h3><ul><li>WASD / 方向鍵：持續按住移動。</li><li>E / 地圖下方「互動」：靠近人物或實體物件後使用。</li><li>空白鍵 / 技能按鈕：本場景使用一次角色技能。</li><li>滑鼠 / 觸控：點地面自動走路；點人物或物件會走近並互動。</li><li>手機可按住地圖下方方向鍵。</li><li>對話時暫停移動，按行動選項繼續。</li></ul><h3>聲音與配音</h3><p>按「選擇同行角色」解鎖聲音。上方可獨立靜音音樂與配音。角色、NPC、旁白使用隨附的繁體中文合成語音，按「重播」可再聽一次。配音時音樂自動降低。</p><div class="settings"><label>音樂音量 <input id="bgm-volume" aria-label="音樂音量" type="range" min="0" max="1" step=".05" value="'+sound.volume+'"></label><label>配音音量 <input id="voice-volume" aria-label="配音音量" type="range" min="0" max="1" step=".05" value="'+sound.voiceVolume+'"></label><button id="test-audio">播放音樂／配音測試</button></div></div><div><h3>主線與結局</h3><details><summary>推理方法</summary><p>把物件記錄與目擊者說法放在一起：先查時間與來源，再提出假設，最後選出能同時支持假設的證據。選錯時可回到筆記查證；資訊不足仍可先通報。</p></details><h3>NPC 風險推理挑戰</h3><p>10 位 NPC 都有根據證詞設計的自然或人為風險題。NPC 證詞提高了時間差、證據可靠度及混淆概念的辨識難度。先閱讀人物說法，再選出合理推論。答對才解鎖 NPC 的完整提示與證詞；答錯會明確說出遺漏的證據與風險後果，扣除 10 點體力，可以重新查證再挑戰。答對過的 NPC 可再次查看提示，不會重複扣分。</p><p>主線還有三段『物件觀察＋證據假設』推理，需先取得相關 NPC 的正確證詞，兩者成立才能採集線索。NPC 題目與主線推理分開記錄；排行榜推理正確度目前以三段主線首次提交的結果計算，不會因 NPC 題目答對而直接加分。另新增六個「風險事件關卡」：校園地震、實驗室火警、施工圍籬、山稜雷雨、溪水暴漲及漲潮海蝕洞。每個事件分兩階段，每階段需要從五個選項中複選所有必要的安全行動／條件，不能選到迷思；漏選或誤選均扣10體力，並從該事件第一階段重新挑戰；兩階段完成才算平安脫離。事件可先安全退出、補足觀察後再挑戰。遇到真實危險應先求援撤離，無須為遊戲分數冒險。</p><h3>計時與排行榜</h3><p>進入校園開始計時，包含閱讀、教學、背景分頁時間，到結局停止。成功、普通及失敗／中止分榜，各自先比較三段主線首次推理正確度，再比較線索數，兩者同分才看時間。失敗／中止榜為安全教育反思紀錄，不與成功通關名次混合。到達結局即自動保存；共用榜失敗可重新送出。本機榜只在這個瀏覽器；Supabase 可連線時可用共用榜。</p><h3>探索建議</h3><p>觀察物件、找人交談，也可以自行嘗試不同選擇。想要幫助時再展開任務欄的提示；結局會回顧這次旅程的安全知識。</p></div></div>');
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
   old:accurate<0,perfect:isPerfectRank(r),failure
  };
 });
 const badge=r=>r.perfect?'<span class="perfect-rank-badge" aria-label="隱藏完美結局：山海守望者"><span aria-hidden="true">✦</span> <span>隱藏完美結局</span></span>':r.failure?'<span class="failed-rank-badge">'+esc(r.failure)+'</span>':'';
 const timeLabel='僅同正確度、同線索數時才比較時間';
 const table='<table class="rank-desktop"><caption class="fine">先比較首次推理正確度，再比較線索採集率；'+timeLabel+'。每榜前15名。</caption><thead><tr><th scope="col">名次</th><th scope="col">旅人／成就</th><th scope="col">推理正確度</th><th scope="col">線索採集</th><th scope="col">時間</th><th scope="col">角色</th></tr></thead><tbody>'+entries.map(r=>'<tr class="'+(r.perfect?'perfect-rank-row':'')+'"><td>'+String(r.place).padStart(2,'0')+'</td><td>'+r.name+badge(r)+'</td><td class="'+(r.old?'rank-unknown':'rank-accuracy')+'">'+r.accuracy+'</td><td>'+r.completion+'（'+r.clues+'）</td><td>'+r.time+'</td><td>'+r.character+'</td></tr>').join('')+'</tbody></table>';
 const cards='<div class="rank-mobile" role="list" aria-label="手機版排行榜">'+entries.map(r=>'<article class="rank-card '+(r.perfect?'perfect-rank-row':'')+'" role="listitem"><div class="rank-card-top"><span class="rank-place" aria-label="第'+r.place+'名">#'+r.place+'</span><strong class="rank-player">'+r.name+badge(r)+'</strong></div><div class="rank-card-metrics"><div><small>推理正確度</small><strong class="'+(r.old?'rank-unknown':'rank-accuracy')+'">'+r.accuracy+'</strong></div><div><small>線索採集</small><strong>'+r.completion+'（'+r.clues+'）</strong></div></div><div class="rank-card-meta"><span>角色：'+r.character+'</span><span>時間：'+r.time+'（同分參考）</span><span>日期：'+r.date+'</span></div></article>').join('')+'</div>';
 return table+cards;
}
function perfectLegend(){return '<p class="perfect-rank-legend"><span aria-hidden="true">✦</span> 金色名次卡與「隱藏完美結局」徽章代表達成山海守望者（上方符號僅為標示範例）。100%線索不等於完美結局，還須完成七位NPC證詞、零錯誤推理與體力條件。推理正確度以三場首次提交是否成功計算。舊版本成績未保存完美識別碼，無法事後自動判定。</p>';}
function perfectRules(){
 return '<details class="perfect-rules"><summary>✦ 隱藏完美結局｜解鎖條件（難度提升）</summary><div class="perfect-rules-content"><p>達成「月潮之光・山海守望者」必須同時完成：</p><ol><li>校園、霧林、海岸三處物件都完成觀察，取得全部3條線索。</li><li>三場推理的「假設＋佐證」都在第一次提交時答對，不能重試。</li><li>找到並聽取7位NPC的證詞：林若棠、陳守安、林澄、羅景川、梅知夏、吳海岳、安予晴。</li><li>使用無線電通報專業救援、撤離至救援站時，仍保留至少65點體力。</li><li>拒絕闖越封鎖與獨自涉險，最後由專業隊伍完成救援。</li></ol><p>完美結局列入「成功結局」排行榜，以金色✦標記；排名先比較推理正確度，再比較線索數，時間只作同分依據。舊紀錄未儲存完美標記者，無法追溯辨認。</p><p>現實中若遇危險，應立即撤離與求援，不要為追求遊戲成就延誤救援。</p></div></details>';
}
async function ranks(){const token=++rankToken,source=rankSource,type=rankType;openModal('山海通關排行榜','<div class="rank-tabs"><button id="local-tab" aria-pressed="'+(source==='local')+'">本機榜</button><button id="cloud-tab" aria-pressed="'+(source==='cloud')+'">共用榜</button><button id="type-tab">'+(type==='good'?'成功結局':type==='normal'?'普通結局':'失敗／中止')+' ▾</button><button id="failed-tab" aria-pressed="'+(type==='failed')+'">⚠ 失敗／中止榜</button><button id="refresh-ranks">重新整理</button><button id="rank-view-toggle" aria-pressed="false">切換手機卡片</button></div><p id="rank-status" class="rank-status" role="status">讀取中…</p><div id="rank-table" class="table-wrap" tabindex="0" role="region" aria-label="排行榜名次"></div>' + (type==='good'?perfectLegend()+perfectRules():type==='failed'?'<p class="failed-rank-legend">本榜記錄冒險中的危險選擇與中止，不表示玩家在現實中死亡。失敗紀錄用於課堂反思，不與成功榜混合排名。</p>':'') + '<p class="fine">排名原則：① 三關首次推理正確度 ② 線索蒐集數 ③ 同分才比較時間。成功、隱藏完美、普通、失敗／中止結局皆適用；舊版未記錄正確度的成績排在新制可驗證成績之後。</p><button id="retry-pending" class="hidden">重新送出待傳成績</button>');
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
try{const rows=await board.list(source,type);if(!active())return;$('rank-status').textContent=source==='cloud'?'Supabase 共用榜 · 每榜僅保留前15名':'本機榜 · 僅此瀏覽器，每榜最多15筆'+(board.storageOK?'':' · 儲存空間不可用，僅暫存於本次頁面');$('rank-table').innerHTML=rankTable(rows);}catch(e){if(!active())return;const rows=await board.list('local',type);if(!active())return;$('rank-status').textContent=e.message+'。以下顯示本機備援榜，並非共用排名；可重新整理再試。';$('rank-table').innerHTML=rankTable(rows);}}
if(!$('modal').dataset.rankCloseHook){$('modal').addEventListener('close',()=>{rankToken++;});$('modal').dataset.rankCloseHook='1';}
$('rank').onclick=ranks;
async function persistScore(runState){if(!runState||runState.saved||runState.saving||!['perfect','good','normal','bad','stop'].includes(runState.ending))return;runState.saving=true;runState.scoreRecord=runState.scoreRecord||E.score(runState);if(state===runState){$('submit-score').disabled=true;$('save-status').textContent='正在保存成績…';}
try{const source=await board.save(runState.scoreRecord);runState.saved=true;if(state!==runState)return;$('submit-score').textContent='成績已處理';$('save-status').textContent=source==='cloud'?(runState.ending==='perfect'?'✦ 隱藏完美結局已記錄！成功榜顯示金色徽章。':['bad','stop'].includes(runState.ending)?'冒險失敗／中止紀錄已登錄共用榜；可到排行榜查看風險反思。':'成績已進入共用排行榜；每榜保留前15名。'):source==='cloud-outside'?'已送出；未進共用榜前15名，不保留於共用資料庫。':source==='local'?(runState.ending==='perfect'?'✦ 隱藏完美結局已儲存在本機榜，開啟成功榜即可看到金色徽章。':['bad','stop'].includes(runState.ending)?'冒險失敗／中止紀錄已保存至本機榜。':'成績已自動保存在本機榜。'):source==='local-outside'?'未進本機榜前15名，這筆成績不會保留。':'儲存空間受限，成績僅暫存此頁，關閉後不保留。';}catch(e){if(state!==runState)return;$('save-status').textContent=e.message;$('submit-score').disabled=false;$('submit-score').textContent='重新送出共用排行榜';}finally{runState.saving=false;}}
$('submit-score').onclick=()=>persistScore(state);

// 手機與電腦使用相同狀態、入口、存檔格式；不以暱稱作為玩家身分。
const cloudSave=new GameSave.Cloud(window.SHANHAI_CONFIG);
let endingHistory=[],syncBusy=true,lastCloudAt=0,lastLocalSignature='',lastCloudSignature='';
const syncStatus=text=>{$('sync-status').textContent=text;};
const ownerKey=()=> 'shanhai-progress-v1-'+(cloudSave.session?.user.id||'guest');
function currentPayload(){return state?GameSave.snapshot(state,player,performance.now(),endingHistory):null;}
function checkpoint(){
 if(!state||syncBusy)return null;
 try{const payload=currentPayload();endingHistory=payload.history;
  sessionStorage.setItem(ownerKey(),JSON.stringify(payload));
  lastLocalSignature=JSON.stringify(payload.state);
  return payload;
 }catch(e){syncStatus('本分頁暫存失敗：'+e.message+'。請手動儲存雲端。');return null;}
}
function applyProgress(payload){
 const restored=GameSave.restore(payload,performance.now());
 state=restored.state;endingHistory=restored.history;
 sound.stopVoice();keys.clear();path=[];autoEntity=null;
 if(state.ending){finish(state.ending,true);}else{
  enterScene(state.scene);player=restored.position;
  if(state.activeRiskEvent&&!state.riskEventCleared.includes(state.activeRiskEvent))riskEventSelect(state.activeRiskEvent);
 }
 hud();lastCloudSignature=JSON.stringify(payload.state);
}
function clearPlayer(){state=null;endingHistory=[];keys.clear();path=[];autoEntity=null;sound.stopVoice();show('home');lastCloudSignature='';lastLocalSignature='';}
async function saveCloud(manual=false){
 if(syncBusy||cloudSave.busy)return;
 const p=checkpoint();if(!p){if(manual)syncStatus('請先開始或載入冒險，再儲存。');return;}
 if(!cloudSave.session){if(manual)syncStatus('已暫存於本分頁；跨裝置請先登入自己的帳號。');return;}
 if(!manual&&lastCloudSignature===JSON.stringify(p.state))return;
 if(cloudSave.blocked||cloudSave.revision===null){if(manual)syncStatus('請先讀取雲端，確認最新進度；本分頁備援仍保留。');return;}
 try{syncStatus('正在儲存雲端…');await cloudSave.save(p);lastCloudAt=Date.now();lastCloudSignature=JSON.stringify(p.state);syncStatus('雲端已儲存 · '+new Date().toLocaleTimeString('zh-TW')+' · 換裝置前請手動儲存');}
 catch(e){syncStatus(e.message+' 本分頁備援仍保留；暫停自動上傳，請先讀取雲端。');}
}
async function readCloud(){
 if(syncBusy||cloudSave.busy)return;
 if(state&&!confirm('讀取雲端將取代畫面上的進度。本分頁備援可在存檔面板恢復。要繼續嗎？'))return;
 const beforeRead=checkpoint();if(beforeRead)try{sessionStorage.setItem(ownerKey()+'-backup',JSON.stringify(beforeRead));}catch{}syncBusy=true;
 try{const row=await cloudSave.load();if(row){applyProgress(row.payload);syncStatus('已載入雲端版本 '+row.revision+'。');}
  else {clearPlayer();syncStatus('此帳號尚無雲端存檔，可以開始新冒險，或恢復本分頁備援後手動儲存。');}
  $('modal').close();
 }catch(e){cloudSave.blocked=true;syncStatus(e.message+'；保留目前進度。');}finally{syncBusy=false;}
}
function prepareNewRun(){
 if(cloudSave.session&&(cloudSave.blocked||cloudSave.revision===null)){syncStatus('開始前請先讀取雲端，避免覆蓋舊裝置進度。');saveMenu();return false;}
 return !cloudSave.session||cloudSave.revision===0||confirm('新冒險會成為這個帳號的目前進度；已載入的最近50次結局紀錄會保留。確定開始？');
}
function saveMenu(){
 const user=cloudSave.session?.user;
 openModal('跨裝置存檔','<p>手機與電腦請使用相同網址、同一個帳號。暱稱相同不會共用進度；每位學生請使用自己的帳號。</p>'+
  (user?'<p>目前帳號：<strong>'+esc(user.email||user.id)+'</strong></p><div class="save-actions"><button id="manual-save" class="primary">手動儲存雲端</button><button id="manual-load">讀取雲端</button><button id="logout-save">登出／換學生</button></div>':
  '<form id="save-login"><label for="save-email">電子郵件</label><input id="save-email" type="email" autocomplete="username" required><label for="save-password">密碼（至少8字元）</label><input id="save-password" type="password" minlength="8" autocomplete="current-password" required><div class="save-actions"><button class="primary">登入並讀取雲端</button><button type="button" id="save-signup">註冊個人帳號</button></div></form><p class="fine">註冊若需信箱驗證，請完成驗證再登入。教師也可預先建立學生專用帳號。登入會切換為該帳號的進度，訪客暫存另外保留。</p>')+
  (endingHistory.length?'<details><summary>最近結局紀錄（最多50次）</summary><ol>'+endingHistory.slice().reverse().map(r=>'<li>'+esc(D.endings[r.ending].title)+' · '+E.format(r.elapsedMs)+'</li>').join('')+'</ol></details>':'')+'<div class="save-actions"><button id="save-local">暫存本分頁</button><button id="load-local">恢復本分頁備援</button></div><p id="save-panel-status" role="status"></p><p class="fine">遊戲中每3秒暫存本分頁；每30秒及關鍵選擇後適當儲存雲端。斷線或版本衝突時會保留備援並停止上傳。關閉分頁後暫存可能消失，換裝置前請手動儲存雲端。讀檔不計入關閉遊戲期間；遊戲開啟時包含閱讀及背景時間。</p>');
 const report=msg=>{syncStatus(msg);if($('save-panel-status'))$('save-panel-status').textContent=msg;};
 async function auth(signup){
  if(syncBusy||cloudSave.busy)return;const form=$('save-login');if(!form.reportValidity())return;
  checkpoint();syncBusy=true;for(const b of form.querySelectorAll('button'))b.disabled=true;
  try{const ok=await cloudSave.authenticate($('save-email').value.trim(),$('save-password').value,signup);$('save-password').value='';
   if(!ok){report('註冊已送出，請完成信箱驗證後登入。');return;}
   clearPlayer();report('已登入，正在讀取此帳號的雲端進度…');
   const row=await cloudSave.load();if(row)applyProgress(row.payload);
   report(row?'已載入雲端版本 '+row.revision:'此帳號尚無存檔，可以開始新冒險。');$('modal').close();
  }catch(e){report(e.message+'；若已登入，請重新開啟存檔面板讀取雲端。');}
  finally{syncBusy=false;for(const b of form.querySelectorAll('button'))b.disabled=false;}
 }
 if(user){$('manual-save').onclick=async()=>{await saveCloud(true);report($('sync-status').textContent);};$('manual-load').onclick=readCloud;
  $('logout-save').onclick=async()=>{if(syncBusy||cloudSave.busy)return;checkpoint();syncBusy=true;try{await cloudSave.logout();clearPlayer();$('modal').close();report('已登出。下一位學生請登入自己的帳號。');}finally{syncBusy=false;}};
 }else{$('save-login').onsubmit=e=>{e.preventDefault();auth(false);};$('save-signup').onclick=()=>auth(true);}
 $('save-local').onclick=()=>{if(checkpoint())report('已暫存本分頁，跨裝置仍須儲存雲端。');};
 $('load-local').onclick=()=>{if(syncBusy||cloudSave.busy)return;try{const raw=sessionStorage.getItem(ownerKey()+'-backup')||sessionStorage.getItem(ownerKey());if(!raw){report('此帳號在本分頁尚無備援。');return;}if(state&&!confirm('恢復本分頁備援會取代目前畫面進度，確定繼續？'))return;const p=JSON.parse(raw);GameSave.validate(p);const verified=cloudSave.revision!==null&&!cloudSave.blocked;if(verified&&!confirm('已確認雲端版本。要以這份備援接續，並允許下一次儲存取代剛讀取的雲端版本嗎？'))return;applyProgress(p);cloudSave.blocked=!verified;$('modal').close();report(verified?'已恢復備援，可手動儲存雲端。':'已恢復備援；請先讀取雲端，再從面板選擇恢復備援以接續。');}catch(e){report('無法讀取備援：'+e.message);}};
}
$('save-menu').onclick=saveMenu;
document.addEventListener('click',e=>{
 if((syncBusy||cloudSave.busy)&&e.target.closest('nav,#brand,#restart,#again,#back,#close-modal,#manual-load,#logout-save,#load-local,#save-login')){e.preventDefault();e.stopImmediatePropagation();}
},true);
$('modal').addEventListener('cancel',e=>{if(syncBusy||cloudSave.busy)e.preventDefault();});
const closeModal=$('close-modal').onclick;$('close-modal').onclick=()=>{if(!syncBusy&&!cloudSave.busy)closeModal();};
// 按鈕處理完成後擷取狀態，避免在 E.* 尚未完成時寫入半成品。
document.addEventListener('click',e=>{if(e.target.closest('#choices,#skill,#interact'))setTimeout(()=>{checkpoint();if(Date.now()-lastCloudAt>=30000)saveCloud();},0);});
setInterval(()=>checkpoint(),3000);
setInterval(()=>{if(state&&cloudSave.session&&!cloudSave.blocked)saveCloud();},30000);
document.addEventListener('visibilitychange',()=>{if(document.hidden){checkpoint();if(Date.now()-lastCloudAt>=30000)saveCloud();}});
window.addEventListener('pagehide',()=>checkpoint());
window.addEventListener('online',()=>{if(cloudSave.session)syncStatus('網路已恢復，請先讀取雲端確認最新進度，再繼續。');cloudSave.blocked=true;});
cloudSave.resume().then(session=>{if(session)syncStatus('已恢復登入 · 請從「存檔／登入」讀取雲端，或恢復本分頁備援。');}).finally(()=>{syncBusy=false;});

