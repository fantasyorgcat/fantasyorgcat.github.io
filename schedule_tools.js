/* NBA event dates and explicitly verified fantasy calendars are separate data. */
(function(){
 'use strict';
 const byId=id=>document.getElementById(id),DAY=86400000,excluded=new Set(['cancelled','postponed','suspended']);
 const statusLabels={scheduled:'未開賽',in_progress:'進行中',final:'已完賽',postponed:'延賽',cancelled:'取消',suspended:'暫停',delayed:'延遲',unknown:'狀態待確認'};
 let customPeriod=null,platformKey='YAHOO',platformAnchor=null;
 // These caches share the immutable snapshot lifetime; no persistent data or roster writes.
 const periodEvents=new Map(),tableSchedules=new WeakMap(),daily=new Map();
 const pendingEvents=scheduleEvents.filter(e=>!e.date_et||excluded.has(e.status));
 for(const e of scheduleEvents)if(e.date_et&&e.season_type===2&&eligible(e))daily.set(e.date_et,(daily.get(e.date_et)||0)+1);
 window.scheduleForTable=table=>tableSchedules.get(table);
 let insightSignature='';
 function parseDate(value){const stamp=Date.parse(value+'T12:00:00Z');return Number.isFinite(stamp)&&new Date(stamp).toISOString().slice(0,10)===value?stamp:null;}
 function dates(start,end){const out=[];for(let stamp=parseDate(start);stamp<=parseDate(end);stamp+=DAY)out.push(new Date(stamp).toISOString().slice(0,10));return out;}
 function selectedPeriod(){
  if(activeWeek==='WCustom')return customPeriod;
  return quickPeriods[activeWeek];
 }
 function updatePeriodControls(){
  const period=selectedPeriod();
  for(const button of document.querySelectorAll('[data-platform]')){
   const selected=period&&period.platform===button.dataset.platform;
   button.classList.toggle('active',!!selected);button.setAttribute('aria-pressed',String(!!selected));
  }
  byId('season-week').value=period&&period.platform?String(appliedSeasonWeek):'';
  byId('season-week').classList.toggle('active',!!(period&&period.platform));
  byId('apply-custom-period').classList.toggle('active',!!(period&&period.kind==='custom'));
  const note=period&&period.platform?platformPeriods[period.platform].note:period?'美東 '+period.start+'–'+period.end+' · '+(period.kind==='custom'?'自訂期間':'近期快捷'):'';
  byId('platform-note').textContent=note+(platformPeriods.ESPN.available?'':' ESPN fantasy 週表待核。');
 }
 function fillWeekOptions(){
  const select=byId('season-week'),group=platformPeriods[platformKey];select.replaceChildren(new Option('選擇週次',''));
  group.periods.forEach((period,index)=>select.add(new Option(period.label,String(index))));select.disabled=!group.available;
 }
 function indexForDate(periods,anchor){
  const containing=periods.findIndex(p=>p.start<=anchor&&anchor<=p.end);
  if(containing>=0)return containing;
  const next=periods.findIndex(p=>p.start>=anchor);return next>=0?next:periods.length-1;
 }
 function easternToday(){
  const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const value=type=>parts.find(p=>p.type===type).value;return value('year')+'-'+value('month')+'-'+value('day');
 }
 function selectPlatform(key){
  const group=platformPeriods[key];if(!group||!group.available)return;
  const period=selectedPeriod(),anchor=platformAnchor||(period?period.start:easternToday());
  platformKey=key;fillWeekOptions();window.selectPlatformWeek(String(indexForDate(group.periods,anchor)),anchor);
 }
 window.clearPlatformSelection=function(){appliedSeasonWeek=null;const period=selectedPeriod();platformAnchor=period?period.start:null;updatePeriodControls();};
 window.selectPlatformWeek=function(value,anchor){
  if(value===''){byId('season-week').value=appliedSeasonWeek===null?'':String(appliedSeasonWeek);return;}
  if(!/^\d+$/.test(value))return;
  const index=Number(value),period=platformPeriods[platformKey].periods[index];if(!period)return;
  appliedSeasonWeek=index;platformAnchor=anchor||period.start;renderPeriod(period);
 };
 function selectedEvents(period){
  const key=period.start+'|'+period.end;
  if(!periodEvents.has(key)){
   if(periodEvents.size>=16)periodEvents.delete(periodEvents.keys().next().value);
   periodEvents.set(key,scheduleEvents.filter(e=>e.season_type===2&&e.date_et&&e.date_et>=period.start&&e.date_et<=period.end));
  }
  return periodEvents.get(key);
 }
 function eligible(e){return !excluded.has(e.status);}
 function remaining(e,now){return e.status==='scheduled'&&e.time_confirmed&&Date.parse(e.tipoff_utc)>now;}
 function summary(period,now){
  const selected=selectedEvents(period),teams=new Map();
  for(const e of selected)for(const team of [e.home,e.away]){
   if(!team)continue;
   const row=teams.get(team)||{team,games:0,remaining:0,pending:0,dates:[],light:0};
   if(eligible(e))row.games++;
   if(remaining(e,now)){row.remaining++;row.dates.push(e.date_et);if(daily.get(e.date_et)<=5)row.light++;}
   if(e.status==='unknown'||['postponed','suspended','delayed'].includes(e.status)||e.status==='scheduled'&&(!e.time_confirmed||Date.parse(e.tipoff_utc)<=now))row.pending++;
   teams.set(team,row);
  }
  for(const row of teams.values()){const days=new Set(row.dates);row.b2b=row.dates.filter(d=>days.has(new Date(parseDate(d)+DAY).toISOString().slice(0,10))).length;}
  return {selected,daily,teams};
 }
 function renderInsights(){
  const period=selectedPeriod();if(!period||!byId('schedule-insights'))return;
  const now=Date.now(),signature=[period.start,period.end,period.label,teamSelection[activeWeek]||'',Math.floor(now/60000),window.SiteUI?.language,window.SiteUI?.timezone].join('|');
  if(signature===insightSignature)return;insightSignature=signature;
  const result=summary(period,now),box=byId('schedule-insights');box.replaceChildren();
  byId('schedule-period-context').textContent='美東 '+period.start+'–'+period.end+'（含迄日） · '+(period.platform?period.label:period.kind==='custom'?'自訂計分期間':'網站近期期間')+' · 剩餘場次截止 '+new Date(now).toISOString().slice(0,16).replace('T',' ')+' UTC';
  const table=document.createElement('table'),head=table.createTHead().insertRow();
  for(const label of ['球隊','期間排程','尚未開賽','剩餘 B2B 組','剩餘低比賽日','待確認']){const th=document.createElement('th');th.textContent=label;head.appendChild(th);}
  const body=table.createTBody(),chosen=teamSelection[activeWeek];
  const rows=Array.from(result.teams.values()).filter(r=>!chosen||r.team===chosen).sort((a,b)=>b.remaining-a.remaining||b.light-a.light||a.team.localeCompare(b.team));
  for(const data of rows){const tr=body.insertRow();tr.dataset.team=data.team;for(const value of [data.team,data.games,data.remaining,data.b2b,data.light,data.pending])tr.insertCell().textContent=String(value);}
  if(!rows.length){const td=body.insertRow().insertCell();td.colSpan=6;td.textContent='這個期間沒有已公布日期的球隊賽程。';}box.appendChild(table);
  const pending=pendingEvents,pendingBox=byId('schedule-pending');pendingBox.replaceChildren();
  if(pending.length){const p=document.createElement('p');p.textContent='當季待定／延賽／取消／暫停：'+pending.length+' 場，未計入尚未開賽。未公布的 NBA Cup 賽事不補造。';pendingBox.appendChild(p);const list=document.createElement('ul');for(const e of pending.slice(0,10)){const li=document.createElement('li');li.textContent=e.away+' @ '+e.home+' · '+(e.date_et||'日期待定')+' · '+statusLabels[e.status];list.appendChild(li);}pendingBox.appendChild(list);}
  const age=(now-Date.parse(scheduleGeneratedAt.replace(' UTC',':00Z').replace(' ','T')))/DAY;
  byId('schedule-freshness').textContent='資料快照：'+scheduleGeneratedAt+(age>2?' · 已超過 48 小時；狀態與改期可能已變更。':' · 賽事狀態以快照為準，非即時比分。');
 }
 function applyCustom(){
  const start=byId('period-start').value,end=byId('period-end').value,a=parseDate(start),b=parseDate(end),error=byId('period-error');
  if(a===null||b===null||b<a||(b-a)/DAY>=31){error.hidden=false;error.textContent='請輸入有效起訖日期，迄日不得早於起日，期間需為 1–31 天。';return;}
  error.hidden=true;appliedSeasonWeek=null;platformAnchor=start;renderPeriod({start,end,label:'自訂期間 · '+start+'–'+end,kind:'custom'});
 }
 function renderPeriod(period,targetKey='WCustom'){
  window.activeScheduleLabel=period.label;
  if(byId('hero-period-range'))byId('hero-period-range').textContent=period.start+' — '+period.end;
  if(targetKey==='WCustom')customPeriod=period;
  byId('period-start').value=period.start;byId('period-end').value=period.end;byId('period-error').hidden=true;
  const {start,end}=period;
  const events=selectedEvents(period),dayList=window.SiteUI?SiteUI.periodDays(start,end):dates(start,end),byTeam=new Map();
  for(const e of events)for(const side of ['home','away']){
   const team=e[side];if(!team)continue;
   const row=byTeam.get(team)||{games:0,days:dayList.map(()=> '')};
   if(eligible(e))row.games++;
   const day=window.SiteUI?SiteUI.eventDay(e):e.date_et,i=dayList.indexOf(day);if(i>=0)row.days[i]+=e[side+'_html'];byTeam.set(team,row);
  }
  // Shifting a New York scoring week into another time zone adds one local day
  // at an edge that never has a game (e.g. Taipei Monday). Drop that empty day
  // so a seven-day week stays seven columns.
  if(dayList.length>dates(start,end).length&&byTeam.size){
   const used=i=>Array.from(byTeam.values()).some(r=>r.days[i]),drop=!used(0)?0:!used(dayList.length-1)?dayList.length-1:-1;
   if(drop>=0){dayList.splice(drop,1);for(const r of byTeam.values())r.days.splice(drop,1);}
  }
  const sourceKey=activeWeek,old=tables[targetKey],source=tables[sourceKey];
  const state=viewState[sourceKey]||viewState[targetKey]||{period:playerToolsMeta.defaultPeriod,mode:'avg'},search=source?source.search():'',chosen=teamSelection[sourceKey];
  const pageLength=source?source.page.len():25;
  viewState[targetKey]={...state};if(chosen)teamSelection[targetKey]=chosen;else delete teamSelection[targetKey];
  function headerKey(h){if(h.dataset.dtColumn==='0')return 'player';if(h.dataset.dtColumn==='2')return 'games';return h.textContent+'|'+h.className.split(' ').filter(c=>c.startsWith('stat-')||c.startsWith('rank-')).join(' ');}
  let order=source?source.order().map(([i,direction])=>({key:headerKey(source.column(i).header()),direction})):null;
  if(old){old.destroy(true);delete tables[targetKey];}
  const section=customPlayerTemplate.cloneNode(true),sourceDays=section.querySelectorAll('th[data-schedule-day]').length;
  for(const node of section.querySelectorAll('[id],[onclick]')){
   if(node.id)node.id=node.id.replace('W1',targetKey);
   if(node.hasAttribute('onclick'))node.setAttribute('onclick',node.getAttribute('onclick').replaceAll('W1',targetKey));
  }
  const playerTable=section.querySelector('table'),headers=playerTable.tHead.rows[0];
  for(let i=0;i<sourceDays;i++)headers.deleteCell(3);
  dayList.forEach((date,i)=>{const th=document.createElement('th');th.dataset.scheduleDay=String(i);th.textContent=date;headers.insertBefore(th,headers.cells[3+i]);});
  const fixtures=new Map(Array.from(byTeam,([team,data])=>[team,[data.games,...data.days]]));
  for(const p of Object.values(playerCatalog))if(!fixtures.has(p.team))fixtures.set(p.team,[0,...dayList.map(()=> '')]);
  playerTable._fixtures=fixtures;tableSchedules.set(playerTable,fixtures);
  const content=targetKey==='WCustom'?byId('custom-period-content'):byId('Week'+targetKey.slice(1));content.replaceChildren();
  const teamSection=document.createElement('section');teamSection.className='team-section';const title=document.createElement('h3');title.textContent='球隊賽程 · '+period.label;teamSection.appendChild(title);
  const scroll=document.createElement('div');scroll.className='schedule-scroll';const teamTable=document.createElement('table');teamTable.id='teamTable'+targetKey;const head=teamTable.createTHead().insertRow();
  for(const label of ['Team','Games',...dayList]){const th=document.createElement('th');th.textContent=label;head.appendChild(th);}
  const tbody=teamTable.createTBody();for(const [abbr,data] of Array.from(byTeam).sort()){
   const tr=tbody.insertRow();tr.className='team-row';tr.dataset.team=abbr;tr.onclick=()=>filterTeam(tr,abbr,targetKey);if(chosen===abbr)tr.classList.add('selected');
   tr.insertCell().textContent=abbr;tr.insertCell().textContent=String(data.games);for(const html of data.days)tr.insertCell().innerHTML=html;
  }
  if(!byTeam.size){const empty=tbody.insertRow().insertCell();empty.colSpan=dayList.length+2;empty.textContent='本期間沒有已公布日期的例行賽賽程。';}
  scroll.appendChild(teamTable);teamSection.appendChild(scroll);content.append(teamSection,section);
  window.setupTeamGamesSort(teamTable);
  if(targetKey==='WCustom')byId('custom-period-heading').textContent=period.label;
  const zoneNote=document.createElement('p');zoneNote.className='schedule-zone-note';zoneNote.textContent=window.SiteUI?SiteUI.zoneNote():'美東時間';title.after(zoneNote);
  // Show the panel before DataTables measures its scroll columns.
  openWeek({currentTarget:targetKey==='WCustom'?byId('apply-custom-period'):document.querySelector('[onclick*="Week'+targetKey.slice(1)+'"]')},targetKey==='WCustom'?'WeekCustom':'Week'+targetKey.slice(1),false);
  const table=$(playerTable).DataTable(playerTableOptions(playerTable,targetKey,pageLength));tables[targetKey]=table;table.column(1).visible(false,false);table.on('draw',()=>updateSelection(targetKey));
  switchStats(state.period==='ls'?'LS':state.period==='season'?'Season':state.period.toUpperCase(),targetKey,false);switchDisplayMode(state.mode.toUpperCase(),targetKey,false);
  if(chosen)table.column(1).search('^'+$.fn.dataTable.util.escapeRegex(chosen)+'$',true,false);
  table.search(search);
  if(order){const mapped=order.map(o=>{const index=table.columns().indexes().toArray().find(i=>headerKey(table.column(i).header())===o.key);return [index===undefined?2:index,o.direction];});table.order(mapped);}
  applyStatView(targetKey);document.dispatchEvent(new Event('active-week-changed'));
  updatePeriodControls();
 }
 $(document).ready(function(){
  byId('apply-custom-period').addEventListener('click',applyCustom);
  for(const button of document.querySelectorAll('[data-platform]'))button.addEventListener('click',()=>selectPlatform(button.dataset.platform));
  fillWeekOptions();
  if(platformPeriods.YAHOO.available){platformAnchor=easternToday();appliedSeasonWeek=indexForDate(platformPeriods.YAHOO.periods,platformAnchor);renderPeriod(platformPeriods.YAHOO.periods[appliedSeasonWeek]);}
  else renderPeriod(quickPeriods.W1,'W1');
  let rebuilding=false;
  document.addEventListener('active-week-changed',()=>{if(activeWeek!=='WCustom'&&!rebuilding){rebuilding=true;try{renderPeriod(quickPeriods[activeWeek],activeWeek);}finally{rebuilding=false;}}});
  document.addEventListener('site-preferences-changed',e=>{document.querySelectorAll('.schedule-zone-note').forEach(n=>n.textContent=SiteUI.zoneNote());if(e.detail?.timezoneChanged){rebuilding=true;try{renderPeriod(selectedPeriod(),activeWeek);}finally{rebuilding=false;}}renderInsights();});
  document.addEventListener('active-week-changed',renderInsights);document.addEventListener('team-filter-changed',renderInsights);
  setInterval(renderInsights,60000);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')renderInsights();});
  renderInsights();
 });
})();
