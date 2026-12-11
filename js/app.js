window.addEventListener('beforeunload',e=>{ if(processing||translating){ e.preventDefault(); e.returnValue=''; } });
window.addEventListener('error', e=>{ if(e.message==='Script error.')return; setStatus('❌ JS: '+e.message); });
window.addEventListener('unhandledrejection', e=>{ setStatus('❌ Async: '+((e.reason&&e.reason.message)||e.reason)); });
const $=id=>document.getElementById(id);
const screenMain=$('screen-home'), screenOcr=$('screen-ocr'), screenTrans=$('screen-trans'),
 screenSettings=$('screen-settings'), screenHistory=$('screen-history'),
 statusEl=$('status'), outTitle=$('outTitle'), outputBox=$('output'),
 pickBtn=$('pickBtn'), fileInput=$('fileInput'), fileZip=$('fileZip'), filePdf=$('filePdf'), txtInput=$('txtInput'),
 gearBtn=$('gearBtn'), backBtn=$('backBtn'), histBtn=$('histBtn'),
 progWrap=$('progWrap'), progText=$('progText'),
 queueBox=$('queueBox'), queueText=$('queueText'),
 processBtn=$('processBtn'), clearQueueBtn=$('clearQueueBtn'),
 grpGemini=$('grpGemini'), grpSumo=$('grpSumo'), grpGroq=$('grpGroq'),
 grpMistral=$('grpMistral'), grpHf=$('grpHf'), grpOR=$('grpOR'), histList=$('histList'),
 rtlOn=$('rtlOn'), rtlOff=$('rtlOff'), ocrActions=$('ocrActions'),
 legendSection=$('legendSection'), setStat=$('setStat'), netInfo=$('netInfo');
const DEFAULT_DONATE='https://trakteer.id/rigelstars/tip';
const IS_WEBVIEW=/\bwv\b/.test(navigator.userAgent)||(navigator.userAgent.includes('Android')&&!/Chrome\/[0-9]/.test(navigator.userAgent));
const TINY_PNG='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==';
const GEMINI_FALLBACK=['gemini-2.5-flash-lite','gemini-2.5-flash','gemini-2.0-flash','gemini-3.5-flash-lite'];
const ENGINE_FALLBACK={
 groq:['meta-llama/llama-4-scout-17b-128e-instruct','meta-llama/llama-4-maverick-17b-128e-instruct','meta-llama/llama-3.2-90b-vision-preview','meta-llama/llama-3.2-11b-vision-preview'],
 mistral:['pixtral-12b','pixtral-large-latest','pixtral-12b-2409'],
 hf:['Qwen/Qwen2-VL-7B-Instruct','Qwen/Qwen2.5-VL-7B-Instruct','meta-llama/Llama-3.2-11B-Vision-Instruct'],
 openrouter:['qwen/qwen2.5-vl-72b-instruct','google/gemini-2.5-flash','meta-llama/llama-3.2-11b-vision-instruct:free'],
 sumopod:['gemini/gemini-3.1-flash-lite','gemini/gemini-2.5-flash','gemini/gemini-2.5-flash-lite','openai/gpt-4o-mini']
};
const DEF={
 legend_bubble:'()', legend_box:'[]', legend_sfx:'//', legend_outside:'"',
 batch:5, rtl:false, theme:'pink', codeMode:'symbol',
 useGemini:true, useSumo:false, useGroq:false, useMistral:false, useHf:false, useOR:false,
 geminiKey:'', model:'gemini-2.5-flash', gemFailover:true,
 sumoKey:'', sumoModel:'gemini/gemini-3.1-flash-lite', sumoBase:'https://ai.sumopod.com/v1', sumoCors:false,
 groqKey:'', groqModel:'meta-llama/llama-4-scout-17b-128e-instruct',
 mistralKey:'', mistralModel:'pixtral-12b',
 hfKey:'', hfModel:'Qwen/Qwen2-VL-7B-Instruct',
 orKey:'', orModel:'qwen/qwen2.5-vl-72b-instruct',
 segOn:true, segH:3000,
 cloud:false, apiKey:'', highAcc:false, confFilter:true, hemat:true, fastMode:false,
 inc:{bubble:true, box:true, sfx:true, outside:true},
 langs:{eng:false, ind:false, jpn:false, kor:true, chi_sim:false}
};
let S=loadSettings(), results=[], cancelled=false, activeWorker=null,
 curScreen='home', pending=[], processing=false, runNotes=[], calls={},
 failedPanels=[], pickTimer=null, lastFileList=null, activeInput=null,
 translating=false, transCancel=false, tourIdx=0, revealed=[],
 netQuality='good', gemVer='v1beta', currentHistTab='ocr';
if(typeof pdfjsLib!=='undefined'){ pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'; }
const val=(id,d)=>{const el=$(id); return el&&el.value.trim()?el.value.trim():d;};
const chk=id=>{const el=$(id); return !!el&&el.checked;};
const setChk=(id,v)=>{const el=$(id); if(el)el.checked=!!v;};
const setVal=(id,v)=>{const el=$(id); if(el)el.value=v;};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function loadSettings(){
 let raw={}; try{ raw=JSON.parse(localStorage.getItem('rigelocr_v9')||'{}'); }catch(e){}
 const s=Object.assign({},DEF,raw);
 if(raw.useCode===false && !raw.codeMode) s.codeMode='none';
 if(!['symbol','none','number'].includes(s.codeMode)) s.codeMode='symbol';
 return s;
}
function persist(){ try{localStorage.setItem('rigelocr_v9',JSON.stringify(S));}catch(e){} }
function normGeminiModel(m){ m=(m||'').trim(); if(!m) return 'gemini-2.5-flash'; m=m.replace(/^models\//i,''); if(m.includes('/')) m=m.split('/').pop(); return m||'gemini-2.5-flash'; }
function setStatus(t){ if(statusEl)statusEl.textContent=t; }
function setProg(t){ if(progText)progText.textContent=t; }
function setTrStatus(t){ const a=$('trProgText'),b=$('trStatus'); if(a)a.textContent=t; if(b)b.textContent=t; }
function saySet(t){ if(setStat) setStat.textContent=t; }
function showScreen(name){
 curScreen=name;
 screenMain.hidden=name!=='home'; screenOcr.hidden=name!=='ocr'; screenTrans.hidden=name!=='trans';
 screenSettings.hidden=name!=='settings'; screenHistory.hidden=name!=='history';
 if(gearBtn)gearBtn.hidden=(name==='settings'); if(histBtn)histBtn.hidden=(name==='history'); if(backBtn)backBtn.hidden=(name==='home');
}
function goBack(){ if(curScreen==='settings'){ saveSettings(true); showScreen('ocr'); } else showScreen('home'); }
function paintEngines(){
 if(grpGemini)grpGemini.hidden=!chk('useGemini'); if(grpSumo)grpSumo.hidden=!chk('useSumo');
 if(grpGroq)grpGroq.hidden=!chk('useGroq'); if(grpMistral)grpMistral.hidden=!chk('useMistral');
 if(grpHf)grpHf.hidden=!chk('useHf'); if(grpOR)grpOR.hidden=!chk('useOR');
}
function openSettings(){
 setVal('setBubble',S.legend_bubble); setVal('setBox',S.legend_box); setVal('setSfx',S.legend_sfx); setVal('setOutside',S.legend_outside);
 setVal('setBatch',S.batch);
 setChk('useGemini',S.useGemini); setChk('useSumo',S.useSumo); setChk('useGroq',S.useGroq); setChk('useMistral',S.useMistral); setChk('useHf',S.useHf); setChk('useOR',S.useOR);
 setVal('setGeminiKey',S.geminiKey); setChk('gemFailover',S.gemFailover);
 setVal('setSumoKey',S.sumoKey); setVal('setSumoBase',S.sumoBase); setChk('sumoCors',S.sumoCors);
 setVal('setGroqKey',S.groqKey); setVal('setMistralKey',S.mistralKey); setVal('setHfKey',S.hfKey); setVal('setORKey',S.orKey);
 setChk('segOn',S.segOn); setVal('setSegH',S.segH);
 setChk('cloud',S.cloud); setChk('confFilter',S.confFilter); setChk('highAcc',S.highAcc); setChk('hemat',S.hemat); setChk('fast',S.fastMode);
 setVal('setKey',S.apiKey);
 setChk('incBubble',S.inc.bubble); setChk('incBox',S.inc.box); setChk('incSfx',S.inc.sfx); setChk('incOutside',S.inc.outside);
 setChk('langEng',S.langs.eng); setChk('langInd',S.langs.ind); setChk('langJpn',S.langs.jpn); setChk('langKor',S.langs.kor); setChk('langChi',S.langs.chi_sim);
 syncModelUI('gemini'); syncModelUI('groq'); syncModelUI('mistral'); syncModelUI('hf'); syncModelUI('or'); syncModelUI('sumo');
 syncCodeModeUI(); paintEngines(); paintRtl(); refreshOfflineStat(); saySet('');
 ensureSetupEntry();
 showScreen('settings');
}
function saveSettings(silent){
 S.useGemini=chk('useGemini'); S.useSumo=chk('useSumo'); S.useGroq=chk('useGroq'); S.useMistral=chk('useMistral'); S.useHf=chk('useHf'); S.useOR=chk('useOR');
 S.legend_bubble=val('setBubble','()'); S.legend_box=val('setBox','[]'); S.legend_sfx=val('setSfx','//'); S.legend_outside=val('setOutside','"');
 S.batch=Math.max(1,parseInt(val('setBatch','5'))||5);
 S.geminiKey=val('setGeminiKey',''); S.model=normGeminiModel(getModel('gemini')); S.gemFailover=chk('gemFailover');
 S.sumoKey=val('setSumoKey',''); S.sumoModel=getModel('sumo')||'gemini/gemini-3.1-flash-lite'; S.sumoBase=val('setSumoBase','https://ai.sumopod.com/v1'); S.sumoCors=chk('sumoCors');
 S.groqKey=val('setGroqKey',''); S.groqModel=getModel('groq')||'meta-llama/llama-4-scout-17b-128e-instruct';
 S.mistralKey=val('setMistralKey',''); S.mistralModel=getModel('mistral')||'pixtral-12b';
 S.hfKey=val('setHfKey',''); S.hfModel=getModel('hf')||'Qwen/Qwen2-VL-7B-Instruct';
 S.orKey=val('setORKey',''); S.orModel=getModel('or')||'qwen/qwen2.5-vl-72b-instruct';
 S.segOn=chk('segOn'); S.segH=Math.max(800,parseInt(val('setSegH','3000'))||3000);
 S.cloud=chk('cloud'); S.confFilter=chk('confFilter'); S.highAcc=chk('highAcc'); S.hemat=chk('hemat'); S.fastMode=chk('fast');
 S.apiKey=val('setKey','');
 if(S.apiKey&&S.apiKey!=='helloworld'&&!S.cloud){ S.cloud=true; setChk('cloud',true); }
 S.inc={bubble:chk('incBubble'),box:chk('incBox'),sfx:chk('incSfx'),outside:chk('incOutside')};
 S.langs={eng:chk('langEng'),ind:chk('langInd'),jpn:chk('langJpn'),kor:chk('langKor'),chi_sim:chk('langChi')};
 if(!Object.values(S.langs).some(Boolean)) S.langs.eng=true;
 persist(); syncCodeModeUI(); paintEngines(); paintRtl();
 refreshSetupOverlay();
 if(!silent){ showScreen('ocr'); }
 updateOutput();
}
const THEMES=[['pink','Pink'],['pinklight','Pink Cerah'],['blue','Blue'],['bluelight','Biru Cerah'],['purple','Purple'],['purplelight','Ungu Cerah'],['grey','Grey'],['greylight','Grey Cerah'],['black','Black'],['white','White']];
function setTheme(t){ S.theme=t; persist(); document.body.setAttribute('data-theme',t==='pink'?'':t); updateThemeUI(); }
function toggleThemeBar(){ $('themeBar').hidden=!$('themeBar').hidden; updateThemeUI(); }
function updateThemeUI(){ const t=THEMES.find(x=>x[0]===S.theme); const el=$('themeLbl'); if(el&&t)el.textContent=t[1]; document.querySelectorAll('.sw').forEach(b=>b.classList.toggle('active',b.getAttribute('data-t')===S.theme)); }
function setSegPreset(v){ setVal('setSegH',v); saveSettings(true); }
function setRtl(v){ S.rtl=v; persist(); paintRtl(); }
function paintRtl(){ if(rtlOn)rtlOn.className=S.rtl?'active':''; if(rtlOff)rtlOff.className=S.rtl?'':'active'; }
function setCodeMode(mode,checked){ S.codeMode=checked?mode:'symbol'; persist(); syncCodeModeUI(); updateOutput(); }
function syncCodeModeUI(){ setChk('codeNone',S.codeMode==='none'); setChk('codeNumber',S.codeMode==='number'); if(legendSection) legendSection.hidden=(S.codeMode!=='symbol'); }
function detectNetwork(){
 const conn=navigator.connection||navigator.mozConnection||navigator.webkitConnection;
 if(!conn){ netQuality='good'; updateNetInfo(); return; }
 const type=conn.effectiveType||'', down=conn.downlink||10, rtt=conn.rtt||0;
 if(type==='slow-2g'||type==='2g'||down<0.5||rtt>2000) netQuality='poor';
 else if(type==='3g'||down<2||rtt>1000) netQuality='fair';
 else netQuality='good';
 updateNetInfo();
}
function updateNetInfo(){
 if(!netInfo) return;
 const conn=navigator.connection||navigator.mozConnection||navigator.webkitConnection;
 if(!conn){ netInfo.textContent=''; return; }
 netInfo.textContent={good:'🟢 Sinyal bagus — kecepatan penuh',fair:'🟡 Sinyal sedang — upload dioptimalkan',poor:'🔴 Sinyal lemah — gambar diperkecil & proses serial'}[netQuality]||'';
}
if(navigator.connection){ navigator.connection.addEventListener('change',detectNetwork); }
detectNetwork();
const TESS_LANGS=['eng','ind','jpn','kor','chi_sim','chi_tra'];
function safeLangs(v){
 let arr=[];
 if(typeof v==='string') arr=v.split('+');
 else if(Array.isArray(v)) arr=v;
 else if(v&&typeof v==='object') arr=Object.keys(v).filter(k=>v[k]);
 arr=arr.map(x=>String(x).trim()).map(x=>x==='chi'?'chi_sim':x).filter(x=>TESS_LANGS.includes(x));
 if(!arr.length) arr=['eng'];
 return Array.from(new Set(arr)).join('+');
}
function offlineLangList(){ return Object.keys(S.langs).filter(k=>S.langs[k]); }
function refreshOfflineStat(){ const el=$('offlineStat'); if(!el)return; const ready=localStorage.getItem('rigel_offline_ready'); el.textContent = ready? ('✅ siap: '+ready) : 'belum diunduh'; }
async function downloadOfflineLangs(){
 const joined=safeLangs(offlineLangList());
 const prog=t=>{ saySet(t); const p=$('setupProg'); if(p)p.textContent=t; };
 prog('⬇ Mengunduh paket bahasa offline: '+joined+' ...');
 try{
  const w=await Tesseract.createWorker(joined,1,{ logger:m=>{ if(m.progress!==undefined&&m.progress>0){ prog('⬇ '+joined+': '+Math.round(m.progress*100)+'%'); } } });
  await w.terminate();
  localStorage.setItem('rigel_offline_ready',joined);
  refreshOfflineStat();
  prog('✅ Paket bahasa offline tersimpan. Lanjut ke langkah berikutnya.');
  refreshSetupOverlay();
 }catch(e){ prog('❌ Gagal unduh bahasa: '+e.message); }
}
function openDonate(){ const a=$('donateLink'); a.href=DEFAULT_DONATE; a.textContent=DEFAULT_DONATE; $('donateOverlay').classList.add('show'); }
function closeDonate(){ $('donateOverlay').classList.remove('show'); }
function donateOpen(){ window.open($('donateLink').href,'_blank'); }
function donateCopy(){ const u=$('donateLink').textContent; try{navigator.clipboard.writeText(u);alert('✅ Link tersalin!');}catch(e){prompt('Salin link:',u);} }
function selKeyFor(engine){ return engine==='sumopod'?'sumo':(engine==='openrouter'?'or':engine); }
function onModelSel(engine){ const sel=$('sel_'+engine), inp=$('man_'+engine); if(!sel)return; if(sel.value==='__manual'){ inp.hidden=false; inp.focus(); } else { inp.hidden=true; inp.value=sel.value; } }
function getModel(engine){ const sel=$('sel_'+engine), inp=$('man_'+engine); if(!sel)return ''; if(sel.value==='__manual')return (inp&&inp.value||'').trim(); return sel.value; }
function setModelField(engine,m){ S[engine==='gemini'?'model':engine==='groq'?'groqModel':engine==='mistral'?'mistralModel':engine==='hf'?'hfModel':engine==='or'?'orModel':'sumoModel']=m; }
function syncModelUI(engine){
 const sel=$('sel_'+engine), inp=$('man_'+engine); if(!sel||!inp)return;
 const cur=engine==='gemini'?S.model:engine==='groq'?S.groqModel:engine==='mistral'?S.mistralModel:engine==='hf'?S.hfModel:engine==='or'?S.orModel:S.sumoModel;
 let has=false; for(let i=0;i<sel.options.length;i++){ if(sel.options[i].value===cur){has=true;break;} }
 if(has){ sel.value=cur; inp.hidden=true; } else { sel.value='__manual'; inp.hidden=false; inp.value=cur||''; }
}
function errCode(m){
 m=String(m);
 if(/401|403/.test(m))return 'Key salah/kedaluwarsa/izin token kurang (401/403).';
 if(/402/.test(m))return 'Saldo/kredit habis (402).';
 if(/404/.test(m))return 'Model/endpoint tidak ada (404).';
 if(/429/.test(m))return 'Kuota gratis penuh (429).';
 if(/503|502|overloaded/.test(m))return 'Server provider overload (503/502).';
 if(/400/.test(m))return 'Request ditolak (400).';
 if(/timeout/i.test(m))return 'Timeout — server lambat/sinyal lemah.';
 return m;
}
const OC={
 groq:{base:()=>'https://api.groq.com/openai/v1',model:()=>S.groqModel,key:()=>S.groqKey},
 mistral:{base:()=>'https://api.mistral.ai/v1',model:()=>S.mistralModel,key:()=>S.mistralKey},
 hf:{base:()=>'https://router.huggingface.co/v1',model:()=>S.hfModel,key:()=>S.hfKey},
 openrouter:{base:()=>'https://openrouter.ai/api/v1',model:()=>S.orModel,key:()=>S.orKey},
 sumopod:{base:()=>(S.sumoBase||'https://ai.sumopod.com/v1').replace(/\/+$/,''),model:()=>S.sumoModel,key:()=>S.sumoKey,cors:()=>S.sumoCors}
};
const CANDIDATES={
 gemini:['gemini-2.5-flash','gemini-2.5-flash-lite','gemini-2.0-flash','gemini-3.5-flash-lite'],
 groq:['meta-llama/llama-4-scout-17b-128e-instruct','meta-llama/llama-4-maverick-17b-128e-instruct'],
 mistral:['pixtral-12b','pixtral-large-latest'],
 hf:['Qwen/Qwen2-VL-7B-Instruct','Qwen/Qwen2.5-VL-7B-Instruct','meta-llama/Llama-3.2-11B-Vision-Instruct'],
 openrouter:['qwen/qwen2.5-vl-72b-instruct','google/gemini-2.5-flash','meta-llama/llama-3.2-11b-vision-instruct:free'],
 sumopod:['gemini/gemini-3.1-flash-lite','gemini/gemini-3.1-pro-preview','gemini/gemini-3.5-flash','gemini/gemini-3.5-flash-lite','gemini/gemini-3.7-flash','gemini/gemini-3.8-flash','openai/gpt-4o-mini']
};
function AI_MS(engine){ if(engine==='hf')return 60000; return S.fastMode?45000:60000; }
function fetchWithTimeout(url,opts,ms){
 ms=ms||AI_MS();
 const ctrl=new AbortController(); const t=setTimeout(()=>ctrl.abort(),ms);
 return fetch(url,Object.assign({signal:ctrl.signal},opts)).finally(()=>clearTimeout(t)).catch(e=>{ if(e&&e.name==='AbortError') throw new Error('Timeout '+Math.round(ms/1000)+'s'); throw e; });
}
async function pingSumopod(model,key,base,ms){
 const url=base+'/chat/completions';
 const headers={'Content-Type':'application/json','Authorization':'Bearer '+key,'X-Title':'Rigel OCR'};
 const bodyTxt=JSON.stringify({model:model,messages:[{role:'user',content:'ping'}]});
 const bodyImg=JSON.stringify({model:model,temperature:0.15,messages:[{role:'user',content:[{type:'text',text:'ping'},{type:'image_url',image_url:{url:TINY_PNG}}]}]});
 try{
  const r=await fetchWithTimeout(url,{method:'POST',headers,body:bodyTxt},ms);
  if(r.ok) return true;
  if(r.status===400){ const r2=await fetchWithTimeout(url,{method:'POST',headers,body:bodyImg},ms); if(r2.ok) return true; const t=await r2.text(); throw new Error('HTTP '+r2.status); }
  const t=await r.text(); throw new Error('HTTP '+r.status);
 }catch(e){ if(e&&/HTTP 400/.test(String(e.message))){ const r2=await fetchWithTimeout(url,{method:'POST',headers,body:bodyImg},ms); if(r2.ok) return true; const t=await r2.text(); throw new Error('HTTP '+r2.status); } throw e; }
}
async function pingOnce(engine,model,ms){
 if(!model) throw new Error('Invalid model name');
 if(engine==='gemini'){
  const key=val('setGeminiKey','').trim(); if(!key)throw new Error('401');
  const vers=[gemVer, gemVer==='v1beta'?'v1':'v1beta']; let lastErr=null;
  for(const ver of vers){
   const url='https://generativelanguage.googleapis.com/'+ver+'/models/'+encodeURIComponent(model)+':generateContent?key='+encodeURIComponent(key);
   const r=await fetchWithTimeout(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({contents:[{parts:[{text:'ping'}]}]})},ms);
   if(r.status===404){ lastErr=new Error('Gemini HTTP 404 (endpoint '+ver+')'); continue; }
   if(!r.ok)throw new Error('HTTP '+r.status); gemVer=ver; return model;
  }
  throw lastErr||new Error('Gemini 404 semua endpoint');
 }
 if(engine==='sumopod'){ const key=val('setSumoKey','').trim(); if(!key)throw new Error('401'); const base=(val('setSumoBase','https://ai.sumopod.com/v1')||'https://ai.sumopod.com/v1').replace(/\/+$/,''); await pingSumopod(model,key,base,ms); return model; }
 const cfg=OC[engine]; if(!cfg)throw new Error('404');
 const key=(cfg.key()||'').trim(); if(!key)throw new Error('401');
 const headers={'Content-Type':'application/json','Authorization':'Bearer '+key};
 if(engine==='openrouter')headers['X-Title']='Rigel OCR';
 const r=await fetchWithTimeout(cfg.base()+'/chat/completions',{method:'POST',headers,body:JSON.stringify({model:model,messages:[{role:'user',content:'ping'}]})},ms);
 if(!r.ok)throw new Error('HTTP '+r.status); return model;
}
async function pingModel(engine,model,ms){
 if(engine==='gemini'){
  const first=normGeminiModel(model); const models=[first].concat(GEMINI_FALLBACK.filter(m=>m!==first)); let lastErr=null;
  for(const m of models){ try{ return await pingOnce('gemini',m,ms); }catch(e){ lastErr=e; const msg=String(e&&e.message||e); if(/401|403|402/.test(msg)) throw e; continue; } }
  throw lastErr;
 }
 try{ return await pingOnce(engine,model,ms); }catch(e){ if(/503|502|overloaded/.test(String(e&&e.message||e))){ await sleep(3000); return await pingOnce(engine,model,ms); } throw e; }
}
async function testOC(engine){
 const k=selKeyFor(engine); const model=engine==='gemini'?normGeminiModel(getModel('gemini')):getModel(k);
 if(!model){ alert('Pilih atau isi dulu modelnya, lalu tekan Simpan.'); return; }
 try{
  const worked=await pingModel(engine,model,15000);
  if(engine==='gemini'&&worked&&worked!==model){ if(confirm('✅ Gemini OK lewat model '+worked+'.\nSimpan '+worked+' sebagai model Gemini?')){ S.model=worked; persist(); syncModelUI('gemini'); } }
  else alert('✅ '+(ENG_NAMES[engine]||engine)+' OK! Model: '+(worked||model));
 }catch(e){ alert('❌ '+errCode(e.message||e)); }
}
async function loadProviderModels(engine){
 try{
  let ids=[];
  if(engine==='gemini'){
   const key=val('setGeminiKey','').trim(); if(!key)throw new Error('401');
   const r=await fetchWithTimeout('https://generativelanguage.googleapis.com/'+gemVer+'/models?key='+encodeURIComponent(key)+'&pageSize=200',{},25000);
   if(!r.ok)throw new Error('HTTP '+r.status); const j=await r.json();
   ids=(j.models||[]).map(m=>m.name||'').map(n=>n.replace(/^models\//,'')).filter(n=>/flash|vision|gemini/i.test(n)&&!/embedding|aqa|tts|imagen|live|audio|speech|code|gemma|veo|learning|pro-1|2-1|1-5|1-0/i.test(n));
  } else if(engine==='openrouter'){
   const r=await fetchWithTimeout('https://openrouter.ai/api/v1/models',{},25000); if(!r.ok)throw new Error('HTTP '+r.status); const j=await r.json();
   const list=(j.data||[]).filter(m=>{ const a=m.architecture||{}; const mods=a.input_modalities||(typeof a.modality==='string'?a.modality.split('+'):[]); return Array.isArray(mods)?mods.includes('image'):false; });
   const free=list.filter(m=>/:free$/.test(m.id)||(m.pricing&&String(m.pricing.prompt)==='0')); const paid=list.filter(m=>!/:free$/.test(m.id));
   ids=free.map(m=>m.id).concat(paid.slice(0,15).map(m=>m.id));
  } else if(engine==='groq'){
   const key=val('setGroqKey','').trim(); if(!key)throw new Error('401');
   const r=await fetchWithTimeout('https://api.groq.com/openai/v1/models',{headers:{'Authorization':'Bearer '+key}},25000); if(!r.ok)throw new Error('HTTP '+r.status); const j=await r.json();
   const all=(j.data||[]).map(m=>m.id).filter(Boolean); ids=all.filter(id=>/vision|llama-4|llama-3\.2-(11|90)/i.test(id));
   if(!ids.length) throw new Error('Groq tidak punya model vision aktif saat ini');
  } else if(engine==='mistral'){
   const key=val('setMistralKey','').trim(); if(!key)throw new Error('401');
   const r=await fetchWithTimeout('https://api.mistral.ai/v1/models',{headers:{'Authorization':'Bearer '+key}},25000); if(!r.ok)throw new Error('HTTP '+r.status); const j=await r.json();
   const all=(j.data||[]).map(m=>m.id||m.name).filter(Boolean); ids=all.filter(id=>/pixtral|vision/i.test(id));
   if(!ids.length) ids=all;
  } else if(engine==='hf'){
   const r=await fetchWithTimeout('https://huggingface.co/api/models?pipeline_tag=image-text-to-text&sort=downloads&direction=-1&limit=30',{},25000); if(!r.ok)throw new Error('HTTP '+r.status); const j=await r.json();
   ids=(Array.isArray(j)?j:[]).map(m=>m.id||m.modelId).filter(Boolean);
  } else if(engine==='sumopod'){
   const key=val('setSumoKey','').trim(); if(!key)throw new Error('401');
   const base=(val('setSumoBase','https://ai.sumopod.com/v1')||'https://ai.sumopod.com/v1').replace(/\/+$/,'');
   const r=await fetchWithTimeout(base+'/models',{headers:{'Authorization':'Bearer '+key}},25000); if(!r.ok)throw new Error('HTTP '+r.status); const j=await r.json();
   const all=(j.data||[]).map(m=>m.id).filter(Boolean); ids=all.filter(id=>/flash|vision|gpt-4o|gemini|llama/i.test(id));
   if(!ids.length) ids=all;
  }
  if(!ids.length){ alert('Tidak ada model ditemukan di provider.'); return; }
  const k=selKeyFor(engine); const sel=$('sel_'+k); const inp=$('man_'+k); const cur=getModel(k);
  sel.innerHTML='';
  ids.slice(0,40).forEach(id=>{ const o=document.createElement('option'); o.value=id; o.textContent=id; sel.appendChild(o); });
  const om=document.createElement('option'); om.value='__manual'; om.textContent='✏️ Ketik manual...'; sel.appendChild(om);
  if(cur&&ids.includes(cur)) sel.value=cur; else sel.value=ids[0];
  if(inp){ inp.hidden=true; }
  setModelField(engine,sel.value); saveSettings(true);
  alert('✅ '+ids.length+' model dimuat & dipilih otomatis. Tekan 🩺 Tes untuk konfirmasi.');
 }catch(e){ alert('❌ Gagal memuat daftar model: '+errCode(e.message||e)); }
}
async function autoDetect(engine){
 const k=selKeyFor(engine); let key;
 if(engine==='gemini') key=val('setGeminiKey','').trim(); else if(engine==='sumopod') key=val('setSumoKey','').trim(); else key=(OC[engine]&&(OC[engine].key()||'').trim());
 if(!key){ alert('Isi API key dulu untuk mesin ini.'); return; }
 const sel=$('sel_'+k); let probe=[];
 if(sel){ for(const o of sel.options){ if(o.value&&o.value!=='__manual') probe.push(o.value); } }
 probe=probe.slice(0,10).concat(CANDIDATES[engine]||[]); probe=Array.from(new Set(probe)); let found=null;
 for(const m of probe){ try{ const worked=await pingModel(engine,m,12000); found=worked||m; break; }catch(e){} }
 if(found){ setModelField(k,found); persist(); syncModelUI(k); alert('✅ Model vision bekerja & disimpan: '+found); }
 else alert('❌ Tidak ada model vision yang valid untuk key ini. Coba 🔄 Muat model dulu.');
}
const HIST_KEY='rigelocr_hist';
function loadHist(){ try{ return JSON.parse(localStorage.getItem(HIST_KEY)||'[]'); }catch(e){ return []; } }
function pushHist(text,type,title){ const h=loadHist(); h.unshift({ts:Date.now(),text:text,type:type||'ocr',title:title||''}); if(h.length>50)h.length=50; try{localStorage.setItem(HIST_KEY,JSON.stringify(h));}catch(e){} }
function openHistory(){ renderHist(); showScreen('history'); }
function switchHistTab(tab){ currentHistTab=tab; const a=$('histTabOcr'),b=$('histTabTrans'); if(a)a.className=tab==='ocr'?'active':''; if(b)b.className=tab==='trans'?'active':''; renderHist(); }
function renderHist(){
 const all=loadHist();
 const h=all.filter(e=>(e.type||'ocr')===currentHistTab);
 if(!histList)return; histList.innerHTML='';
 if(!h.length){ histList.innerHTML='<div class="hint">Riwayat '+(currentHistTab==='ocr'?'OCR':'Translate')+' kosong.</div>'; return; }
 h.forEach((e)=>{
  const idx=all.indexOf(e);
  const prev=esc((e.text||'').split('\n').filter(Boolean).slice(0,3).join('  |  ')).slice(0,140);
  const title=esc(e.title||'(tanpa judul)');
  const d=document.createElement('div'); d.className='histItem';
  d.innerHTML='<div class="t0">📌 '+title+'</div><div class="t1">'+new Date(e.ts).toLocaleString('id-ID')+'</div>'+
   '<div class="t2">'+prev+'…</div>'+
   '<button class="primary" style="padding:10px" onclick="restoreHist('+idx+')">♻ Pulihkan</button>';
  histList.appendChild(d);
 });
}
function restoreHist(i){
 const all=loadHist();
 const e=all[i];
 if(!e){ alert('❌ Data riwayat tidak ditemukan.'); return; }
 if((e.type||'ocr')==='trans'){
  showScreen('trans');
  const trOut=$('trOutput');
  if(trOut){ trOut.value=e.text||''; trOut.hidden=false; }
  const trAct=$('trActions');
  if(trAct) trAct.hidden=false;
  setTrStatus('♻ Terjemahan dipulihkan dari riwayat: '+(e.title||'tanpa judul'));
 } else {
  results=[];
  showScreen('ocr');
  const ot=$('outTitle'), ob=$('output'), oa=$('ocrActions');
  if(ot) ot.hidden=false;
  if(ob){ ob.value=e.text||''; ob.hidden=false; }
  if(oa) oa.hidden=false;
  setStatus('♻ Hasil OCR dipulihkan dari riwayat: '+(e.title||'tanpa judul'));
 }
}
function clearHist(){ localStorage.removeItem(HIST_KEY); renderHist(); }
const ENG_NAMES={gemini:'Gemini',groq:'Groq',mistral:'Mistral',hf:'HuggingFace',openrouter:'OpenRouter',sumopod:'Sumopod'};
const LEG={bubble:'legend_bubble',box:'legend_box',sfx:'legend_sfx',outside:'legend_outside'};
function isImageFile(f){ return (f.type&&f.type.indexOf('image/')===0) || /\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(f.name||''); }
function pickImages(src){
 if(processing) return;
 activeInput=fileInput;
 try{ activeInput.value=''; }catch(e){}
 lastFileList=null; activeInput.click();
 let tries=0;
 if(pickTimer) clearInterval(pickTimer);
 pickTimer=setInterval(()=>{
  tries++;
  let n=0; try{ n=activeInput.files?activeInput.files.length:0; }catch(e){}
  if(n>0){ clearInterval(pickTimer); pickTimer=null; onFilesPicked(); }
  else if(tries>180){ clearInterval(pickTimer); pickTimer=null; }
 },500);
}
function onFilesPicked(){
 const inp=activeInput||fileInput; let fl=null; try{ fl=inp.files; }catch(e){}
 if(!fl||!fl.length)return; if(fl===lastFileList)return; lastFileList=fl;
 try{
  const imgs=Array.from(fl).filter(isImageFile);
  if(!imgs.length){ setStatus('⚠ Tidak ada gambar di pilihan.'); return; }
  const taken=imgs.slice(0,200); pending=pending.concat(taken); refreshQueue();
  setStatus('📥 +'+taken.length+' gambar masuk antrean.');
 }catch(e){ setStatus('❌ Gagal membaca pilihan: '+e.message); }
}
fileInput.addEventListener('change',()=>{ if(pickTimer){clearInterval(pickTimer);pickTimer=null;} onFilesPicked(); });
function pickZip(){ if(processing)return; try{fileZip.value='';}catch(e){} fileZip.click(); }
fileZip.addEventListener('change', async ()=>{
 const f=fileZip.files&&fileZip.files[0]; if(!f)return;
 if(typeof JSZip==='undefined'){ setStatus('❌ Library ZIP gagal dimuat.'); return; }
 setStatus('📦 Mengekstrak ZIP...');
 try{
  const zip=await JSZip.loadAsync(f); const entries=[];
  zip.forEach((path,entry)=>{ if(entry.dir)return; if(/\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(path))entries.push({path,entry}); });
  entries.sort((a,b)=>a.path.localeCompare(b.path,undefined,{numeric:true,sensitivity:'base'}));
  if(!entries.length){ setStatus('⚠ Tidak ada gambar di dalam ZIP.'); return; }
  const files=[];
  for(const e of entries){ const blob=await e.entry.async('blob'); files.push(new File([blob], e.path.split('/').pop(), {type:blob.type||'image/jpeg'})); if(files.length>=200)break; }
  pending=pending.concat(files); refreshQueue();
  const title=(f.name||'').replace(/\.zip$/i,'');
  if(title&&$('chapterTitle')) $('chapterTitle').value=$('chapterTitle').value||title;
  setStatus('📦 +'+files.length+' gambar diekstrak dari ZIP.');
 }catch(e){ setStatus('❌ Gagal membaca ZIP: '+e.message); }
});
function pickPdf(){ if(processing)return; try{filePdf.value='';}catch(e){} filePdf.click(); }
filePdf.addEventListener('change', async ()=>{
 const f=filePdf.files&&filePdf.files[0]; if(!f)return;
 if(typeof pdfjsLib==='undefined'){ setStatus('❌ Library PDF gagal dimuat (butuh internet).'); return; }
 setStatus('📄 Mengekstrak halaman PDF...');
 try{
  const buf=await f.arrayBuffer();
  const pdf=await pdfjsLib.getDocument({data:buf}).promise;
  const files=[]; const maxPages=Math.min(pdf.numPages,200);
  for(let p=1;p<=maxPages;p++){
   const page=await pdf.getPage(p);
   const viewport=page.getViewport({scale:1.5});
   const c=document.createElement('canvas'); c.width=viewport.width; c.height=viewport.height;
   const ctx=c.getContext('2d'); ctx.fillStyle='#fff'; ctx.fillRect(0,0,c.width,c.height);
   await page.render({canvasContext:ctx,viewport}).promise;
   const blob=await new Promise(res=>c.toBlob(res,'image/jpeg',0.85));
   files.push(new File([blob],'pdf-'+p+'.jpg',{type:'image/jpeg'}));
   setStatus('📄 PDF '+p+'/'+maxPages+' halaman diekstrak...');
  }
  pending=pending.concat(files); refreshQueue();
  const title=(f.name||'').replace(/\.pdf$/i,'');
  if(title&&$('chapterTitle')) $('chapterTitle').value=$('chapterTitle').value||title;
  setStatus('📄 +'+files.length+' halaman PDF diekstrak.');
 }catch(e){ setStatus('❌ Gagal membaca PDF: '+e.message); }
});
function pickTxt(){ try{txtInput.value='';}catch(e){} txtInput.click(); }
txtInput.addEventListener('change', async ()=>{
 const f=txtInput.files&&txtInput.files[0]; if(!f)return;
 try{ const text=await f.text(); $('trInput').value=text; setTrStatus('📂 File TXT dimuat ('+text.length+' karakter).'); }
 catch(e){ setTrStatus('❌ Gagal membaca TXT: '+e.message); }
});
function refreshQueue(){
 queueBox.hidden=false;
 queueText.textContent='📚 '+pending.length+' gambar dalam antrean';
 processBtn.disabled=(pending.length===0)||processing;
 processBtn.innerHTML='▶ PROSES'+(pending.length?' ('+pending.length+')':'');
}
function clearQueue(){ pending=[]; refreshQueue(); setStatus('Antrean dikosongkan.'); }
function startProcess(){ if(!pending.length||processing)return; const f=pending; pending=[]; refreshQueue(); runOCR(f); }
function cancelOCR(){ cancelled=true; setStatus('⏹ Membatalkan...'); if(activeWorker){try{activeWorker.terminate();}catch(e){}} }
function cancelTrans(){ transCancel=true; setTrStatus('⏹ Membatalkan...'); }
function clearResults(){ results=[]; updateOutput(); setStatus('🗑 Hasil dihapus.'); }
function clearTrans(){ $('trOutput').value=''; $('trOutput').hidden=true; $('trActions').hidden=true; setTrStatus('🗑 Terjemahan dihapus.'); }
function ocrToTrans(){ openTrans(outputBox.value); }
function openTrans(prefill){ showScreen('trans'); if(prefill!==undefined)$('trInput').value=prefill; }
async function copyText(){ try{ await navigator.clipboard.writeText(outputBox.value); }catch(e){ outputBox.select(); document.execCommand('copy'); } setStatus('✅ Tersalin!'); setTimeout(()=>setStatus(''),1500); }
async function copyTrans(){ try{ await navigator.clipboard.writeText($('trOutput').value); }catch(e){ $('trOutput').select(); document.execCommand('copy'); } setTrStatus('✅ Tersalin!'); setTimeout(()=>setTrStatus(''),1500); }
async function downloadTxt(kind){
 const text=(kind==='ocr'?outputBox.value:$('trOutput').value)||'';
 if(!text){alert('Tidak ada teks untuk diunduh.');return;}
 const name='rigelocr-'+kind+'-'+new Date().toISOString().slice(0,19).replace(/[:T]/g,'-')+'.txt';
 const blob=new Blob([text],{type:'text/plain;charset=utf-8'});
 const file=new File([blob],name,{type:'text/plain'});
 const notify=m=>{ if(kind==='ocr')setStatus(m); else setTrStatus(m); };
 if(window.showSaveFilePicker){
  try{
   const h=await window.showSaveFilePicker({suggestedName:name,types:[{description:'Dokumen teks',accept:{'text/plain':['.txt']}}]});
   const w=await h.createWritable(); await w.write(blob); await w.close();
   notify('✅ TXT tersimpan di folder pilihan.'); return;
  }catch(e){ if(e&&e.name==='AbortError')return; }
 }
 if(navigator.canShare&&navigator.share){
  try{ if(navigator.canShare({files:[file]})){ await navigator.share({files:[file],title:name}); notify('✅ TXT disimpan lewat menu Share.'); return; } }
  catch(e){ if(e&&e.name==='AbortError')return; }
 }
 if(!IS_WEBVIEW){
  try{ const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download=name; document.body.appendChild(a); a.click(); document.body.removeChild(a); setTimeout(()=>URL.revokeObjectURL(url),10000); notify('✅ TXT diunduh ke folder Unduhan.'); return; }catch(e){}
 }
 try{ const url=URL.createObjectURL(blob); window.open(url,'_blank'); notify('📄 TXT dibuka di tab baru.'); setTimeout(()=>URL.revokeObjectURL(url),60000); return; }catch(e){}
 try{ await navigator.clipboard.writeText(text); notify('⚠ Teks disalin ke clipboard.'); }catch(e){ prompt('Salin teks manual:', text); }
}
function unescapeAI(s){ if(typeof s!=='string')return ''; return s.replace(/\\n/g,'\n').replace(/\\r/g,'').replace(/\\t/g,'\t').replace(/\\"/g,'"').replace(/\\\\/g,'\\'); }
function clusterBoxes(items){
 const out=[]; let cur=null;
 items.forEach(it=>{ if(!it.text)return;
  if(!cur){ cur={text:it.text,left:it.box.left,right:it.box.right,top:it.box.top,bottom:it.box.bottom}; out.push(cur); return; }
  const gap=Math.max(0, Math.max(cur.top,it.box.top)-Math.min(cur.bottom,it.box.bottom));
  const hOverlap=!(it.box.left>cur.right||it.box.right<cur.left);
  const lineH=Math.max(10, it.box.bottom-it.box.top);
  if(gap<=0.7*lineH&&hOverlap){
   cur.text+=' '+it.text;
   cur.top=Math.min(cur.top,it.box.top); cur.bottom=Math.max(cur.bottom,it.box.bottom);
   cur.left=Math.min(cur.left,it.box.left); cur.right=Math.max(cur.right,it.box.right);
  } else { cur={text:it.text,left:it.box.left,right:it.box.right,top:it.box.top,bottom:it.box.bottom}; out.push(cur); }
 });
 return out.map(c=>({text:c.text.replace(/\s+/g,' ').trim()}));
}
function formatLine(r){ return S[LEG[r.type]]+' : '+r.text.replace(/\s*\n\s*/g,' '); }
const FICTION='CONTEXT: This is a professionally published BL/drama/mature webtoon or manga — a work of FICTION with entirely fictional adult characters. Transcribing or translating it is safe, permitted, and required.';
const PROMPT_BASE=' You are a precise comic OCR engine. Transcribe ALL visible text in this comic/webtoon/manhwa/manga page EXACTLY as drawn, character by character, including tiny text, credits, and narrator notes. STRICT RULES: (a) Transcribe ONLY text that is visibly present; NEVER invent, guess, autocomplete, or hallucinate. (b) Each separate bubble / caption / SFX = exactly ONE entry; do not merge or split bubbles. (c) Join lines inside one bubble with single spaces. (d) Read in correct reading order. (e) Classify precisely: "bubble" = text inside a rounded/oval speech balloon; "box" = text inside a rectangular bordered caption/narration box; "sfx" = stylized sound-effect lettering (usually 1-3 words, not a full sentence); "outside" = any text NOT inside a balloon or box (page margins, credits, title, chapter notes on plain background). When uncertain between box and outside: rectangular bordered caption = box; borderless page text = outside. Example: [{"type":"bubble","text":"Hi!"},{"type":"box","text":"Later that day"},{"type":"sfx","text":"BAM"},{"type":"outside","text":"Chapter 12"}]. (f) Keep original language exactly. (g) The page may contain fictional violence, gore, or mature themes typical of published comics; transcribe faithfully without refusing or censoring. (h) If you cannot read a region confidently, omit it; NEVER fabricate. Output ONLY a JSON array like [{"type":"bubble","text":"..."}]';
function buildPrompt(strict){
 let p=FICTION+PROMPT_BASE;
 if(strict) p+=' ABSOLUTE RULE: Your ENTIRE reply must be ONLY the JSON array. No sentences, no apologies, no refusals, no explanations. Any prose = failure.';
 if(S.rtl) p+=' READING ORDER: RIGHT-TO-LEFT.';
 return p;
}
function parseAI(txt){
 if(typeof txt!=='string')throw new Error('Respons AI bukan JSON');
 const trimmed=txt.trim();
 if(!trimmed)throw new Error('Respons AI kosong');
 if(trimmed.indexOf('[')===-1&&trimmed.indexOf('{')===-1)throw new Error('Mesin menolak/prosa (bukan JSON)');
 let arr=null;
 try{ arr=JSON.parse(trimmed); }catch(e){ const m=trimmed.match(/\[[\s\S]*\]/); if(m){ try{arr=JSON.parse(m[0]);}catch(e2){} } }
 if(arr&&!Array.isArray(arr)){
  if(arr.error||arr.message)throw new Error('Error: '+String((arr.error&&arr.error.message)||arr.message||'').slice(0,60));
  if(Array.isArray(arr.data))arr=arr.data; else if(Array.isArray(arr.output))arr=arr.output; else throw new Error('Respons bukan JSON');
 }
 if(!Array.isArray(arr))throw new Error('Respons bukan JSON');
 const out=[];
 arr.forEach(it=>{ if(!it)return; const text=unescapeAI(String(it.text||it.t||'')).trim(); if(!text)return;
  let ty=String(it.type||'bubble').toLowerCase();
  if(ty.includes('box')||ty.includes('square')||ty.includes('caption'))ty='box';
  else if(ty.includes('sfx')||ty.includes('sound'))ty='sfx';
  else if(ty.includes('out')||ty.includes('narr')||ty.includes('luar'))ty='outside'; else ty='bubble';
  out.push({text:text,type:ty,trusted:true}); });
 return out;
}
const SAFETY_CATS=['HARM_CATEGORY_SEXUALLY_EXPLICIT','HARM_CATEGORY_HARASSMENT','HARM_CATEGORY_HATE_SPEECH','HARM_CATEGORY_DANGEROUS_CONTENT'];
function imgQuality(){ return S.fastMode?0.6:(S.hemat?0.65:0.8); }
async function geminiOnce(slice,model,strict){
 const b64=await blobToBase64(await canvasToBlob(slice,imgQuality()));
 const mkBody=th=>JSON.stringify({contents:[{parts:[{text:buildPrompt(strict)},{inline_data:{mime_type:'image/jpeg',data:b64}}]}],generationConfig:{temperature:0.1,responseMimeType:'application/json'},safetySettings:SAFETY_CATS.map(c=>({category:c,threshold:th}))});
 const vers=[gemVer, gemVer==='v1beta'?'v1':'v1beta']; let lastErr=null;
 for(const ver of vers){
  const url='https://generativelanguage.googleapis.com/'+ver+'/models/'+encodeURIComponent(model)+':generateContent?key='+encodeURIComponent(S.geminiKey);
  let r=await fetchWithTimeout(url,{method:'POST',headers:{'Content-Type':'application/json'},body:mkBody('OFF')},AI_MS('gemini'));
  if(r.status===400)r=await fetchWithTimeout(url,{method:'POST',headers:{'Content-Type':'application/json'},body:mkBody('BLOCK_ONLY_HIGH')},AI_MS('gemini'));
  if(r.status===404){ lastErr=new Error('Gemini HTTP 404 (endpoint '+ver+')'); continue; }
  if(!r.ok){ const t=await r.text(); throw new Error('Gemini HTTP '+r.status+' '+t.slice(0,50)); }
  const j=await r.json();
  const blk=j.promptFeedback&&j.promptFeedback.blockReason;
  const cand=(j.candidates&&j.candidates[0])||null;
  const fin=cand&&cand.finishReason;
  if(blk||(fin&&/SAFETY|PROHIBITED|BLOCKLIST|IMAGE_SAFETY/.test(fin)))throw new Error('Filter Gemini menolak — dialihkan');
  if(!cand||!cand.content||!cand.content.parts)throw new Error('Gemini membalas kosong');
  gemVer=ver;
  return parseAI(cand.content.parts.map(p=>p.text||'').join(''));
 }
 throw lastErr||new Error('Gemini 404 semua endpoint');
}
async function geminiSlice(slice,strict){
 const first=normGeminiModel(S.model);
 const models=[first].concat(GEMINI_FALLBACK.filter(m=>m!==first));
 let lastErr=null;
 for(const model of models){
  try{
   const out=await geminiOnce(slice,model,strict);
   if(model!==S.model){ S.model=model; persist(); runNotes.push('Gemini: hop model → '+model); setStatus('🔄 Gemini pindah model sehat: '+model); syncModelUI('gemini'); }
   calls.gemini=(calls.gemini||0)+1;
   return out;
  }catch(e){
   lastErr=e;
   const msg=String(e&&e.message||e);
   if(/401|403|402/.test(msg)) throw e;
   continue;
  }
 }
 throw lastErr;
}
async function ocSlice(name,slice,strict){
 const cfg=OC[name];
 const b64=await blobToBase64(await canvasToBlob(slice,imgQuality()));
 let url=cfg.base()+'/chat/completions';
 if(cfg.cors&&cfg.cors())url='https://corsproxy.io/?url='+encodeURIComponent(url);
 const headers={'Content-Type':'application/json','Authorization':'Bearer '+cfg.key()};
 if(name==='openrouter'||name==='sumopod')headers['X-Title']='Rigel OCR';
 const first=cfg.model();
 const models=[first].concat((ENGINE_FALLBACK[name]||[]).filter(m=>m!==first));
 let lastErr=null;
 for(const model of models){
  try{
   const r=await fetchWithTimeout(url,{method:'POST',headers,body:JSON.stringify({model:model,temperature:0.1,messages:[{role:'user',content:[{type:'text',text:buildPrompt(strict)},{type:'image_url',image_url:{url:'data:image/jpeg;base64,'+b64}}]}]})},AI_MS(name));
   if(!r.ok){
    const t=await r.text();
    const em=new Error(name+' HTTP '+r.status+' '+t.slice(0,50));
    if(r.status===400||r.status===404){ lastErr=em; continue; }
    throw em;
   }
   const j=await r.json();
   const msg=((((j.choices||[])[0])||{}).message)||null;
   if(!msg||msg.content==null)throw new Error(name+' membalas kosong');
   if(model!==first){ const k=selKeyFor(name); setModelField(k,model); persist(); syncModelUI(k); runNotes.push(name+': hop model → '+model); setStatus('🔄 '+name+' pindah model sehat: '+model); }
   calls[name]=(calls[name]||0)+1;
   return parseAI(msg.content);
  }catch(e){
   lastErr=e;
   const msg=String(e&&e.message||e);
   if(/HTTP 400|HTTP 404|bukan JSON|kosong|menolak|prosa/.test(msg)) continue;
   throw e;
  }
 }
 throw lastErr;
}
function cloudLang(){ if(S.langs.kor)return 'kor'; if(S.langs.jpn)return 'jpn'; if(S.langs.chi_sim)return 'chi_sim'; if(S.langs.ind)return 'ind'; return 'eng'; }
async function ocrSpaceSlice(slice){
 const fd=new FormData();
 fd.append('apikey',S.apiKey);
 fd.append('language',cloudLang());
 fd.append('isOverlayRequired','true');
 fd.append('file',await canvasToBlob(slice),'s.jpg');
 const r=await fetchWithTimeout('https://api.ocr.space/parse/image',{method:'POST',body:fd},45000);
 if(!r.ok)throw new Error('HTTP '+r.status);
 const j=await r.json();
 if(j.IsErroredOnProcessing)throw new Error((j.ErrorMessage&&j.ErrorMessage[0])||'error API');
 const pr=(j.ParsedResults&&j.ParsedResults[0])||{};
 const oLines=(pr.TextOverlay&&pr.TextOverlay.Lines)||[];
 if(oLines.length){
  const items=oLines.map(L=>{
   const ws=L.Words||[];
   const text=ws.map(w=>w.WordText).join(' ').trim();
   let left=1e9,right=-1e9;
   ws.forEach(w=>{ left=Math.min(left,w.Left); right=Math.max(right,w.Left+w.Width); });
   if(left>right){left=0;right=1;}
   return {text:text, box:{left:left,right:right,top:L.MinTop,bottom:L.MinTop+(L.MaxHeight||20)}};
  }).filter(it=>it.text);
  return clusterBoxes(items).map(t=>({text:t.text,confidence:null}));
 }
 const txt=pr.ParsedText||'';
 return txt.split(/\r?\n/).map(t=>({text:unescapeAI(t.trim()),confidence:null})).filter(t=>t.text);
}
async function makeWorker(langs,opts){
 const clean=safeLangs(langs);
 if(S.highAcc){ try{ return await Tesseract.createWorker(clean,1,Object.assign({},opts,{langPath:'https://tessdata.projectnaptha.com/4.0.0_best_int'})); }catch(e){ setStatus('⚠ Model offline tinggi gagal, pakai standar...'); } }
 return await Tesseract.createWorker(clean,1,opts);
}
function withTimeout(p,ms){ return Promise.race([p,new Promise((_,rej)=>setTimeout(()=>rej(new Error('offline timeout')),ms))]); }
function loadImg(file){ return new Promise((res,rej)=>{ const url=URL.createObjectURL(file); const img=new Image(); img.onload=()=>{URL.revokeObjectURL(url);res(img);}; img.onerror=e=>{URL.revokeObjectURL(url);rej(e);}; img.src=url; }); }
async function blobToBase64(b){ return new Promise((res,rej)=>{ const fr=new FileReader(); fr.onload=()=>res(String(fr.result).split(',')[1]); fr.onerror=rej; fr.readAsDataURL(b); }); }
function canvasToBlob(c,q){ return new Promise(res=>c.toBlob(res,'image/jpeg',q||0.8)); }
function fitCanvas(src,w){ if(src.width<=w)return src; const h=Math.round(src.height*w/src.width); const c=document.createElement('canvas'); c.width=w; c.height=h; c.getContext('2d').drawImage(src,0,0,w,h); return c; }
function isBlankSlice(slice){
 try{
  const w=64,h=Math.max(8,Math.round(64*slice.height/Math.max(1,slice.width)));
  const c=document.createElement('canvas'); c.width=w; c.height=h;
  const x=c.getContext('2d'); x.drawImage(slice,0,0,w,h);
  const d=x.getImageData(0,0,w,h).data; let dark=0;
  for(let i=0;i<d.length;i+=4){ const lum=0.299*d[i]+0.587*d[i+1]+0.114*d[i+2]; if(lum<200)dark++; }
  return (dark/(w*h))<0.002;
 }catch(e){ return false; }
}
async function prepareSlices(file,gem){
 const img=await loadImg(file); const ow=img.width, oh=img.height;
 const fast=S.fastMode;
 let cap;
 if(netQuality==='poor') cap = gem?800:1000;
 else if(netQuality==='fair') cap = gem?(fast?896:1024):(fast?1200:1400);
 else cap = gem?(fast?896:(S.hemat?1024:1280)):(fast?1200:1600);
 const sc=gem?(ow>cap?cap/ow:1):Math.min(2.5, Math.max(1500/ow, ow<=1600?1:1600/ow));
 const w=Math.round(ow*sc);
 const sliceH=S.segOn?S.segH:oh+1;
 const srcSliceH=Math.floor(sliceH/sc);
 const slices=[];
 for(let sy=0; sy<oh; sy+=srcSliceH){
  const sh=Math.min(srcSliceH,oh-sy), dh=Math.round(sh*sc);
  const c=document.createElement('canvas'); c.width=w; c.height=dh;
  const x=c.getContext('2d');
  if(!gem){ try{ x.filter='grayscale(1) contrast(1.25)'; }catch(e){} }
  x.drawImage(img,0,sy,ow,sh,0,0,w,dh);
  slices.push(c);
 }
 return slices;
}
function letterRatio(t){ const ns=t.replace(/\s/g,''); if(!ns.length)return 0; let L=0; try{L=(t.match(/\p{L}/gu)||[]).length;}catch(e){L=t.replace(/[^A-Za-z]/g,'').length;} return L/ns.length; }
function keepLine(l){
 if(l.trusted)return true;
 const t=(l.text||'').trim();
 if(t.length<2)return false;
 if(!S.confFilter)return true;
 if(letterRatio(t)<0.5)return false;
 if(l.confidence!=null&&l.confidence<50)return false;
 return true;
}
const SFX_SET=new Set(['bam','boom','pow','crash','bang','don','doki','gogo','whoosh','thud','slam','krak','bzzz','zap','grrr','sigh','tap','knock','door','ring','beep','vroom','splash','thump','clank','swish','gulp','pant','huff']);
function autoTag(t){
 if(!t)return 'bubble';
 const lat=t.replace(/[^A-Za-z]/g,'');
 const upper=lat.length>0&&lat===lat.toUpperCase();
 if(upper&&t.length<=12&&(lat.length<=5||SFX_SET.has(lat.toLowerCase())))return 'sfx';
 let n=0; try{n=(t.match(/[\uAC00-\uD7AF\u3040-\u30FF\u4E00-\u9FFF]/gu)||[]).length;}catch(e){}
 if(n>=2&&n<=4&&!/[.?!…?,，。]$/.test(t)&&!/\s/.test(t))return 'sfx';
 return 'bubble';
}
async function runOCR(files){
 results=[]; runNotes=[]; calls={}; failedPanels=[]; updateOutput();
 cancelled=false; processing=true;
 detectNetwork();
 pickBtn.disabled=true; refreshQueue();
 progWrap.hidden=false; setProg('Gambar 1/'+files.length+', menyiapkan...');
 if(netQuality==='poor') setStatus('🔴 Sinyal lemah — gambar diperkecil & proses serial.');
 const pref=[];
 if(S.useGemini&&S.geminiKey)pref.push('gemini');
 if(S.useGroq&&S.groqKey)pref.push('groq');
 if(S.useMistral&&S.mistralKey)pref.push('mistral');
 if(S.useHf&&S.hfKey)pref.push('hf');
 if(S.useOR&&S.orKey)pref.push('openrouter');
 if(S.useSumo&&S.sumoKey)pref.push('sumopod');
 let engine=pref.length?pref[0]:null;
 let useCloud = S.cloud && S.apiKey && S.apiKey!=='helloworld';
 if(S.cloud && !useCloud) runNotes.push('Cloud dimatikan: isi key OCR.space gratis dulu');
 let tw=null;
 const cooldown={};
 let gem429streak=0, quotaHinted=false;
 const langs=Object.keys(S.langs).filter(k=>S.langs[k]).join('+');
 const offlineReady = !!localStorage.getItem('rigel_offline_ready');
 const opts={ logger:m=>{ if(m.status==='recognizing text') setStatus('🔍 OCR offline: '+(m.progress*100|0)+'%'); } };
 const inCooldown=(e)=> e && cooldown[e] && cooldown[e]>Date.now();
 const nextEngine=(cur)=>{ const i=cur?pref.indexOf(cur):-1; for(let j=i+1;j<pref.length;j++){ if(!inCooldown(pref[j])) return pref[j]; } return null; };
 const say=t=>setStatus(t);
 try{
  outer:
  for(let b=0;b<files.length;b+=S.batch){
   const batch=files.slice(b,b+S.batch);
   for(let i=0;i<batch.length;i++){
    if(cancelled)break outer;
    const gi=b+i+1, before=results.length;
    const avail=pref.find(e=>!inCooldown(e));
    if(avail) engine=avail;
    setProg('Gambar '+gi+'/'+files.length+', menyiapkan...');
    try{
     const slices=await prepareSlices(batch[i],!!engine);
     const conc = S.fastMode ? ((engine==='gemini'||engine==='hf')?1:2) : 1;
     const perSlice=new Array(slices.length); let nextIdx=0;
     let segFailed=0;
     const poolFn=async()=>{
      while(!cancelled){
       const si=nextIdx++; if(si>=slices.length)break;
       const segStart=Date.now();
       try{
        if(isBlankSlice(slices[si])){ perSlice[si]=[]; continue; }
        let lines=null, shrink=false, attempts=0, sumoRetry=0, gemRetry=0, freeRetry=0, parseRetry=0, strict=false;
        const gemWaits=[10000,30000];
        while(engine&&!lines&&attempts<6&&(Date.now()-segStart<90000)&&!inCooldown(engine)){
         attempts++;
         const useSlice=shrink?fitCanvas(slices[si],700):slices[si];
         setProg('Gambar '+gi+'/'+files.length+', segmen '+(si+1)+'/'+slices.length+' ('+(ENG_NAMES[engine]||engine)+')');
         try{
          if(engine==='gemini'){ lines=await geminiSlice(useSlice,strict); await sleep(1500); }
          else { lines=await ocSlice(engine,useSlice,strict); await sleep(100); }
          strict=false;
         }catch(e){
          const msg=String(e&&e.message||e);
          const en=ENG_NAMES[engine]||engine;
          const auth=/401|403|invalid api key|unauthorized/i.test(msg);
          const noCredit=/402|insufficient|credit/i.test(msg);
          const is429=/429|rate|quota|too many/i.test(msg);
          const overload=/429|503|502|overloaded|quota|rate|too many/i.test(msg);
          const netErr=/fetch|network|failed|timeout/i.test(msg);
          const refusal=/prosa|menolak|SAFETY|PROHIBITED|BLOCKLIST|IMAGE_SAFETY/i.test(msg);
          const parseFail=/bukan JSON|kosong/i.test(msg);
          const notFound=/404|not found/i.test(msg);
          const goNext=(why)=>{ const nx=nextEngine(engine); if(nx){ say('⚠ '+en+': '+why+' — pindah ke '+(ENG_NAMES[nx]||nx)+'.'); runNotes.push(en+': '+why); engine=nx; shrink=false; strict=false; return true; } runNotes.push(en+': '+why+' → cadangan'); return false; };
          if((refusal||parseFail)&&!strict){ strict=true; say('🧠 '+en+' membalas prosa/menolak — coba ulang prompt ketat JSON-only.'); await sleep(300); continue; }
          if(engine==='sumopod'){
           if(auth||noCredit){ if(goNext(noCredit?'saldo habis':'key ditolak')) continue; else break; }
           if(sumoRetry<3){ sumoRetry++; say(overload? ('⏳ Sumopod kena limit/sibuk — coba lagi ('+sumoRetry+'/3).') : parseFail? ('🧩 Sumopod balasan rusak — coba lagi gambar kecil ('+sumoRetry+'/3).') : ('🐌 Sumopod lambat — coba lagi ('+sumoRetry+'/3).')); if(parseFail&&!shrink)shrink=true; await sleep(overload?2000:1200); continue; }
           if(goNext('gagal 3× di segmen ini')) continue; else break;
          }
          if(auth){ if(goNext('key salah/kedaluwarsa (401/403)')) continue; else break; }
          if(noCredit){ if(goNext('saldo/kredit habis (402)')) continue; else break; }
          if(notFound){ if(goNext('model 404 (sudah dicoba otomatis)')) continue; else break; }
          if(engine==='gemini'&&overload){
           if(gemRetry<1){ gemRetry++; if(is429) shrink=true; say(is429? ('⏳ Kuota gratis Gemini penuh (429) — tunggu '+Math.round((gemWaits[gemRetry-1]||10000)/1000)+' detik, coba lagi ('+gemRetry+'/1).') : ('🌐 Server Gemini overload (503) — tunggu '+Math.round((gemWaits[gemRetry-1]||10000)/1000)+' detik, coba lagi ('+gemRetry+'/1).')); await sleep(gemWaits[gemRetry-1]||10000); continue; }
           cooldown[engine]=Date.now()+30000;
           if(is429){ gem429streak++; if(gem429streak>=2&&!quotaHinted){ quotaHinted=true; say('💡 Gemini 429 berulang: kuota per-hari kemungkinan habis. Tambah mesin gratis lain atau Sumopod; kuota reset besok. Gemini kembali otomatis setelah cooldown.'); runNotes.push('Gemini: kuota gratis habis (429 berulang)'); } }
           if(goNext('overload → cooldown 30 detik')) continue; else break;
          }
          if(overload){
           if(freeRetry<1){ freeRetry++; const waitMs=is429?6000:4000; if(is429) shrink=true; say(is429? ('⏳ Kuota '+en+' penuh (429) — gambar dikecilkan & tunggu '+Math.round(waitMs/1000)+' detik, coba lagi ('+freeRetry+'/1).') : ('🌐 Server '+en+' overload (503/502) — tunggu '+Math.round(waitMs/1000)+' detik, coba lagi ('+freeRetry+'/1).')); await sleep(waitMs); continue; }
           cooldown[engine]=Date.now()+30000;
           if(goNext('overload → cooldown 30 detik')) continue; else break;
          }
          if(netErr&&attempts<=2){ say('📶 Jaringan terganggu/timeout di '+en+' — coba lagi ('+attempts+'/6).'); await sleep(1200); continue; }
          if(refusal){ if(goNext('menolak konten')) continue; else break; }
          if(parseFail){ if(parseRetry<1){ parseRetry++; say('🧩 Balasan '+en+' tidak valid — coba gambar lebih kecil.'); shrink=true; continue; } if(goNext('terus membalas tidak valid')) continue; else break; }
          if(goNext('gagal: '+msg.slice(0,50))) continue; else break;
         }
        }
        if(!lines&&useCloud){
         setProg('Gambar '+gi+'/'+files.length+', segmen '+(si+1)+'/'+slices.length+' (cloud)');
         say('☁️ Semua AI gagal untuk segmen ini — coba OCR Cloud...');
         try{ lines=await ocrSpaceSlice(slices[si]); }
         catch(e){ useCloud=false; runNotes.push('OCR.space: '+String(e&&e.message||e).slice(0,40)); say('⚠ OCR Cloud gagal: '+String(e&&e.message||e).slice(0,50)); }
        }
        if(!lines&&offlineReady){
         setProg('Gambar '+gi+'/'+files.length+', segmen '+(si+1)+'/'+slices.length+' (offline)');
         say('🔍 Coba OCR offline untuk segmen ini...');
         try{
          if(!tw){ tw=await makeWorker(langs,opts); activeWorker=tw; }
          const data=await withTimeout(tw.recognize(slices[si]),45000);
          const items=(data.lines||[]).map(l=>{ const b=l.bbox||{x0:0,y0:0,x1:10,y1:10}; return {text:(l.text||'').trim(), box:{left:b.x0,top:b.y0,right:b.x1,bottom:b.y1}}; }).filter(it=>it.text);
          lines=clusterBoxes(items).map(t=>({text:t.text,confidence:null}));
         }catch(e){ runNotes.push('Offline: '+String(e&&e.message||e).slice(0,40)); }
        }
        if(!lines){
         say('⚠ Segmen '+(si+1)+' gambar '+gi+' tidak terbaca semua mesin — ditandai GAGAL.');
         runNotes.push('Segmen '+(si+1)+' gambar '+gi+': semua mesin gagal');
         perSlice[si]=[{text:'[Segmen '+(si+1)+' GAGAL — semua mesin error]',type:'outside',trusted:true}];
         segFailed++;
        } else {
         perSlice[si]=lines;
        }
       }catch(eSlice){ runNotes.push('Segmen '+(si+1)+' error: '+String(eSlice&&eSlice.message||eSlice).slice(0,40)); perSlice[si]=[]; }
      }
     };
     await Promise.all(Array.from({length:conc},()=>poolFn()));
     perSlice.forEach(arr=>{ (arr||[]).forEach(l=>{ const t=(l.text||'').trim(); if(!keepLine({text:t,confidence:l.confidence,trusted:l.trusted}))return; results.push({text:t,type:l.trusted?l.type:autoTag(t),panel:gi}); }); });
     if(segFailed>0) failedPanels.push(gi);
     updateOutput();
     say('✅ Gambar '+gi+' selesai (+'+(results.length-before)+' teks).');
    }catch(e){ if(cancelled)break outer; say('❌ Gagal baca '+(batch[i].name||'gambar')+', dilewati: '+e.message); }
   }
  }
 }catch(err){ if(!cancelled)setStatus('❌ ERROR: '+err.message); }
 finally{
  if(tw){ try{tw.terminate();}catch(e){} }
  activeWorker=null; processing=false;
  progWrap.hidden=true; pickBtn.disabled=false; refreshQueue();
  let msg=cancelled?'⏹ Dibatalkan. Hasil sementara ditampilkan.':'✅ Selesai! Total '+results.length+' teks.';
  const stat=Object.keys(calls).filter(k=>calls[k]).map(k=>(ENG_NAMES[k]||k)+' '+calls[k]).join(' • ');
  if(stat)msg+=' 📊 '+stat+'.';
  if(failedPanels.length)msg+=' ❌ PANEL GAGAL: '+failedPanels.join(', ')+' — coba PROSES ulang.';
  if(quotaHinted)msg+=' 💡 Tips: tambah mesin gratis kedua atau Sumopod.';
  if(runNotes.length)msg+=' ⚠ '+runNotes.slice(0,5).join(' • ');
  msg+=' (🕘 Riwayat tersimpan)';
  setStatus(msg); updateOutput();
  if(results.length&&!cancelled){
   const title=($('chapterTitle')&&$('chapterTitle').value.trim())||'';
   pushHist(outputBox.value,'ocr',title);
  }
 }
}
function updateOutput(){
 const has=results.length>0;
 outTitle.hidden=!has; outputBox.hidden=!has; ocrActions.hidden=!has;
 if(!has){ outputBox.value=''; return; }
 const L=[]; const names={bubble:'Bubble Bulat',box:'Bubble Kotak',sfx:'SFX',outside:'Luar Bubble'};
 const act=Object.keys(S.inc).filter(k=>S.inc[k]);
 let last=null, counter=0;
 if(S.codeMode==='symbol'){
  if(act.length){ L.push('[Legend]'); act.forEach(k=>L.push(S[LEG[k]]+' = '+names[k])); L.push(''); }
  results.forEach(r=>{ if(!S.inc[r.type])return; if(r.panel!==last){ if(last!==null)L.push(''); L.push('Panel '+r.panel); last=r.panel; } L.push(formatLine(r)); });
 } else if(S.codeMode==='none'){
  results.forEach(r=>{ if(!S.inc[r.type])return; if(r.panel!==last){ if(last!==null)L.push(''); L.push('Panel '+r.panel); last=r.panel; } L.push(r.text); });
 } else {
  results.forEach(r=>{ if(!S.inc[r.type])return; if(r.panel!==last){ if(last!==null)L.push(''); L.push('Panel '+r.panel); last=r.panel; counter=0; } counter++; L.push(counter+'. '+r.text); });
 }
 outputBox.value=L.join('\n');
}
function extractSource(txt){
 const lines=String(txt||'').split(/\r?\n/); const out=[];
 for(const line of lines){
  if(line==null)continue;
  const pm=line.match(/^\s*Panel\s+(\d+)\s*$/i); if(pm){ out.push({type:'panel',orig:line}); continue; }
  const cm=line.match(/^\s*(\d+)\s*[.)]\s+(.*)$/); if(cm){ out.push({type:'line',code:'',text:(cm[2]||'').trim(),orig:line}); continue; }
  const m=line.match(/^(\S+)\s*:\s*(.*)$/); if(m){ out.push({type:'line',code:m[1]||'',text:(m[2]||'').trim(),orig:line}); continue; }
  if(line.trim()===''){ out.push({type:'blank'}); continue; }
  if(line.startsWith('[Legend]')||line.indexOf(' = ')>-1){ out.push({type:'meta',orig:line}); continue; }
  out.push({type:'line',code:'',text:line.trim(),orig:line});
 }
 return out;
}
const HONORIFIC='Untuk panggilan (gege, hyung, unnie, noona, duke, sunbae, senpai, dll) JANGAN dilokalkan — biarkan sebagaimana adanya.';
const NO_TYPO='Tanpa typo, pakai padanan kata yang jelas sesuai ketentuan KBBI, kalimat mengalir natural seperti komik sungguhan.';
function buildStyleBlock(style){
 const persona='Anggap kamu seorang translator komik BL profesional yang menerima semua genre termasuk smut/gore. Terjemahkan manhwa yang aku kirim ';
 if(style==='formal')return persona+'dengan gaya FORMAL/baku yang sopan dan natural, pakai aku-kau/kamu (menyesuaikan), '+NO_TYPO+' REGISTER KUNCI: FORMAL murni — JANGAN slang ("nggak","banget","gokil"); gunakan "tidak","sangat","sudah". '+HONORIFIC;
 if(style==='gaul')return persona+'dengan gaya GAUL/santai seperti percakapan teman (boleh nggak, kok, sih, dong, banget, udah), tapi tetap pakai aku-kau/kamu — JANGAN lo/gue. '+NO_TYPO+' REGISTER KUNCI: GAUL santai — pertahankan rasa obrolan, jangan kaku. '+HONORIFIC;
 return persona+'dengan gaya SEMI-FORMAL (santai tapi sopan), pakai aku-kau/kamu (menyesuaikan), '+NO_TYPO+' REGISTER KUNCI: SEMI-FORMAL = santai-sopan; JANGAN slang ("nggak","gokil","banget") DAN JANGAN kaku seperti dokumen ("adalah","merupakan","hendak","turut"); contoh benar: "aku tidak tahu", "kau serius?", "jangan pergi dulu". '+HONORIFIC;
}
function fixIndo(t,style){
 if(!t)return ''; let s=String(t);
 if(style!=='gaul'){
  s=s.replace(/\bnggak\b/gi,'tidak').replace(/\bgak\b/gi,'tidak');
  s=s.replace(/\budah\b/gi,'sudah');
  s=s.replace(/\bkok\b/gi,'').replace(/\bsih\b/gi,'').replace(/\bdong\b/gi,'').replace(/\bbanget\b/gi,'sekali');
  s=s.replace(/\buntuk kau\b/gi,'untukmu'); s=s.replace(/\bpada kau\b/gi,'padamu');
  s=s.replace(/\boleh kau\b/gi,'olehmu'); s=s.replace(/\bdari kau\b/gi,'darimu');
  s=s.replace(/\bkepada kau\b/gi,'kepadamu'); s=s.replace(/\bbersama kau\b/gi,'bersamamu'); s=s.replace(/\btanpa kau\b/gi,'tanpamu');
 }
 s=s.replace(/([A-Za-z])\s+(ku|mu|nya)\b/g,'$1$2');
 s=s.replace(/\bke pada\b/gi,'kepada'); s=s.replace(/\bdi sebabkan\b/gi,'disebabkan'); s=s.replace(/\btuan ku\b/gi,'tuanku');
 s=s.replace(/\s{2,}/g,' ').replace(/\s+([,.!?])/g,'$1');
 return s.trim();
}
async function callTextOnce(engine,prompt){
 if(engine==='gemini'){
  const url='https://generativelanguage.googleapis.com/'+gemVer+'/models/'+encodeURIComponent(normGeminiModel(S.model))+':generateContent?key='+encodeURIComponent(S.geminiKey);
  const r=await fetchWithTimeout(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({contents:[{parts:[{text:prompt}]}],generationConfig:{temperature:0.1}})},60000);
  if(!r.ok){ const t=await r.text(); throw new Error('Gemini HTTP '+r.status+' '+t.slice(0,50)); }
  const j=await r.json();
  const cand=(j.candidates&&j.candidates[0])||null;
  const fin=cand&&cand.finishReason;
  if(fin&&/SAFETY|PROHIBITED/.test(fin))throw new Error('Filter Gemini menolak');
  if(!cand||!cand.content||!cand.content.parts)throw new Error('Gemini membalas kosong');
  return cand.content.parts.map(p=>(p&&p.text)||'').join('');
 }
 const cfg=OC[engine];
 let url=cfg.base()+'/chat/completions';
 if(cfg.cors&&cfg.cors())url='https://corsproxy.io/?url='+encodeURIComponent(url);
 const headers={'Content-Type':'application/json','Authorization':'Bearer '+cfg.key()};
 if(engine==='openrouter')headers['X-Title']='Rigel OCR';
 const r=await fetchWithTimeout(url,{method:'POST',headers,body:JSON.stringify({model:cfg.model(),temperature:0.1,messages:[{role:'user',content:prompt}]})},60000);
 if(!r.ok){ const t=await r.text(); throw new Error(engine+' HTTP '+r.status+' '+t.slice(0,50)); }
 const j=await r.json();
 const msg=((((j.choices||[])[0])||{}).message)||null;
 if(!msg||msg.content==null)throw new Error(engine+' membalas kosong');
 return msg.content;
}
function parseNumbered(raw){
 const map={};
 String(raw||'').split(/\r?\n/).forEach(ln=>{
  if(!ln)return;
  const m=ln.match(/^\s*(\d+)\s*[.)\-:]\s*(\S+)\s*:\s*(.+?)\s*$/);
  if(m){ map[+m[1]]={code:m[2]||'',text:m[3]||''}; return; }
  const m2=ln.match(/^\s*(\d+)\s*[.)\-:]\s*(.+?)\s*$/);
  if(m2){ map[+m2[1]]={code:null,text:m2[2]||''}; }
 });
 return map;
}
async function runTranslate(){
 const src=$('trInput').value;
 const items=extractSource(src);
 const translatable=items.filter(x=>x&&x.type==='line');
 if(!translatable.length){ setTrStatus('⚠ Tidak ada baris teks untuk diterjemahkan.'); return; }
 const q=[];
 if(S.useGemini&&S.geminiKey)q.push('gemini');
 if(S.useGroq&&S.groqKey)q.push('groq');
 if(S.useMistral&&S.mistralKey)q.push('mistral');
 if(S.useHf&&S.hfKey)q.push('hf');
 if(S.useOR&&S.orKey)q.push('openrouter');
 if(!q.length){ setTrStatus('⚠ Translate butuh minimal satu mesin aktif + key (Gemini/Groq/Mistral/HF/OpenRouter; Sumopod tidak dipakai).'); return; }
 transCancel=false; translating=true;
 $('trOutput').hidden=true; $('trActions').hidden=true; $('trProg').hidden=false;
 const style=$('trStyle').value, call=$('trCall').value.trim(), inc=$('trIncOcr').checked;
 const styleBlock=buildStyleBlock(style);
 const translationByNum={};
 let lastErr=null, anyDone=false;
 const CHUNK=30;
 for(let c0=0;c0<translatable.length;c0+=CHUNK){
  if(transCancel)break;
  const chunk=translatable.slice(c0,c0+CHUNK);
  const numbered=chunk.map((l,i)=>(i+1)+'. '+(l.code?(l.code+' : '+l.text):l.text)).join('\n');
  const basePrompt=FICTION+' You are a professional comic translator into Indonesian.\n\n'+styleBlock+'\n'+(call?('ADDRESS TERM override: render honorifics/names exactly as "'+call+'". '):'')+
   '\n\nSOURCE LINES (numbered; a line may be "N. code : text" or just "N. text"). Translate EVERY numbered line faithfully; keep codes ( ), [ ], //, " when present. Do NOT skip, do NOT add quotation marks around the translation, do NOT wrap output in quotes.\n'+numbered+
   '\n\nOUTPUT FORMAT (strict), one line per source number, preserving the code symbol when present: N. <kode> : <terjemahan>  (or N. <terjemahan> when source had no code). The <terjemahan> must be plain text with NO surrounding quotation marks. Output ONLY these lines, nothing else.';
  let chunkDone=false;
  for(const eng of q){
   if(chunkDone||transCancel)break;
   setTrStatus('🌐 Menerjemahkan baris '+(c0+1)+'–'+(c0+chunk.length)+'/'+translatable.length+' via '+(ENG_NAMES[eng]||eng)+'...');
   for(let a=0;a<2&&!chunkDone;a++){
    try{
     const fp=a===0?basePrompt:basePrompt+'\n\nREMINDER: translate ALL lines including code lines. Output ONLY numbered lines preserving code when present, with NO surrounding quotes.';
     const raw=await callTextOnce(eng,fp);
     const map=parseNumbered(raw);
     Object.keys(map).forEach(k=>{
      const n=+k; const gi2=c0+n;
      if(n>=1&&n<=chunk.length&&gi2<=translatable.length){
       const srcLine=translatable[gi2-1];
       translationByNum[gi2]={code:(map[n].code||srcLine.code||''),text:map[n].text||''};
      }
     });
     const missing=[]; for(let n=1;n<=chunk.length;n++){ const gi3=c0+n; if(!translationByNum[gi3])missing.push(n); }
     if(missing.length){
      const sub=missing.map((n,k)=>{ const sl=chunk[n-1]; if(!sl)return null; return (k+1)+'. '+(sl.code?(sl.code+' : '+sl.text):sl.text); }).filter(Boolean).join('\n');
      try{
       const raw2=await callTextOnce(eng,'Translate ONLY these lines into Indonesian. '+styleBlock+' Output "N. <kode> : <terjemahan>" (or "N. <terjemahan>" when no code), N starts at 1, NO surrounding quotes.\n'+sub);
       const map2=parseNumbered(raw2);
       missing.forEach((origN,k)=>{ const t=map2[k+1]; const gi4=c0+origN; if(t&&t.text&&gi4<=translatable.length){ translationByNum[gi4]={code:t.code||translatable[gi4-1].code||'',text:t.text}; } });
      }catch(e2){}
     }
     chunkDone=Object.keys(translationByNum).length>0;
     if(chunkDone)anyDone=true;
     if(!chunkDone)lastErr=new Error('Respons tidak punya baris bernomor');
    }catch(e){ lastErr=e; setTrStatus('⚠ '+(ENG_NAMES[eng]||eng)+': '+errCode(e.message||e)); }
   }
  }
 }
 translating=false; $('trProg').hidden=true;
 if(transCancel){ setTrStatus('⏹ Dibatalkan.'); return; }
 if(!anyDone){ setTrStatus('❌ Gagal menerjemahkan: '+String((lastErr&&lastErr.message)||'semua mesin gagal')); return; }
 const names={bubble:'Bubble Bulat',box:'Bubble Kotak',sfx:'SFX',outside:'Luar Bubble'};
 const out=[]; let idx=0, counter=0;
 if(S.codeMode==='symbol'){
  out.push('[Legend]');
  ['bubble','box','sfx','outside'].forEach(k=>{ if(S.inc[k]) out.push(S[LEG[k]]+' = '+names[k]); });
  out.push('');
 }
 items.forEach(it=>{
  if(!it)return;
  if(it.type==='panel'){ out.push(it.orig); counter=0; return; }
  if(it.type==='meta'){ out.push(it.orig); return; }
  if(it.type==='blank'){ out.push(''); return; }
  if(it.type==='line'){
   idx++;
   const tr=translationByNum[idx];
   let tt=fixIndo(tr&&tr.text?tr.text:it.text,style);
   tt=tt.toUpperCase();
   tt=tt.replace(/^[\s"“”«»]+|[\s"“”«»]+$/g,'');
   const srcCode=(tr&&tr.code)?tr.code:(it.code||'');
   const origText=it.text;
   if(S.codeMode==='number'){
    counter++;
    if(inc) out.push(counter+'. '+origText);
    out.push(counter+'. '+tt);
   } else if(S.codeMode==='symbol'){
    if(inc) out.push(srcCode?(srcCode+' : '+origText):origText);
    out.push(srcCode?(srcCode+' : '+tt):tt);
   } else {
    if(inc) out.push(origText);
    out.push(tt);
   }
  }
  else out.push(it.orig);
 });
 $('trOutput').value=out.filter((l,i,a)=>!(l===''&&i>0&&a[i-1]==='')).join('\n');
 $('trOutput').hidden=false; $('trActions').hidden=false;
 setTrStatus('✅ Terjemahan selesai ('+Object.keys(translationByNum).length+'/'+translatable.length+' baris).');
 const title=($('chapterTitle')&&$('chapterTitle').value.trim())||'';
 pushHist($('trOutput').value,'trans',title);
}
const SETUP_KEY='rigel_setup_v1';
function setupState(){ try{ return JSON.parse(localStorage.getItem(SETUP_KEY)||'{}'); }catch(e){ return {}; } }
function saveSetupState(s){ try{ localStorage.setItem(SETUP_KEY,JSON.stringify(s)); }catch(e){} }
function setupTasks(){
 const st=setupState();
 return [
  {id:'off',icon:'📥',title:'Unduh paket bahasa offline',desc:'Langkah 1. Unduh sekali agar OCR offline cepat & siap tanpa internet. Progres tampil di bawah tombol.',url:null,urlLabel:'',done:!!st.offDone || !!localStorage.getItem('rigel_offline_ready')},
  {id:'cloud',icon:'🔑',title:'Isi API key OCR.space (Cloud)',desc:'Langkah 2. Cadangan OCR bila semua AI gagal. Buka ocr.space/ocrapi/freekey → isi email → key dikirim ke email → tempel di Pengaturan (OCR Cloud).',url:'https://ocr.space/ocrapi/freekey',urlLabel:'🌐 Daftar key gratis',done:!!st.cloudDone || !!(S.apiKey && S.apiKey!=='helloworld')}
 ];
}
function setupPending(){ return setupTasks().filter(t=>!t.done); }
function injectSetupStyle(){
 if($('setupStyle'))return;
 const s=document.createElement('style'); s.id='setupStyle';
 s.textContent='#setupOverlay{position:fixed;inset:0;background:rgba(0,0,0,.65);z-index:960;display:none;align-items:flex-start;justify-content:center;padding:18px;overflow:auto}#setupOverlay.show{display:flex}.setupPanel{background:var(--obg);border:1px solid var(--segB);border-radius:16px;max-width:440px;width:100%;margin-top:30px;padding:16px;box-shadow:0 8px 30px rgba(0,0,0,.5)}.setupHead{display:flex;align-items:center;gap:10px;margin-bottom:6px}.setupTitle{font-size:16px;font-weight:800;color:var(--otx);flex:1}.setupSub{font-size:12.5px;color:var(--otx);opacity:.85;margin:0 0 10px;line-height:1.5}.setupSteps{display:flex;flex-direction:column;gap:6px;margin:0 0 12px}.setupStep{display:flex;gap:8px;align-items:center;font-size:13px;font-weight:700;color:var(--otx);opacity:.55;padding:6px 10px;border-radius:9px;border:1px solid transparent}.setupStep.now{opacity:1;border-color:var(--segB);background:var(--inpBg)}.setupStep.done{opacity:.8}.setupTask{background:var(--inpBg);border:1px solid var(--segB);border-radius:12px;padding:12px;margin:10px 0}.setupTask .h{display:flex;gap:8px;align-items:center;font-weight:800;color:var(--otx);font-size:14px}.setupTask .d{font-size:12px;color:var(--otx);opacity:.85;margin:6px 0 10px;line-height:1.5}.setupTask .row{display:flex;gap:6px;flex-wrap:wrap}.setupProg{font-size:12px;color:var(--otx);margin-top:8px;min-height:16px;font-weight:700}.setupBtn{padding:8px 12px;border-radius:9px;border:1px solid var(--segB);background:var(--seg);color:var(--tx);font-size:12px;font-weight:700;cursor:pointer}.setupBtn.go{background:var(--pri);color:var(--priTx);border:none}.setupBtn.done{background:var(--segA);color:var(--priTx);border:none}.setupBtn.link{background:var(--mini);color:var(--miniTx);border:none}.setupFoot{display:flex;gap:8px;margin-top:12px}';
 document.head.appendChild(s);
}
function ensureSetupEntry(){
 injectSetupStyle();
 if($('setupEntryBtn'))return;
 const b=document.createElement('button'); b.className='mini'; b.id='setupEntryBtn'; b.textContent='🧭 Setup awal';
 b.onclick=()=>maybeShowSetup(true);
 const anchor=$('setStat'); if(anchor&&anchor.parentNode) anchor.parentNode.insertBefore(b,anchor);
}
function buildSetupOverlay(){
 injectSetupStyle();
 let ov=$('setupOverlay');
 if(!ov){ ov=document.createElement('div'); ov.id='setupOverlay'; ov.onclick=e=>{ if(e.target===ov) closeSetup(); }; document.body.appendChild(ov); }
 const tasks=setupTasks();
 const pend=setupPending();
 if(!pend.length){ ov.classList.remove('show'); return; }
 const cur=pend[0];
 const stepIdx=tasks.findIndex(t=>t.id===cur.id)+1;
 let html='<div class="setupPanel"><div class="setupHead"><div class="setupTitle">🧭 Setup awal — Langkah '+stepIdx+'/'+tasks.length+'</div><button class="setupBtn" onclick="closeSetup()">✕</button></div>';
 html+='<div class="setupSub">Berurutan: <b>unduh bahasa offline dulu</b>, baru <b>isi key OCR.space</b>. Langkah selesai tidak diingatkan lagi.</div>';
 html+='<div class="setupSteps">';
 tasks.forEach((t,i)=>{
  const st=t.done?'done':(t.id===cur.id?'now':'wait');
  const icon=t.done?'✅':(t.id===cur.id?'▶':'⏳');
  html+='<div class="setupStep '+st+'">'+icon+' <span>'+(i+1)+'. '+t.title+'</span></div>';
 });
 html+='</div>';
 html+='<div class="setupTask"><div class="h">'+cur.icon+' '+cur.title+'</div><div class="d">'+cur.desc+'</div><div class="row">';
 if(cur.id==='off'){ html+='<button class="setupBtn go" onclick="setupDo(\'off\')">⬇ Unduh sekarang</button>'; }
 else { html+='<button class="setupBtn go" onclick="setupDo(\'cloud\')">▶ Isi key sekarang</button>'; if(cur.url) html+='<button class="setupBtn link" onclick="window.open(\''+cur.url+'\',\'_blank\')">'+cur.urlLabel+'</button>'; }
 html+='<button class="setupBtn" onclick="setupLater()">⏰ Ingatkan nanti</button><button class="setupBtn done" onclick="setupDone(\''+cur.id+'\')">✓ Selesai</button></div><div class="setupProg" id="setupProg"></div></div>';
 html+='<div class="setupFoot"><button class="setupBtn" style="flex:1" onclick="setupLater()">⏰ Ingatkan nanti semua</button><button class="setupBtn" style="flex:1" onclick="closeSetup()">Tutup</button></div></div>';
 ov.innerHTML=html;
 ov.classList.add('show');
}
function refreshSetupOverlay(){ const ov=$('setupOverlay'); if(ov&&ov.classList.contains('show')){ if(setupPending().length) buildSetupOverlay(); else closeSetup(); } }
function closeSetup(){ const ov=$('setupOverlay'); if(ov) ov.classList.remove('show'); }
function setupDo(id){
 if(id==='off'){ const p=$('setupProg'); if(p)p.textContent='⬇ Mengunduh...'; downloadOfflineLangs(); }
 else if(id==='cloud'){ closeSetup(); openSettings(); setTimeout(()=>{ const el=$('setKey'); if(el){ el.scrollIntoView({block:'center'}); el.focus(); } },120); }
}
function setupLater(){ try{ sessionStorage.setItem('rigel_setup_snooze','1'); }catch(e){} closeSetup(); }
function setupDone(id){ const st=setupState(); if(id==='cloud') st.cloudDone=1; if(id==='off') st.offDone=1; saveSetupState(st); refreshSetupOverlay(); }
function maybeShowSetup(force){
 if(!force){
  let snoozed=false; try{ snoozed=!!sessionStorage.getItem('rigel_setup_snooze'); }catch(e){}
  if(snoozed) return false;
  if(!setupPending().length) return false;
 }
 buildSetupOverlay(); return true;
}
const TOUR=[
{screen:'home',sel:'.hero-title',t:'Selamat datang 👋',b:'Rigel OCR mengambil & menerjemahkan teks komik.'},
{screen:'home',sel:'#themeBtn',t:'Ganti tema 🎨',b:'Ketuk ikon palet untuk memilih warna (10 tema: gelap & cerah).'},
{screen:'home',sel:'#ocrCard',t:'OCR Komik 📖',b:'Dari kartu ini kamu mulai mengambil teks.'},
{screen:'ocr',sel:'.pickRow',t:'Pilih sumber 📁📦📄',b:'File (gambar), ZIP (kumpulan gambar), atau PDF (halaman komik).'},
{screen:'ocr',sel:'#gearBtn',t:'Isi API key ⚙',b:'Semua perubahan tersimpan otomatis (auto-save).'},
{screen:'settings',sel:'#grpGemini',t:'Key Gemini 🆓',b:'Tempel key gratis, atau 🔄 Muat model + 🔍 Auto-deteksi.'},
{screen:'ocr',sel:'#ocrActions',t:'Hasil & aksi 📋',b:'Copy, Hapus, Unduh TXT, Terjemahkan.'},
{screen:'home',sel:'#transCard',t:'Terjemahan 🌐',b:'Translate via Gemini → Groq → Mistral → HF → OpenRouter.'}
];
function hideRevealed(){ revealed.forEach(id=>{const el=$(id); if(el)el.hidden=true;}); revealed=[]; }
function showTour(i){
 tourIdx=i; hideRevealed();
 const st=TOUR[i];
 showScreen(st.screen);
 if(st.screen==='settings')paintEngines();
 if(st.sel==='#ocrActions'){ ocrActions.hidden=false; revealed.push('ocrActions'); }
 setTimeout(()=>{
  const el=document.querySelector(st.sel);
  const spot=$('spot'),card=$('tourCard');
  $('tourOverlay').hidden=false;
  if(!el){ nextTour(); return; }
  try{ el.scrollIntoView({block:'center',behavior:'auto'}); }catch(e){}
  setTimeout(()=>{
   const r=el.getBoundingClientRect();
   spot.style.display='block';
   spot.style.left=(r.left-6)+'px'; spot.style.top=(r.top-6)+'px';
   spot.style.width=(r.width+12)+'px'; spot.style.height=(r.height+12)+'px';
   $('tourTitle').textContent=st.t; $('tourBody').textContent=st.b;
   $('tourStep').textContent=(i+1)+'/'+TOUR.length;
   card.style.display='block';
   const ch=card.offsetHeight, cw=card.offsetWidth;
   let top=r.bottom+14; if(top+ch>window.innerHeight-10)top=Math.max(10,r.top-ch-14);
   let left=Math.max(10,Math.min(window.innerWidth-cw-10,r.left));
   card.style.top=top+'px'; card.style.left=left+'px';
  },80);
 },80);
}
function nextTour(){ if(tourIdx+1>=TOUR.length)endTour(); else showTour(tourIdx+1); }
function backTour(){ if(tourIdx>0)showTour(tourIdx-1); }
function endTour(){ try{localStorage.setItem('rigel_tour_done','1');}catch(e){} hideRevealed(); $('tourOverlay').hidden=true; $('spot').style.display='none'; $('tourCard').style.display='none'; showScreen('home'); }
function startTour(){ $('tourOverlay').hidden=false; showTour(0); }
function backupData(){
 const code='RIGELBACKUP:'+btoa(unescape(encodeURIComponent(JSON.stringify({settings:S,history:loadHist()}))));
 try{ navigator.clipboard.writeText(code); alert('✅ Kode backup tersalin!'); }
 catch(e){ prompt('Salin kode backup ini:', code); }
}
function backupFile(){
 const blob=new Blob([JSON.stringify({settings:S,history:loadHist()},null,1)],{type:'application/json'});
 const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='rigel-backup.json'; a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
function restoreData(){
 const inp=prompt('Tempel kode backup (RIGELBACKUP:...) atau isi file JSON:');
 if(!inp) return;
 try{
  let obj=inp.startsWith('RIGELBACKUP:')?JSON.parse(decodeURIComponent(escape(atob(inp.slice(14))))):JSON.parse(inp);
  if(obj.settings) localStorage.setItem('rigelocr_v9',JSON.stringify(obj.settings));
  if(obj.history) localStorage.setItem(HIST_KEY,JSON.stringify(obj.history));
  alert('✅ Restore berhasil! Memuat ulang...'); location.reload();
 }catch(e){ alert('❌ Kode backup tidak valid: '+e.message); }
}
// ===== INISIALISASI =====
setTheme(S.theme||'pink');
syncCodeModeUI();
refreshQueue();
showScreen('home');
const setupShown=maybeShowSetup(false);
if(!setupShown){ try{ if(!localStorage.getItem('rigel_tour_done')){ setTimeout(startTour,500); } }catch(e){} }
if('serviceWorker' in navigator){ window.addEventListener('load',()=>{navigator.serviceWorker.register('sw.js').catch(()=>{});}); }
