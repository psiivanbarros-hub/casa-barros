{
const $=s=>document.querySelector(s);
const SB_URL='https://vsswgtntkxcwnvfalhya.supabase.co';
const SB_KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZzc3dndG50a3hjd252ZmFsaHlhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY5Njg0NzIsImV4cCI6MjExMjU0NDQ3Mn0.pypJDQ5RpMrI8zvtKznyw-Uyxk1iAo4qldTehcVHwhw';
const VAPID='BHMtP2h-u1uBxSWyGwzCX7lMMcvc67BSLurma9q0chjZIrBCFJ5BrzkMvYzc_-E3vwJdpn1eJxMKYc25xxJrASs';
const pad=n=>String(n).padStart(2,'0');
const iso=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const parse=s=>{const[a,b,c]=s.split('-').map(Number);return new Date(a,b-1,c)};
const addDays=(s,n)=>{const d=parse(s);d.setDate(d.getDate()+n);return iso(d)};
const today=()=>iso(new Date());
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const P={ivan:'Ivan',joyce:'Joyce',ambos:'Os dois',claude:'Claude',ia:'Claude'};
const R={'':'Não repete',d:'Todo dia',s:'Toda semana',m:'Todo mês'};
const CATS=['Casa','Contas','Saúde','Compromissos','Mercado','Lazer','Outros'];
const RC={'':'Não repete',m:'Todo mês',a:'Todo ano'};
const brl=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
const money=v=>brl.format(+v||0);
const dm=d=>d?d.slice(8,10)+'/'+d.slice(5,7):'';
function parseValor(v){v=String(v||'').replace(/[^\d,.-]/g,'');if(!v)return 0;if(v.includes(','))v=v.replace(/\./g,'').replace(',','.');else if((v.match(/\./g)||[]).length>1)v=v.replace(/\./g,'');const n=Math.round(parseFloat(v)*100)/100;return isFinite(n)&&n>=0?Math.min(n,9999999):0}
const fLong=new Intl.DateTimeFormat('pt-BR',{weekday:'long',day:'numeric',month:'long'});
const fShort=new Intl.DateTimeFormat('pt-BR',{weekday:'short',day:'numeric',month:'short'});
const fMonth=new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric'});
const ls={get(k,d){try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}}};

const S={tarefas:new Map(),compras:new Map(),mensagens:new Map(),contas:new Map(),sempre:new Map(),avisos:new Map(),viagens:new Map(),viagem_itens:new Map()};
const undos={};let thinking=false,aUndo=null,abusy=false;
let sb=null,me='',mode='loading',editing=null,undoFn=null,tt,shownDay=today(),forceBottom=false,pushOn=false;
let seen=+ls.get('casa.seen',0)||0;
const prefs=ls.get('casa.prefs',{})||{};
let snd=prefs.snd!==false,who=['todos','ivan','joyce'].includes(prefs.who)?prefs.who:'todos',view='hoje',sel=today(),cur=today().slice(0,7),q='';
const savePrefs=()=>ls.set('casa.prefs',{who,snd,meses:prefs.meses||{}});

$('#fc').innerHTML='<option value="">Nenhuma</option>'+CATS.map(c=>`<option>${c}</option>`).join('');
$('#fr').innerHTML=Object.entries(R).map(([k,v])=>`<option value="${k}">${v}</option>`).join('');

const CORES=[['vermelho','#d64b3f','Vermelho'],['laranja','#e98a2f','Laranja'],['amarelo','#d9aa1e','Amarelo'],['verde','#3b9a5a','Verde'],['azul','#3a78d0','Azul'],['roxo','#8457c9','Roxo'],['rosa','#df5c97','Rosa'],['cinza','#7d838c','Cinza']];
const CORMAP=Object.fromEntries(CORES.map(c=>[c[0],c[1]]));
const corSt=t=>t.cor&&CORMAP[t.cor]?` style="--pc:${CORMAP[t.cor]}"`:'';
function clean(col,id,o){
  const by=['ivan','joyce'].includes(o.by)?o.by:'';
  const P3=v=>['ivan','joyce','ambos'].includes(v)?v:'ambos',D=v=>/^\d{4}-\d\d-\d\d$/.test(v)?v:'';
  if(col==='compras')return{id,t:String(o.t||''),done:!!o.done,ct:+o.ct||0,by};
  if(col==='sempre')return{id,t:String(o.t||''),ct:+o.ct||0};
  if(col==='viagens')return{id,nome:String(o.nome||'').slice(0,80),destino:String(o.destino||'').slice(0,80),inicio:D(o.inicio),fim:D(o.fim),comida:Math.round((+o.comida||0)*100)/100,pessoas:Math.max(1,Math.min(20,parseInt(o.pessoas)||2)),notas:String(o.notas||'').slice(0,2000),ct:+o.ct||0,by};
  if(col==='viagem_itens'){const inf={},src=o.info&&typeof o.info==='object'?o.info:{};for(const k of ['de','para','loc','cod','tel','link','n'])if(src[k])inf[k]=String(src[k]).slice(0,600);
    return{id,v:String(o.v||''),tipo:['voo','hosp','transfer','passeio','gasto','mala'].includes(o.tipo)?o.tipo:'passeio',t:String(o.t||'').slice(0,140),d:D(o.d),h:/^\d\d:\d\d$/.test(o.h)?o.h:'',d2:D(o.d2),h2:/^\d\d:\d\d$/.test(o.h2)?o.h2:'',valor:Math.round((+o.valor||0)*100)/100,local:String(o.local||'').slice(0,200),info:inf,feito:!!o.feito,ct:+o.ct||0,by}}
  if(col==='avisos')return{id,t:String(o.t||'').slice(0,140),ate:D(o.ate),ct:+o.ct||0,by};
  if(col==='contas')return{id,t:String(o.t||''),valor:Math.round((+o.valor||0)*100)/100,venc:D(o.venc),r:['m','a'].includes(o.r)?o.r:'',p:P3(o.p),n:String(o.n||''),pago:!!o.pago,pagoEm:+(o.pagoEm??o.pago_em)||0,ct:+o.ct||0,by};
  if(col==='mensagens')return{id,a:['ivan','joyce','claude','ia'].includes(o.a)?o.a:'ivan',by,t:String(o.t||'').slice(0,4000),ts:+o.ts||0,ch:Array.isArray(o.ch)?o.ch.slice(0,40).map(String):[]};
  return{id,t:String(o.t||''),d:/^\d{4}-\d\d-\d\d$/.test(o.d)?o.d:'',h:/^\d\d:\d\d$/.test(o.h)?o.h:'',hf:/^\d\d:\d\d$/.test(o.hf)&&/^\d\d:\d\d$/.test(o.h)&&o.hf>o.h?o.hf:'',p:['ivan','joyce','ambos'].includes(o.p)?o.p:'ambos',c:String(o.c||''),r:['d','s','m'].includes(o.r)?o.r:'',k:['t','e','te'].includes(o.k)?o.k:'te',av:/^(-|\d+(,\d+)*)?$/.test(o.av||'')?String(o.av||''):'',n:String(o.n||''),cor:CORMAP[o.cor]?o.cor:'',done:!!o.done,doneAt:+(o.doneAt??o.done_at)||0,ct:+o.ct||0,by};
}
const toRow=(col,o)=>col==='tarefas'?{id:o.id,t:o.t,d:o.d,h:o.h,hf:o.hf,av:o.av,k:o.k,p:o.p,c:o.c,r:o.r,n:o.n,cor:o.cor||'',done:o.done,done_at:o.doneAt,ct:o.ct,by:o.by,updated_at:new Date().toISOString()}
  :col==='compras'?{id:o.id,t:o.t,done:o.done,ct:o.ct,by:o.by}
  :col==='sempre'?{id:o.id,t:o.t,ct:o.ct}
  :col==='avisos'?{id:o.id,t:o.t,ate:o.ate,ct:o.ct,by:o.by}
  :col==='viagens'?{id:o.id,nome:o.nome,destino:o.destino,inicio:o.inicio,fim:o.fim,comida:o.comida,pessoas:o.pessoas,notas:o.notas,ct:o.ct,by:o.by,updated_at:new Date().toISOString()}
  :col==='viagem_itens'?{id:o.id,v:o.v,tipo:o.tipo,t:o.t,d:o.d,h:o.h,d2:o.d2,h2:o.h2,valor:o.valor,local:o.local,info:o.info,feito:o.feito,ct:o.ct,by:o.by,updated_at:new Date().toISOString()}
  :col==='contas'?{id:o.id,t:o.t,valor:o.valor,venc:o.venc,r:o.r,p:o.p,n:o.n,pago:o.pago,pago_em:o.pagoEm,ct:o.ct,by:o.by,updated_at:new Date().toISOString()}
  :{id:o.id,a:o.a,by:o.by,t:o.t,ts:o.ts,ch:o.ch};

let cacheT;
function saveCache(){clearTimeout(cacheT);cacheT=setTimeout(()=>{const j={me};for(const col in S)j[col]=[...S[col].values()];ls.set('casa.cache',j)},400)}
function loadCache(){const j=ls.get('casa.cache',null);if(!j||j.me!==me)return false;for(const col in S){S[col].clear();for(const o of j[col]||[])S[col].set(o.id,clean(col,o.id,o))}return true}

/* fila offline: toda alteração fica guardada no aparelho até o servidor confirmar */
const localIds=new Set();
let shopNew=[],shopNT;
let fila=ls.get('casa.fila',[]),emVoo=null,flushing=false,offAviso=false,flushT=0;
if(!Array.isArray(fila))fila=[];
const pendente=(col,id)=>fila.some(x=>x.k===col+'/'+id);
const semRede=e=>!navigator.onLine||(/fetch|network|load failed|timed? ?out|abort/i.test(String(e&&(e.message||e)))&&!(e&&e.code));
function filaSave(){ls.set('casa.fila',fila);syncUI()}
/* op: put = item inteiro (novo ou restaurado) · upd = só os campos que mudaram · del = excluir */
function enfileira(col,id,op,row,novo){const k=col+'/'+id,meus=fila.filter(x=>x.k===k&&x!==emVoo);
  if(op==='upd'){const u=meus[meus.length-1];if(u&&u.op!=='del'){u.row={...u.row,...row};filaSave();flush();return}}
  else{const criando=meus.some(x=>x.novo&&x.op==='put');fila=fila.filter(x=>!meus.includes(x));if(op==='del'&&criando){filaSave();return}novo=novo||criando}
  fila.push({k,col,id,op,row,novo:!!novo});filaSave();flush()}
/* campos (no formato do banco) que mudaram em relação à versão de partida */
function mudancas(col,o,base){const a=toRow(col,o),b=toRow(col,base),p={};for(const k in a)if(k!=='id'&&k!=='updated_at'&&JSON.stringify(a[k])!==JSON.stringify(b[k]))p[k]=a[k];return p}
function notifyNovo(col,id){if(col==='compras'){shopNew.push(id);clearTimeout(shopNT);shopNT=setTimeout(()=>{avisar('compra',shopNew);shopNew=[]},3000)}
  else if(col==='avisos')avisar('aviso',[id]);
  else if(col==='tarefas'||col==='mensagens'||col==='contas')avisar(col==='tarefas'?'tarefa':col==='contas'?'conta':'mensagem',[id])}
async function flush(){if(flushing||!sb||!me||!fila.length){syncUI();return}flushing=true;let caiu=false;
  try{while(fila.length){const it=emVoo=fila[0];let error=null,linha;
      try{({error}=it.op==='del'?await sb.from(it.col).delete().eq('id',it.id):it.op==='upd'?await sb.from(it.col).update(it.row).eq('id',it.id).select('*').then(r=>{linha=r.error?undefined:(r.data||[])[0]||null;return r}):await sb.from(it.col).upsert(it.row))}catch(e){error=e}
      emVoo=null;
      if(error&&semRede(error)){caiu=true;break}
      const j=fila.indexOf(it);if(j>=0)fila.splice(j,1);filaSave();
      if(error){console.error(error);toast('Não foi possível salvar uma alteração.');setTimeout(loadAll,1500);continue}
      if(it.novo&&it.op==='put')notifyNovo(it.col,it.id);
      if(it.op==='upd'&&linha!==undefined)confirmado(it,linha)}}
  finally{emVoo=null;flushing=false}
  if(caiu){if(!offAviso){offAviso=true;toast('Sem internet. Fica guardado no celular e eu envio quando a conexão voltar.')}clearTimeout(flushT);flushT=setTimeout(flush,30000)}
  else if(offAviso&&!fila.length){offAviso=false;toast('Conexão de volta. Tudo sincronizado.')}
  syncUI()}
/* depois de salvar só o que mudou, fica valendo a versão do servidor; se não existe mais, foi excluído pelo outro */
function confirmado(it,linha){if(!linha)fila=fila.filter(x=>!(x.k===it.k&&x.op==='upd'));if(pendente(it.col,it.id))return filaSave();const at=S[it.col].get(it.id);
  if(!linha){filaSave();if(!at)return;S[it.col].delete(it.id);toast('Esse item já tinha sido excluído')}
  else{const o=clean(it.col,it.id,linha);if(!at||JSON.stringify(at)===JSON.stringify(o))return;S[it.col].set(it.id,o)}
  saveCache();render()}
function syncUI(){const el=$('#sync');if(!el)return;if(fila.length){el.className='pend';el.title=fila.length+(fila.length>1?' alterações esperando':' alteração esperando')+' a internet'}
  else if(el.className==='pend'){el.className='ok';el.title=''}}
function put(col,obj,opt){let o=clean(col,obj.id,obj);localIds.add(o.id);const at=S[col].get(o.id);
  if(at&&!(opt&&opt.novo)){const b=opt&&opt.base&&opt.base.id===o.id?opt.base:at,p=mudancas(col,o,b);if(!Object.keys(p).length)return render();
    o=clean(col,o.id,{...toRow(col,at),...p});S[col].set(o.id,o);render();saveCache();if('updated_at'in toRow(col,o))p.updated_at=new Date().toISOString();return enfileira(col,o.id,'upd',p)}
  S[col].set(o.id,o);render();saveCache();enfileira(col,o.id,'put',toRow(col,o),opt&&opt.novo)}
function del(col,id){S[col].delete(id);render();saveCache();enfileira(col,id,'del',null,false)}
function avisar(tipo,ids){if(!ids.length)return;sb.functions.invoke('push',{body:{tipo,ids}}).catch(()=>{})}

function toast(msg,undo){$('#toastMsg').textContent=msg;undoFn=undo||null;$('#undo').hidden=!undo;$('#toast').classList.add('on');clearTimeout(tt);tt=setTimeout(()=>$('#toast').classList.remove('on'),undo?6500:2800)}
function setStatus(cls){$('#sync').className=fila.length?'pend':(cls||'');if(fila.length)syncUI()}

const isTask=t=>t.k!=='e',isEvent=t=>t.k!=='t';
const mine=t=>who==='todos'||t.p===who||t.p==='ambos';
const byTime=(a,b)=>(a.d||'9999').localeCompare(b.d||'9999')||(a.h||'99').localeCompare(b.h||'99')||a.ct-b.ct;
function relDay(d){const td=today();if(d===td)return'Hoje';if(d===addDays(td,1))return'Amanhã';if(d===addDays(td,-1))return'Ontem';return fShort.format(parse(d)).replace(/\./g,'')}
function nextDate(d,r){if(r==='d')return addDays(d,1);if(r==='s')return addDays(d,7);const x=parse(d),day=x.getDate();x.setDate(1);x.setMonth(x.getMonth()+1);const dim=new Date(x.getFullYear(),x.getMonth()+1,0).getDate();x.setDate(Math.min(day,dim));return iso(x)}
const AVPAD=[30,0];const avList=t=>!t.av?AVPAD:t.av==='-'?[]:t.av.split(',').map(Number);
const hora=t=>t.h?(t.hf?t.h+' às '+t.hf:t.h):'';
const when=t=>t.d?relDay(t.d)+(t.h?(t.hf?' das '+t.h+' às '+t.hf:' às '+t.h):''):'sem data';

function arow(t){const m=[];if(t.c)m.push(esc(t.c));if(t.r)m.push('↻ '+R[t.r]);if(t.n)m.push('nota');
  return`<li class="task arow p-${t.p} ${t.done?'done':''} ${t.cor?'cc':''}"${corSt(t)} data-id="${esc(t.id)}"><span class="ahora">${t.h?esc(t.h)+(t.hf?`<small>até ${esc(t.hf)}</small>`:''):'Dia todo'}</span><button class="body" data-act="edit"><span class="tt">${esc(t.t)}</span>${m.length?`<span class="meta">${m.join(' · ')}</span>`:''}</button><span class="who">${esc(P[t.p])}</span></li>`}
function row(t,ctx){const m=[];if(t.h)m.push(hora(t));if(t.d&&ctx!=='day')m.push(relDay(t.d));if(t.c)m.push(esc(t.c));if(t.r)m.push('↻ '+R[t.r]);if(t.n)m.push('nota');
  return`<li class="task p-${t.p} ${t.done?'done':''} ${t.cor?'cc':''}"${corSt(t)} data-id="${esc(t.id)}"><button class="chk" data-act="toggle" aria-label="${t.done?'Desmarcar':'Concluir'}: ${esc(t.t)}"></button><button class="body" data-act="edit"><span class="tt">${esc(t.t)}</span>${m.length?`<span class="meta">${m.join(' · ')}</span>`:''}</button><span class="who">${esc(P[t.p])}</span></li>`}
function sec(title,list,ctx,cls){if(!list.length)return'';return`<h2 class="sec ${cls||''}">${title} <span>${list.length}</span></h2><ul class="list">${list.map(t=>row(t,ctx)).join('')}</ul>`}
const loading=()=>mode==='loading'?'<p class="empty">Carregando…</p>':'';

let hFeitasOpen=false,hSem=null;
function vHoje(){if(mode==='loading')return void($('#hoje').innerHTML=loading());
  const td=today(),todas=[...S.tarefas.values()].filter(mine),all=todas.filter(isTask);
  const ag=todas.filter(t=>t.k==='e'&&t.d===td).sort(byTime);
  const over=all.filter(t=>!t.done&&t.d&&t.d<td).sort(byTime),tod=all.filter(t=>t.d===td).sort(byTime);
  const open=tod.filter(t=>!t.done),done=tod.filter(t=>t.done),n=tod.length,k=done.length;
  const shop=[...S.compras.values()].filter(x=>!x.done).length;
  const livre=!n&&!ag.length,prox=livre?proximos(td):[];
  const vg=vgHojeSel(td),vgOn=!!vg&&td>=vg.inicio,vgIds=new Set();if(vgOn)vItens(vg.id).forEach(x=>vgIds.add('vg-'+x.id).add('vg-'+x.id+'-s'));
  const agl=ag.filter(t=>!vgIds.has(t.id));
  // tarefas do dia: título com anel de progresso; as concluídas ficam recolhidas numa linha
  const C=43.98,anel=`<svg class="anel" viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="7"/><circle class="on" cx="9" cy="9" r="7" stroke-dasharray="${(n?k/n*C:0).toFixed(2)} ${C}"/></svg>`;
  const tarefasHj=n?`<h2 class="sec thj ${k===n?'fim':''}"><b>Tarefas de hoje</b><span>${k===n?'Tudo feito':`${k} de ${n}`}</span>${anel}</h2>`
    +(open.length?`<ul class="list">${open.map(t=>row(t,'day')).join('')}</ul>`:'')
    +(k?`<details class="old feitas" id="hfeitas" ${hFeitasOpen?'open':''}><summary>${k} ${k>1?'concluídas':'concluída'}</summary><ul class="list">${done.map(t=>row(t,'day')).join('')}</ul></details>`:''):'';
  $('#hoje').innerHTML=semana(td)+mural(td)
   +sec('Atrasadas',over,'list','warn')+tarefasHj
   +(agl.length?`<h2 class="sec">Agenda de hoje <span>${agl.length}</span></h2><ul class="list">${agl.map(arow).join('')}</ul>`:'')
   +(livre?`<div class="hero"><p class="big">Dia livre</p>`
     +(prox.length?`<p class="sub">nada marcado para hoje. Próximos:</p><ul class="prox">${prox.map(t=>`<li><button data-sday="${t.d}"${corSt(t)} class="p-${t.p}"><span class="pq"><span>${esc(relDay(t.d))}${t.h?' · '+esc(t.h):''}</span><span class="pw">${esc(P[t.p])}</span></span><span class="pt">${esc(t.t)}</span></button></li>`).join('')}</ul>`
       :'<p class="sub">nada marcado para hoje. Toque em + para adicionar.</p>')+'</div>':'')
   +(vg?vgHoje(vg,td):'')
   +hojeCards(td)
   +`<button class="shopcard" data-go="compras"><span>${shop?`${shop} ${shop>1?'itens':'item'} na lista de compras`:'Lista de compras vazia'}</span><span aria-hidden="true">→</span></button>`
   +`<button class="avnew" data-act="anew">+ Aviso</button>`;
  const hf=$('#hfeitas');if(hf)hf.addEventListener('toggle',()=>{hFeitasOpen=hf.open})}
/* faixa da semana e próximos compromissos, na tela Hoje */
const fWd=new Intl.DateTimeFormat('pt-BR',{weekday:'short'});
const eventosDe=d=>[...S.tarefas.values()].filter(t=>t.d===d&&mine(t)&&isEvent(t)).sort(byTime);
function semana(td){let h='';if(hSem&&(hSem<td||hSem>addDays(td,6)))hSem=null;
  for(let i=0;i<7;i++){const d=addDays(td,i),l=eventosDe(d),x=parse(d);
    h+=`<button class="sd ${i?'':'td'} ${d===hSem?'on':''}" data-hsel="${d}" aria-expanded="${d===hSem}" aria-label="${fLong.format(x)}, ${l.length} ${l.length===1?'compromisso':'compromissos'}"><small>${cap(fWd.format(x).replace('.','').slice(0,3))}</small><b>${x.getDate()}</b><span class="dots">${l.slice(0,3).map(t=>`<i class="p-${t.p} ${t.done?'o':''}"${corSt(t)}></i>`).join('')}</span></button>`}
  let pop='';if(hSem){const l=eventosDe(hSem);
    pop=`<div class="spop"><div class="sphead"><b>${esc(cap(fLong.format(parse(hSem))))}</b><button type="button" class="spx" data-hsel="" aria-label="Fechar">×</button></div>`
     +(l.length?`<ul class="list">${l.map(arow).join('')}</ul>`:'<p class="spvazio">Nenhum compromisso neste dia.</p>')
     +`<button type="button" class="splink" data-sday="${hSem}">Abrir na agenda →</button></div>`}
  return`<div class="semana">${h}</div>${pop}`}
/* dia aberto na faixa da semana: some ao tocar fora */
document.addEventListener('click',e=>{if(!hSem||e.target.closest('.semana,.spop,.sheet'))return;hSem=null;if(view==='hoje')vHoje()});
/* botão X no topo de todas as janelas */
{const XSVG='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
 document.querySelectorAll('.sheet').forEach(sh=>{const p=sh.querySelector('.panel'),sc=sh.querySelector('.scrim');
  if(!p||!sc||p.querySelector('.pclose')||sh.id==='svc')return;
  const at=['data-close','data-nclose','data-aclose','data-xclose'].find(x=>sc.hasAttribute(x))||'data-xclose';
  const b=document.createElement('button');b.type='button';b.className='pclose';b.setAttribute(at,'');b.setAttribute('aria-label','Fechar');b.innerHTML=XSVG;
  const hd=p.querySelector('.ncw');if(hd){b.classList.add('inl');hd.appendChild(b)}else{p.classList.add('hasx');p.prepend(b)}})}
function proximos(td){return[...S.tarefas.values()].filter(t=>t.d&&t.d>td&&!t.done&&mine(t)&&isEvent(t)).sort(byTime).slice(0,3)}
const PIN='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4h6l-1 6 3 3H7l3-3z"/><path d="M12 13v7"/></svg>';
const avAtivos=td=>[...S.avisos.values()].filter(a=>!a.ate||a.ate>=td).sort((a,b)=>b.ct-a.ct);
function mural(td){const l=avAtivos(td);if(!l.length)return'';
  return`<ul class="mural">${l.map(a=>`<li data-aid="${esc(a.id)}"><span class="pin" aria-hidden="true">${PIN}</span><span class="mt"><b>${esc(a.t)}</b><small>${esc(P[a.by]||'Aviso')}${a.ate?' · até '+(a.ate===td?'hoje':dm(a.ate)):''}</small></span><button class="x" data-act="adel" aria-label="Dispensar aviso: ${esc(a.t)}">×</button></li>`).join('')}</ul>`}
function hojeCards(td){let h=devCard();const wk=addDays(td,7);
  const ks=[...S.contas.values()].filter(c=>!c.pago&&c.venc&&c.venc<=wk).sort(cntSort);
  if(ks.length){const late=ks.filter(c=>c.venc<td).length,tot=ks.reduce((s,c)=>s+c.valor,0);
    h+=`<button class="shopcard kcard ${late?'warn':''}" data-go="contas"><span>${late?`${late} ${late>1?'contas atrasadas':'conta atrasada'}`:`${ks.length} ${ks.length>1?'contas vencem':'conta vence'} até ${dm(wk)}`} · ${money(tot)}<small>${esc(ks.slice(0,3).map(c=>c.t+' '+dm(c.venc)).join(', '))}</small></span><span aria-hidden="true">→</span></button>`}
  return h}

function vTarefas(){if(mode==='loading')return void($('#tlist').innerHTML=loading());
  const td=today(),tm=addDays(td,1),wk=addDays(td,7);let all=[...S.tarefas.values()].filter(t=>mine(t)&&isTask(t));
  if(q){const s=norm(q);all=all.filter(t=>norm(t.t+' '+t.c+' '+t.n).includes(s))}
  const open=all.filter(t=>!t.done).sort(byTime);
  const done=all.filter(t=>t.done).sort((a,b)=>b.doneAt-a.doneAt).slice(0,50);
  const yr=td.slice(0,4),dias=[...new Set(open.filter(t=>t.d&&t.d>=td).map(t=>t.d))].sort();
  const dayTitle=d=>{const f=cap(fLong.format(parse(d)))+(d.slice(0,4)!==yr?' de '+d.slice(0,4):'');return d===td?'Hoje · '+f:d===tm?'Amanhã · '+f:f};
  const mes=td.slice(0,7),perto=dias.filter(d=>d.slice(0,7)===mes),meses=[...new Set(dias.filter(d=>d.slice(0,7)>mes).map(d=>d.slice(0,7)))];
  const abertos=prefs.meses||{};
  let h=sec('Atrasadas',open.filter(t=>t.d&&t.d<td),'list','warn')+perto.map(d=>sec(dayTitle(d),open.filter(t=>t.d===d),'day',d===td?'today':'')).join('');
  for(const m of meses){const ds=dias.filter(d=>d.slice(0,7)===m),n=open.filter(t=>t.d&&t.d.slice(0,7)===m).length;
    h+=`<details class="later" data-mes="${m}" ${abertos[m]?'open':''}><summary><span>${cap(fMonth.format(parse(m+'-01')))}</span><em>${n} ${n>1?'tarefas':'tarefa'}</em></summary>${ds.map(d=>sec(dayTitle(d),open.filter(t=>t.d===d),'day')).join('')}</details>`}
  h+=sec('Sem data',open.filter(t=>!t.d),'list');
  if(!open.length)h=`<p class="empty">${q?'Nenhuma tarefa encontrada.':'Nenhuma tarefa pendente. Toque em + para criar a primeira.'}</p>`;
  if(done.length)h+=`<details class="old"><summary>Concluídas recentemente (${done.length})</summary><ul class="list">${done.map(t=>row(t,'list')).join('')}</ul></details>`;
  const op=$('#tlist details.old[open]');$('#tlist').innerHTML=h;if(op&&$('#tlist details.old'))$('#tlist details.old').open=true;
  document.querySelectorAll('#tlist details.later').forEach(el=>el.addEventListener('toggle',()=>{const m=prefs.meses||{};if(el.open)m[el.dataset.mes]=1;else delete m[el.dataset.mes];prefs.meses=m;savePrefs()}))}

function vAgenda(){const[y,m]=cur.split('-').map(Number),first=new Date(y,m-1,1),start=(first.getDay()+6)%7,dim=new Date(y,m,0).getDate(),td=today();
  const by={};for(const t of S.tarefas.values()){if(!t.d||!mine(t)||!isEvent(t))continue;(by[t.d]=by[t.d]||[]).push(t)}
  let c='';for(let i=0;i<start;i++)c+='<span></span>';
  for(let d=1;d<=dim;d++){const s=`${y}-${pad(m)}-${pad(d)}`,l=by[s]||[];
    c+=`<button class="day ${s===td?'td':''} ${s===sel?'sel':''}" data-day="${s}" aria-label="${fLong.format(parse(s))}, ${l.length} compromissos"><b>${d}</b><span class="dots">${l.slice(0,4).map(t=>`<i class="p-${t.p} ${t.done?'o':''}"></i>`).join('')}</span></button>`}
  $('#mtitle').textContent=cap(fMonth.format(first));$('#grid').innerHTML=c;
  const list=(by[sel]||[]).sort(byTime);$('#dtitle').textContent=cap(fLong.format(parse(sel)));
  $('#dlist').innerHTML=loading()||(list.length?`<ul class="list">${list.map(arow).join('')}</ul>`:'<p class="empty">Nenhum compromisso neste dia. Toque em + para marcar.</p>')}

/* ---------- devocional ---------- */
const DEV={dados:null,carregando:false,erro:'',plano:{},lidos:new Set(),em:{},sel:0};
const outroDe=p=>p==='ivan'?'joyce':'ivan';
const devTotal=()=>DEV.dados?DEV.dados.length:112;
const diasEntre=(a,b)=>Math.round((parse(b)-parse(a))/864e5);
// posição de cada um: segue a leitura. Se leu hoje, o dia lido continua sendo o "de hoje"; no dia seguinte avança.
function devPos(p){const pl=DEV.plano[p],desde=(pl&&pl.desde)||0;let last=0,lastEm=0;for(const k of DEV.lidos){const[q,n]=k.split('|'),em=DEV.em[k]||0;if(q===p&&em>=desde&&+n>last){last=+n;lastEm=em}}
  if(!pl&&!last)return{dia:0,last:0,hojeLido:false};const base=(pl&&pl.dia)||1;
  if(last>=base){const hl=lastEm&&iso(new Date(lastEm))===today();return{dia:Math.min(devTotal(),hl?last:last+1),last,hojeLido:hl}}
  return{dia:base,last,hojeLido:false}}
function devDia(p){return devPos(p).dia}
function devHoje(){return devDia(me)}
async function loadDev(){if(!sb||!me)return;try{const[a,b]=await Promise.all([sb.from('dev_plano').select('id,inicio,dia,updated_at'),sb.from('dev_lido').select('pessoa,n,em')]);
  if(a.error||b.error)throw a.error||b.error;const antes=JSON.stringify([DEV.plano,DEV.em]);DEV.plano=Object.fromEntries((a.data||[]).map(r=>[r.id,{inicio:r.inicio,dia:r.dia||1,desde:Date.parse(r.updated_at)||0}]));DEV.lidos=new Set();DEV.em={};for(const r of b.data||[]){const k=r.pessoa+'|'+r.n;DEV.lidos.add(k);DEV.em[k]=+r.em||0}
  ls.set('casa.dev',{me,plano:DEV.plano,em:DEV.em});if(devHoje()&&!DEV.dados)devCarregar();
  if((view==='dev'||view==='hoje')&&JSON.stringify([DEV.plano,DEV.em])!==antes)render()}catch(e){console.error(e)}}
{const c=ls.get('casa.dev',null);if(c&&c.plano){DEV.plano=c.plano;DEV.em=c.em||{};DEV.lidos=new Set(Object.keys(DEV.em))}}
async function devCarregar(){if(DEV.dados||DEV.carregando)return;DEV.carregando=true;DEV.erro='';if(view==='dev')vDev();
  try{const[{data:k,error},res]=await Promise.all([sb.rpc('chave_devocional'),fetch('dados/devocional.bin')]);if(error||!k)throw new Error('chave');if(!res.ok)throw new Error('arquivo');
    const buf=new Uint8Array(await res.arrayBuffer());const key=await crypto.subtle.importKey('raw',Uint8Array.from(atob(k),c=>c.charCodeAt(0)),'AES-GCM',false,['decrypt']);
    const gz=await crypto.subtle.decrypt({name:'AES-GCM',iv:buf.slice(0,12)},key,buf.slice(12));
    const txt=await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).text();DEV.dados=JSON.parse(txt)}
  catch(e){console.error(e);DEV.erro=navigator.onLine?'Não foi possível abrir o devocional agora. Tente de novo.':'Sem internet para abrir o devocional.'}
  finally{DEV.carregando=false;render()}}
function devCard(){const ps=devPos(me),n=ps.dia;if(!n)return'';const d=DEV.dados&&DEV.dados[n-1],t=d?esc(d.titulo):'';
  return`<button class="shopcard dcard ${ps.hojeLido?'ok':''}" data-go="dev"><span><b>${ps.hojeLido?'✓ ':''}Devocional · Dia ${n}</b><small>${ps.hojeLido?`Lido hoje${t?': '+t:''}.${n<devTotal()?' Amanhã: Dia '+(n+1)+'.':''}`:(t||'Toque para ler o de hoje')}</small></span><span aria-hidden="true">→</span></button>`}
const parasHtml=l=>l.map(p=>`<p>${esc(p)}</p>`).join('');
function vDev(){const box=$('#devbox');if(!box)return;if(!me)return;
  if(!DEV.dados){box.innerHTML=DEV.erro?`<p class="empty">${esc(DEV.erro)}</p><button class="addrow" data-act="devretry">Tentar de novo</button>`:'<p class="empty">Abrindo o devocional…</p>';if(!DEV.erro)devCarregar();return}
  const tot=devTotal(),hj=devHoje();
  if(!devHoje()){box.innerHTML=`<div class="hero devintro"><p class="sub" style="margin:0 0 4px">Devocional Glorify</p><p class="big">${tot} dias</p><p class="sub">4 temas, 16 semanas. Um devocional por dia, no seu próprio ritmo: cada um tem o seu progresso. ${devDia(outroDe(me))?esc(P[outroDe(me)])+' está no Dia '+devDia(outroDe(me))+'.':''}</p><button class="pri" data-act="devstart">Começar hoje com o Dia 1</button></div>`;return}
  let n=DEV.sel||hj;n=Math.min(tot,Math.max(1,n));const d=DEV.dados[n-1],outro=outroDe(me),no=devDia(outro);
  const eu=DEV.lidos.has(me+'|'+n),ele=DEV.lidos.has(outro+'|'+n),nl=[...DEV.lidos].filter(x=>x.startsWith(me+'|')).length;
  const opts=DEV.dados.map(x=>`${x.dia===1?`<optgroup label="${esc('Tema '+x.temaN+' · Semana '+x.semana+': '+x.semanaTitulo)}">`:''}<option value="${x.n}" ${x.n===n?'selected':''}>${x.n===hj?'Hoje · ':''}Dia ${x.n}: ${esc(x.titulo)}</option>${x.dia===7?'</optgroup>':''}`).join('');
  box.innerHTML=`<div class="devnav"><button class="nav2" data-act="devprev" ${n<=1?'disabled':''} aria-label="Dia anterior">‹</button><div><b>Dia ${n} <small>de ${tot}</small></b><span>${n===hj?(devPos(me).hojeLido?'Lido hoje':'Devocional de hoje'):n<hj?'Já passou':'Ainda não chegou'}</span></div><button class="nav2" data-act="devnext" ${n>=tot?'disabled':''} aria-label="Próximo dia">›</button></div>
   <p class="devtema">Tema ${d.temaN}: ${esc(d.tema)} · Semana ${d.semana}: ${esc(d.semanaTitulo)}</p>
   ${n!==hj?`<button class="link sm" data-act="devhoje">Voltar para o de hoje (Dia ${hj})</button>`:''}
   <article class="devtxt">
     <blockquote><p>${esc(d.epigrafe)}</p><cite>${esc(d.autor)}</cite></blockquote>
     <h2>${esc(d.titulo)}</h2>
     <div class="leit"><p class="ref">${esc(d.ref)}</p>${parasHtml(d.leitura)}</div>
     <h3>Devocional</h3>${parasHtml(d.texto)}
     <div class="orac"><h3>Oração</h3>${parasHtml(d.oracao)}</div>
     ${d.extraTitulo?`<div class="leit"><p class="ref">${esc(d.extraTitulo)}</p>${parasHtml(d.extra)}</div>`:''}
   </article>
   <div class="devfoot"><button class="pri devlido ${eu?'on':''}" data-act="devlido">${eu?'✓ Você leu':'Marcar como lido'}</button><span class="p-${outro}"><i></i>${esc(P[outro])} ${no?(no===n?'está neste dia'+(ele?' e já leu':''):'está no Dia '+no):'ainda não começou'}${no!==n&&ele?' · já leu este':''}</span></div>
   <p class="nhint" style="text-align:center">Você leu ${nl} de ${tot} dias.</p>
   <label class="devir">Ir para outro dia<select id="devsel">${opts}</select></label>
   ${n!==hj?`<button class="link sm" data-act="devset">Continuar a partir do Dia ${n}</button>`:''}`;
  $('#devsel').onchange=e=>{DEV.sel=+e.target.value;vDev();scrollTo(0,0)}}
async function devAct(a){const n=DEV.sel||devHoje();
  if(a==='devretry'){DEV.erro='';return devCarregar()}
  if(a==='devstart'||a==='devset'){const dia=a==='devstart'?1:n,ini=(DEV.plano[me]&&DEV.plano[me].inicio)||today();
    const agora=Date.now();DEV.plano[me]={inicio:ini,dia,desde:agora};DEV.sel=0;render();
    const r1=await sb.from('dev_plano').upsert({id:me,inicio:ini,dia,updated_at:new Date(agora).toISOString()});
    if(r1.error){toast('Não foi possível salvar.');loadDev()}else toast(a==='devstart'?'Bom começo! Dia 1 de hoje.':'Pronto, você continua do Dia '+dia+'.');return}
  if(a==='devprev'||a==='devnext'){DEV.sel=Math.min(devTotal(),Math.max(1,n+(a==='devnext'?1:-1)));vDev();scrollTo(0,0);return}
  if(a==='devhoje'){DEV.sel=0;vDev();scrollTo(0,0);return}
  if(a==='devlido'){const k=me+'|'+n,had=DEV.lidos.has(k);if(had){DEV.lidos.delete(k);delete DEV.em[k]}else{DEV.lidos.add(k);DEV.em[k]=Date.now()}vDev();
    const q=had?sb.from('dev_lido').delete().eq('pessoa',me).eq('n',n):sb.from('dev_lido').upsert({pessoa:me,n,em:Date.now()});const{error}=await q;if(error){toast('Não foi possível salvar.');loadDev()}else if(!had)toast('Leitura marcada. Bom dia de fé!')}}

/* ---------- menu da foto ---------- */
function pmOpen(){const n=devHoje(),lido=n&&DEV.lidos.has(me+'|'+n);$('#pmname').textContent=P[me]||'Casa Barros';$('#pmmail').textContent=($('#meinfo').textContent||'').replace(/^Entrou como [^(]*\(|\)$/g,'');
  $('#pmdev').textContent=n?(lido?'✓ Dia '+n:'Dia '+n):'';$('#pmenu').hidden=false;$('#logo').setAttribute('aria-expanded','true');setTimeout(()=>$('#pmenu button').focus({preventScroll:true}),30)}
function pmClose(){$('#pmenu').hidden=true;$('#logo').setAttribute('aria-expanded','false')}
$('#logo').addEventListener('click',e=>{e.stopPropagation();$('#pmenu').hidden?pmOpen():pmClose()});
$('#pmenu').addEventListener('click',e=>{const b=e.target.closest('[data-m]');if(!b)return;e.stopPropagation();pmClose();const m=b.dataset.m;
  if(m==='ia')openAsk();else if(m==='dev')go('dev');else if(m==='vg')go('viagens');else if(m==='chat')go('chat');else if(m==='siri')openSiri(false);else if(m==='notif')openNC();else if(m==='foto')pickPhoto();else if(m==='sair')$('#sair').click()});
document.addEventListener('click',e=>{if(!$('#pmenu').hidden&&!e.target.closest('#pmenu'))pmClose()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#pmenu').hidden)pmClose()});

/* ---------- compras: seções e de sempre ---------- */
const SECS=[
 ['Hortifrúti','banana maca maça tomate alface cebola alho batata cenoura limao laranja fruta verdura legume mamao abacate uva morango brocolis couve pepino abobrinha abobora cheiro verde salsa coentro manga melancia melao pera kiwi beterraba chuchu mandioca aipim inhame rucula espinafre pimentao gengibre hortela'],
 ['Padaria','pao paes bisnaguinha torrada bolo croissant sonho broa'],
 ['Carnes e peixes','carne frango peixe linguica bife patinho alcatra picanha file costela salmao tilapia bacon salsicha peito de frango coxa sobrecoxa camarao bacalhau hamburguer'],
 ['Frios e laticínios','leite queijo iogurte manteiga requeijao presunto peito de peru mussarela muçarela ovo ovos danone petit suisse nata coalhada margarina'],
 ['Mercearia','arroz feijao macarrao massa acucar sal oleo azeite cafe farinha molho extrato biscoito bolacha cereal aveia granola achocolatado nescau leite condensado creme de leite milho ervilha atum sardinha tempero vinagre maionese ketchup mostarda pipoca chocolate fuba gelatina lentilha grao de bico amendoim castanha mel geleia farofa tapioca polvilho fermento adocante cha'],
 ['Bebidas','agua suco refrigerante cerveja vinho coca guarana energetico agua de coco espumante'],
 ['Congelados','sorvete congelado pizza lasanha nuggets polpa pao de queijo batata congelada gelo empanado'],
 ['Bebê','fralda fraldas lenco umedecido lencos umedecidos pomada papinha formula mamadeira chupeta infantil bebe'],
 ['Limpeza','detergente sabao amaciante agua sanitaria desinfetante esponja saco de lixo papel toalha multiuso alvejante limpador veja vassoura pano lustra moveis cloro tira manchas palha de aco'],
 ['Higiene','papel higienico sabonete shampoo xampu condicionador pasta de dente creme dental escova de dente desodorante absorvente fio dental algodao cotonete hidratante protetor solar aparelho de barbear'],
 ['Farmácia','remedio dipirona paracetamol vitamina soro termometro curativo band aid'],
 ['Pet','racao areia petisco']];
const SECKEYS=[];SECS.forEach(([n,w],i)=>{const ws=w.split(' ');
  // junta palavras compostas conhecidas
  const comp=['cheiro verde','peito de frango','peito de peru','petit suisse','leite condensado','creme de leite','grao de bico','agua de coco','pao de queijo','batata congelada','lenco umedecido','lencos umedecidos','agua sanitaria','saco de lixo','papel toalha','lustra moveis','tira manchas','palha de aco','papel higienico','pasta de dente','creme dental','escova de dente','fio dental','protetor solar','aparelho de barbear','band aid'];
  let txt=' '+w+' ';for(const c of comp)if(txt.includes(' '+c+' ')){SECKEYS.push([c,i]);txt=txt.replace(' '+c+' ',' ')}
  for(const k of txt.trim().split(/\s+/))if(k)SECKEYS.push([k,i])});
SECKEYS.sort((a,b)=>b[0].length-a[0].length);
function secOf(t){const s=' '+norm(t).replace(/[^a-z0-9 ]/g,' ')+' ';for(const[k,i]of SECKEYS)if(s.includes(' '+k+' ')||s.includes(' '+k+'s '))return i;return SECS.length}
const secName=i=>i<SECS.length?SECS[i][0]:'Outros';
const semKey=t=>norm(t).trim().replace(/\s+/g,' ');
const isSempre=t=>{const k=semKey(t);for(const x of S.sempre.values())if(semKey(x.t)===k)return x;return null};
const STAR_O='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1L3.2 9.4l6.1-.8z"/></svg>';
const item=x=>{const fav=isSempre(x.t);return`<li class="item p-shop ${x.done?'done':''}" data-id="${esc(x.id)}"><button class="chk" data-act="ctoggle" aria-label="${x.done?'Devolver':'Marcar'}: ${esc(x.t)}"></button><button class="body" data-act="ctoggle"><span class="tt">${esc(x.t)}</span></button><button class="fav ${fav?'on':''}" data-act="cfav" aria-pressed="${!!fav}" aria-label="${fav?'Tirar dos de sempre':'Salvar nos de sempre'}: ${esc(x.t)}">${STAR_O}</button><button class="x" data-act="cdel" aria-label="Remover ${esc(x.t)}">×</button></li>`};
function vCompras(){if(mode==='loading')return void($('#clist').innerHTML=loading());
  const all=[...S.compras.values()].sort((a,b)=>a.ct-b.ct),open=all.filter(x=>!x.done);
  const ns=S.sempre.size,falta=[...S.sempre.values()].filter(x=>!open.some(o=>semKey(o.t)===semKey(x.t))).length;
  let h=`<button class="semprebtn" id="sempreopen"><span>${STAR_O}<b>De sempre</b></span><em>${ns?(falta?`${falta} ${falta>1?'itens fora':'item fora'} da lista`:'todos já estão na lista'):'salve os itens que vocês sempre compram'}</em></button>`;
  if(open.length){const g={};for(const x of open){const i=secOf(x.t);(g[i]=g[i]||[]).push(x)}
    const ks=Object.keys(g).map(Number).sort((a,b)=>a-b);
    h+=ks.map(i=>`${ks.length>1?`<h2 class="sec">${secName(i)} <span>${g[i].length}</span></h2>`:''}<ul class="list">${g[i].map(item).join('')}</ul>`).join('')}
  else h+='<p class="empty">Lista vazia. Adicione o que está faltando em casa.</p>';
  $('#clist').innerHTML=h}
function openSempre(){renderSempre();$('#ssemp').hidden=false}
function renderSempre(){const open=[...S.compras.values()].filter(x=>!x.done);const l=[...S.sempre.values()].sort((a,b)=>secOf(a.t)-secOf(b.t)||a.t.localeCompare(b.t,'pt-BR'));
  $('#selist').innerHTML=l.length?l.map(x=>{const na=open.some(o=>semKey(o.t)===semKey(x.t));return`<li class="srow" data-sid="${esc(x.id)}"><label><input type="checkbox" ${na?'disabled':'checked'}><span>${esc(x.t)}</span>${na?'<em>já na lista</em>':`<em>${secName(secOf(x.t))}</em>`}</label><button type="button" class="x" data-sdel aria-label="Tirar ${esc(x.t)} dos de sempre">×</button></li>`}).join(''):'<p class="empty">Nenhum item salvo ainda. Adicione abaixo, ou toque na estrela de um item da lista.</p>';
  sempreCount()}
function sempreCount(){const n=[...$('#selist').querySelectorAll('input:checked')].length;$('#seadd').textContent=n?`Adicionar ${n} na lista`:'Adicionar na lista';$('#seadd').disabled=!n}
function addSempre(t){t=String(t||'').trim().slice(0,80);if(!t||isSempre(t))return null;const x={id:uid(),t:cap(t),ct:Date.now()};put('sempre',x);return x}

/* ---------- casa: contas e Cecília ---------- */
const cntSort=(a,b)=>(a.venc||'9999').localeCompare(b.venc||'9999')||a.ct-b.ct;
function crow(c){const td=today(),late=!c.pago&&c.venc&&c.venc<td,m=[];
  m.push(c.pago?'paga'+(c.pagoEm?' em '+dm(iso(new Date(c.pagoEm))):''):c.venc?(c.venc===td?'vence hoje':late?'venceu '+dm(c.venc):'vence '+dm(c.venc)):'sem vencimento');
  if(c.r)m.push('↻ '+RC[c.r]);if(c.p!=='ambos')m.push(esc(P[c.p]));if(c.n)m.push('nota');
  return`<li class="task conta p-${c.p} ${c.pago?'done':''} ${late?'late':''}" data-cid="${esc(c.id)}"><button class="chk" data-act="kpay" aria-label="${c.pago?'Desmarcar pagamento':'Marcar como paga'}: ${esc(c.t)}"></button><button class="body" data-act="kedit"><span class="tt">${esc(c.t)}</span><span class="meta">${m.join(' · ')}</span></button><span class="val">${money(c.valor)}</span></li>`}
const csec=(t,l,cls)=>l.length?`<h2 class="sec ${cls||''}">${t} <span>${l.length}</span></h2><ul class="list">${l.map(crow).join('')}</ul>`:'';
function vContas(){const td=today(),mes=td.slice(0,7),all=[...S.contas.values()].sort(cntSort);
  const doMes=all.filter(c=>c.venc.slice(0,7)===mes),tot=doMes.reduce((s,c)=>s+c.valor,0),pg=doMes.filter(c=>c.pago).reduce((s,c)=>s+c.valor,0);
  const late=all.filter(c=>!c.pago&&c.venc&&c.venc<td),agora=all.filter(c=>!c.pago&&c.venc>=td&&c.venc.slice(0,7)===mes),depois=all.filter(c=>!c.pago&&(c.venc.slice(0,7)>mes||!c.venc)).slice(0,12);
  const pagas=all.filter(c=>c.pago).sort((a,b)=>b.pagoEm-a.pagoEm).slice(0,40);
  let h=`<div class="hero"><p class="sub" style="margin:0 0 2px">${cap(fMonth.format(parse(td)))}</p><p class="big">${money(pg)} <small>de ${money(tot)}</small></p><p class="sub">${tot?(pg>=tot?'tudo pago neste mês':`faltam ${money(tot-pg)} para pagar`):'nenhuma conta neste mês ainda'}</p><div class="bar"><i style="width:${tot?Math.round(pg/tot*100):0}%"></i></div></div>
  <button class="addrow" data-act="knew">+ Nova conta</button>`;
  h+=csec('Atrasadas',late,'warn')+csec('A pagar este mês',agora)+csec('Próximas',depois);
  if(!late.length&&!agora.length&&!depois.length)h+='<p class="empty">Nenhuma conta a pagar. Cadastre luz, internet, condomínio e as outras contas fixas uma vez, marcando "Todo mês".</p>';
  if(pagas.length)h+=`<details class="old"><summary>Pagas (${pagas.length})</summary><ul class="list">${pagas.map(crow).join('')}</ul></details>`;
  return h}
function vCasa(){if(mode==='loading')return void($('#casa').innerHTML=loading());
  const op=$('#casa details[open]');$('#casa').innerHTML=vContas();if(op&&$('#casa details'))$('#casa details').open=true}

/* ---------- viagens ---------- */
const VG={sel:ls.get('casa.vgsel',''),aba:ls.get('casa.vgaba','roteiro')};
const VSVG=p=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const VICON={voo:VSVG('<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>'),
  hosp:VSVG('<path d="M3 19V6M3 15h18v4M21 15v-3a3 3 0 0 0-3-3h-8v6"/><circle cx="6.5" cy="11.5" r="1.5"/>'),
  transfer:VSVG('<rect x="2" y="6" width="14" height="10" rx="2"/><path d="M16 9h3l3 3.5V16h-6"/><circle cx="6.5" cy="17.5" r="1.7"/><circle cx="17.5" cy="17.5" r="1.7"/>'),
  passeio:VSVG('<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>'),
  gasto:VSVG('<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h3"/>')};
const MALASVG=VSVG('<rect x="5" y="7" width="14" height="13" rx="2"/><path d="M9 7V4h6v3M9 11v5M15 11v5"/>');
const VNOVO={voo:'Passagem',hosp:'Hospedagem',transfer:'Transfer',passeio:'Passeio',gasto:'Outro gasto'};
const VINFO=['de','para','loc','cod','tel','link','n'];
const VF={
  passeio:[['t','Passeio','text','Ex.: Praia de Tambaba, centro histórico',1],['d','Dia','date','',0,1],['h','Horário','time','',0,1],['local','Local ou endereço','text','Para abrir no mapa'],['valor','Custo previsto (R$)','money'],['n','Notas','area','Ingressos, o que levar, reserva']],
  voo:[['t','Companhia e número','text','Ex.: GOL 1234',1],['de','Saída de','text','Ex.: Rio (GIG)',0,1],['para','Chegada em','text','Ex.: João Pessoa (JPA)',0,1],['d','Data','date'],['h','Sai às','time','',0,1],['h2','Chega às','time','',0,1],['loc','Localizador','text','Código da reserva'],['valor','Valor total (R$)','money'],['n','Notas','area','Bagagem, assentos, terminal']],
  hosp:[['t','Nome','text','Ex.: hotel, pousada, apartamento',1],['local','Endereço','text','Para abrir no mapa'],['d','Check-in','date','',0,1],['h','Hora do check-in','time','',0,1],['d2','Check-out','date','',0,1],['h2','Hora do check-out','time','',0,1],['cod','Código da reserva','text'],['tel','Telefone','tel','',0,1],['link','Link da reserva','url','https://',0,1],['valor','Valor total (R$)','money'],['n','Notas','area','Café incluso, estacionamento, senha do wi-fi']],
  transfer:[['t','Empresa ou motorista','text','Ex.: transfer do hotel, aluguel de carro',1],['de','De','text','Ex.: aeroporto',0,1],['para','Para','text','Ex.: hotel',0,1],['d','Data','date','',0,1],['h','Horário','time','',0,1],['tel','Contato','tel','Telefone ou WhatsApp'],['valor','Valor (R$)','money'],['n','Notas','area']],
  gasto:[['t','Gasto','text','Ex.: seguro viagem, lembrancinhas',1],['valor','Valor (R$)','money'],['n','Notas','area']]};
const MALA_SUG=['Documentos','Cartões e dinheiro','Carregadores','Remédios','Protetor solar','Roupa de banho','Óculos de sol','Necessaire','Pijama','Chinelo'];
const vItens=id=>[...S.viagem_itens.values()].filter(x=>x.v===id);
const vsort=(a,b)=>(a.d||'9999').localeCompare(b.d||'9999')||(a.h||'99').localeCompare(b.h||'99')||a.ct-b.ct;
function vDias(v){if(!v.inicio||!v.fim||v.fim<v.inicio)return v.inicio&&!v.fim?[v.inicio]:[];const l=[];let d=v.inicio;while(d<=v.fim&&l.length<60){l.push(d);d=addDays(d,1)}return l}
const ndias=(a,b)=>Math.round((parse(b)-parse(a))/864e5);
function vStatus(v){const td=today();if(!v.inicio)return'Datas a definir';if(td<v.inicio){const n=ndias(td,v.inicio);return n===1?'Amanhã':`Faltam ${n} dias`}
  if(!v.fim||td<=v.fim)return`Acontecendo · dia ${ndias(v.inicio,td)+1}`;return'Terminou'}
const fDM=new Intl.DateTimeFormat('pt-BR',{day:'numeric',month:'short'});
const vdm=d=>d?fDM.format(parse(d)).replace(/\./g,''):'';
const vwd=d=>d?cap(fShort.format(parse(d)).replace(/\./g,'')):'';
function vPeriodo(v){if(!v.inicio)return'Datas a definir';const n=vDias(v).length,f=v.fim&&v.fim!==v.inicio?v.fim:'';const a=f&&f.slice(0,7)===v.inicio.slice(0,7)?String(+v.inicio.slice(8)):vdm(v.inicio);return`${a}${f?' a '+vdm(f):''}${n?` · ${n} ${n>1?'dias':'dia'}`:''}`}
function vCustos(v){const it=vItens(v.id),s=t=>it.filter(x=>x.tipo===t).reduce((a,x)=>a+x.valor,0),dias=vDias(v).length;
  const c={comida:v.comida*dias,hosp:s('hosp'),voo:s('voo'),transfer:s('transfer'),passeio:s('passeio'),gasto:s('gasto')};
  c.total=Object.values(c).reduce((a,b)=>a+b,0);c.dias=dias;return c}
const vquando=(d,h)=>[d?vwd(d):'',h].filter(Boolean).join(' · ');
function vlinks(x){const l=[],i=x.info;
  if(x.local)l.push(`<a href="https://maps.apple.com/?q=${encodeURIComponent(x.local)}" target="_blank" rel="noopener">Mapa</a>`);
  const tel=String(i.tel||'').replace(/\D/g,'');if(tel.length>=8){l.push(`<a href="tel:${tel}">Ligar</a>`);if(tel.length>=10)l.push(`<a href="https://wa.me/${tel.length<=11?'55'+tel:tel}" target="_blank" rel="noopener">WhatsApp</a>`)}
  if(/^https?:\/\//i.test(i.link||''))l.push(`<a href="${esc(i.link)}" target="_blank" rel="noopener">Reserva</a>`);
  const code=i.loc||i.cod;if(code)l.push(`<button type="button" data-vg="copy" data-txt="${esc(code)}">Copiar ${i.loc?'localizador':'código'}</button>`);
  return l.length?`<div class="vlk">${l.join('')}</div>`:''}
function vrow(x,lab,saida,noDia){const i=x.info,sub=[];let tt=x.t;
  if(x.tipo==='voo'){const r=[i.de,i.para].filter(Boolean).join(' → ');if(r)sub.push(r);const q=vquando(x.d,x.h);if(q)sub.push(q+(x.h2?' → '+x.h2:''));if(i.loc)sub.push('Localizador '+i.loc)}
  else if(x.tipo==='hosp'){if(lab){sub.push(lab+(saida?(x.h2?' às '+x.h2:''):(x.h?' às '+x.h:'')))}else{if(x.d)sub.push('Entrada '+vquando(x.d,x.h));if(x.d2)sub.push('Saída '+vquando(x.d2,x.h2));if(x.d&&x.d2&&x.d2>x.d){const n=ndias(x.d,x.d2);sub.push(n+(n>1?' noites':' noite'))}}if(i.cod&&!lab)sub.push('Reserva '+i.cod)}
  else if(x.tipo==='transfer'){const r=[i.de,i.para].filter(Boolean).join(' → ');if(r)sub.push(r);if(!lab){const q=vquando(x.d,x.h);if(q)sub.push(q)}else if(x.h)sub.unshift(x.h)}
  else if(x.tipo==='passeio'){if(x.h)sub.push(x.h);if(x.local)sub.push(x.local);if(!noDia&&x.d)sub.unshift(vwd(x.d))}
  if(i.n)sub.push(i.n.length>60?i.n.slice(0,60)+'…':i.n);
  const chk=x.tipo==='passeio'?`<button class="chk" data-vg="feito" aria-label="${x.feito?'Desmarcar':'Marcar como feito'}: ${esc(tt)}"></button>`:`<span class="vic">${VICON[x.tipo]||''}</span>`;
  return`<li class="vrow p-ambos ${x.feito&&x.tipo==='passeio'?'done':''}" data-iid="${esc(x.id)}">${chk}<div class="vb"><button class="vbt" data-vg="edit">${lab&&x.tipo!=='passeio'?`<span class="vlab">${esc(VNOVO[x.tipo])}</span>`:''}<span class="tt">${esc(tt)}</span>${sub.length?`<span class="meta">${sub.map(esc).join(' · ')}</span>`:''}</button>${vlinks(x)}</div>${x.valor&&!lab?`<span class="val">${money(x.valor)}</span>`:x.valor&&x.tipo==='passeio'?`<span class="val">${money(x.valor)}</span>`:''}</li>`}
function vgLista(){const td=today(),all=[...S.viagens.values()].sort((a,b)=>(a.inicio||'9999').localeCompare(b.inicio||'9999')||a.ct-b.ct);
  const prox=all.filter(v=>!v.fim||v.fim>=td),pass=all.filter(v=>v.fim&&v.fim<td).reverse();
  const card=v=>{const c=vCustos(v);return`<button class="vgcard" data-vg="open" data-vid="${esc(v.id)}"><span class="vgst">${esc(vStatus(v))}</span><b>${esc(v.destino||v.nome||'Viagem')}</b>${v.nome&&v.destino?`<span class="vgnm">${esc(v.nome)}</span>`:''}<span class="vgmeta">${esc(vPeriodo(v))}${c.total?' · '+money(c.total)+' previstos':''}</span></button>`};
  let h=`<div class="hero"><p class="sub" style="margin:0 0 2px">Viagens</p><p class="big">${prox.length?prox.length+(prox.length>1?' planejadas':' planejada'):'Para onde vamos?'}</p><p class="sub">Roteiro, reservas, gastos e mala, tudo num lugar só.</p></div>`;
  h+=prox.map(card).join('')+`<button class="addrow" data-vg="nova">+ Nova viagem</button>`;
  if(!all.length)h+='<p class="empty">Crie a primeira viagem com destino e datas. Depois é só ir colocando passagens, hospedagem, transfers e passeios.</p>';
  if(pass.length)h+=`<details class="old"><summary>Viagens passadas (${pass.length})</summary>${pass.map(card).join('')}</details>`;
  return h}
function vProximo(v,it){const td=today(),ag=new Date(),hm=`${pad(ag.getHours())}:${pad(ag.getMinutes())}`,ev=[];
  for(const x of it){if(['voo','transfer','passeio','hosp'].includes(x.tipo)&&x.d)ev.push({x,d:x.d,h:x.h||'',lab:x.tipo==='hosp'?'Check-in':''});if(x.tipo==='hosp'&&x.d2)ev.push({x,d:x.d2,h:x.h2||'',lab:'Check-out'})}
  const f=ev.filter(e=>e.d>td||(e.d===td&&(!e.h||e.h>=hm))&&!(e.x.tipo==='passeio'&&e.x.feito)).sort((a,b)=>a.d.localeCompare(b.d)||(a.h||'99').localeCompare(b.h||'99'))[0];
  if(!f)return'';return`<button class="vnext" data-vg="edit" data-iid="${esc(f.x.id)}"><span class="vic">${VICON[f.x.tipo]}</span><span><small>Próximo${f.lab?' · '+f.lab:''}</small><b>${esc(f.x.t)}</b><em>${esc(vquando(f.d,f.h))}</em></span></button>`}
function vDoDia(it,d){const l=[];for(const x of it){if(!['voo','hosp','transfer','passeio'].includes(x.tipo))continue;
    if(x.d===d)l.push({x,h:x.h||'',lab:x.tipo==='hosp'?'Check-in':x.tipo==='passeio'?'':'1'});if(x.tipo==='hosp'&&x.d2===d)l.push({x,h:x.h2||'',lab:'Check-out',s:1})}
  return l.sort((a,b)=>(a.h||'99').localeCompare(b.h||'99')||a.x.ct-b.x.ct)}
const vLab=o=>o.lab==='1'?VNOVO[o.x.tipo]:o.lab;
/* resumo da viagem na tela Hoje: a partir de 30 dias antes e durante a viagem */
function vgHojeSel(td){return[...S.viagens.values()].filter(v=>v.inicio&&(v.fim||v.inicio)>=td&&ndias(td,v.inicio)<=30).sort((a,b)=>a.inicio.localeCompare(b.inicio)||a.ct-b.ct)[0]}
function vgHoje(v,td){const it=vItens(v.id),em=td>=v.inicio,nd=vDias(v).length,mala=it.filter(x=>x.tipo==='mala'),falta=mala.filter(x=>!x.feito),n=em?ndias(v.inicio,td)+1:ndias(td,v.inicio);
  const lk=(aba,ic,tit,sub)=>`<button class="vhl" data-vgo="${aba}" data-vid="${esc(v.id)}"><span class="vic">${ic}</span><span><b>${esc(tit)}</b>${sub?`<em>${esc(sub)}</em>`:''}</span></button>`;
  let h=`<section class="vhoje"><button class="vhh" data-vgo="roteiro" data-vid="${esc(v.id)}"><span><small>Viagem</small><b>${esc(v.destino||v.nome||'Viagem')}</b></span><span class="vhn">${em?`Dia ${n}${nd>1?` de ${nd}`:''}`:n===1?'É amanhã':`Faltam <b>${n}</b> dias`}</span></button>`;
  if(em){const l=vDoDia(it,td);
    if(l.length)h+=`<ul class="list">${l.map(o=>vrow(o.x,vLab(o),o.s,1)).join('')}</ul>`;
    else h+='<p class="vhv">Nada no roteiro para hoje.</p>'}
  if(!em||n===1){const nomes=falta.slice(0,3).map(x=>x.t).join(', ')+(falta.length>3?` e mais ${falta.length-3}`:'');
    h+=lk('mala',MALASVG,!mala.length?'Montar a mala':falta.length?`${falta.length===1?'Falta 1 item':`Faltam ${falta.length} itens`} na mala`:'Mala pronta',!mala.length?'A lista ainda está vazia':nomes)}
  if(!em){const r=it.filter(x=>['voo','transfer','hosp'].includes(x.tipo)&&x.d&&x.d>=td).sort(vsort),x=r.find(y=>y.tipo==='voo')||r[0];
    if(x)h+=lk('reservas',VICON[x.tipo],`${x.tipo==='voo'?'Embarque':x.tipo==='hosp'?'Check-in':'Transfer'}: ${x.t}`,vquando(x.d,x.h))}
  return h+'</section>'}
function vgRoteiro(v,it){const dias=vDias(v),td=today(),ev=it.filter(x=>['voo','hosp','transfer','passeio'].includes(x.tipo));let h='';
  const doDia=d=>vDoDia(ev,d);
  if(!dias.length)h+='<p class="empty">Coloque as datas da viagem para montar o roteiro dia a dia.</p>';
  const lab=vLab;
  dias.forEach((d,i)=>{const l=doDia(d);h+=`<section class="vday ${d===td?'td':''}"><h2 class="sec vdh ${d===td?'today':''}"><span>Dia ${i+1} · ${esc(vwd(d))}${d===td?' · hoje':''}</span><button class="vadd" data-vg="add" data-tipo="passeio" data-d="${d}" aria-label="Adicionar passeio no dia ${i+1}">+ Passeio</button></h2>${l.length?`<ul class="list">${l.map(o=>vrow(o.x,lab(o),o.s,1)).join('')}</ul>`:''}</section>`});
  const sem=ev.filter(x=>x.tipo==='passeio'&&(!x.d||(dias.length&&!dias.includes(x.d)))).sort(vsort);
  h+=`<h2 class="sec">Ideias sem dia <span>${sem.length||''}</span></h2>`+(sem.length?`<ul class="list">${sem.map(x=>vrow(x)).join('')}</ul>`:'<p class="empty sm">Guarde aqui passeios e restaurantes que ainda não têm dia.</p>')+`<button class="vadd" data-vg="add" data-tipo="passeio" data-d="">+ Ideia de passeio</button>`;
  return h}
function vgReservas(v,it){const sec=(tipo,tit,vazio)=>{const l=it.filter(x=>x.tipo===tipo).sort(vsort);
    return`<h2 class="sec">${tit} <span>${l.length||''}</span></h2>${l.length?`<ul class="list">${l.map(x=>vrow(x)).join('')}</ul>`:`<p class="empty sm">${vazio}</p>`}<button class="vadd" data-vg="add" data-tipo="${tipo}">+ ${VNOVO[tipo]}</button>`};
  return sec('voo','Passagens','Voos, ônibus ou trem, com horários e localizador.')+sec('hosp','Hospedagem','Hotel, pousada ou apartamento, com endereço, check-in e check-out.')+sec('transfer','Transfers e transporte','Aeroporto e hotel, motorista, aluguel de carro.')}
function vgGastos(v,it,c){const rows=[['Comida',c.comida,v.comida?`${money(v.comida)} por dia × ${c.dias} ${c.dias===1?'dia':'dias'}`:'Defina quanto vão gastar por dia'],['Hospedagem',c.hosp],['Passagens',c.voo],['Transfers',c.transfer],['Passeios',c.passeio],['Outros',c.gasto]];
  const mx=Math.max(1,...rows.map(r=>r[1]));
  let h=`<div class="hero"><p class="sub" style="margin:0 0 2px">Previsão total</p><p class="big">${money(c.total)}</p><p class="sub">${[v.pessoas>1&&c.total?money(c.total/v.pessoas)+' por pessoa':'',c.dias&&c.total?money(c.total/c.dias)+' por dia':''].filter(Boolean).join(' · ')||'Coloque os valores das reservas e passeios para ver a soma.'}</p></div>`;
  h+=`<ul class="vcost">${rows.map(([l,val,s])=>`<li><div><b>${l}</b>${s?`<small>${esc(s)}</small>`:''}</div><span>${money(val)}</span><i style="width:${Math.round(val/mx*100)}%"></i></li>`).join('')}</ul>`;
  h+=`<button class="addrow" data-vg="comida">${v.comida?'Mudar o valor da comida por dia':'Definir comida por dia'}</button>`;
  const g=it.filter(x=>x.tipo==='gasto').sort((a,b)=>a.ct-b.ct);
  h+=`<h2 class="sec">Outros gastos <span>${g.length||''}</span></h2>`+(g.length?`<ul class="list">${g.map(x=>vrow(x)).join('')}</ul>`:'<p class="empty sm">Seguro viagem, aluguel de carro, lembrancinhas.</p>')+`<button class="vadd" data-vg="add" data-tipo="gasto">+ Outro gasto</button>`;
  return h}
function vgMala(v,it){const l=it.filter(x=>x.tipo==='mala').sort((a,b)=>a.feito-b.feito||a.ct-b.ct),ok=l.filter(x=>x.feito).length;
  let h=`<form class="add" data-vgform="mala"><input name="t" placeholder="Adicionar item, ex.: protetor solar" maxlength="80" autocomplete="off" aria-label="Novo item da mala"><button>Adicionar</button></form>`;
  if(l.length)h+=`<p class="sub vgmc">${ok} de ${l.length} ${l.length>1?'itens':'item'} na mala</p><ul class="list">${l.map(x=>`<li class="item p-shop ${x.feito?'done':''}" data-iid="${esc(x.id)}"><button class="chk" data-vg="feito" aria-label="${x.feito?'Tirar da mala':'Colocar na mala'}: ${esc(x.t)}"></button><span class="body"><span class="tt">${esc(x.t)}</span></span><button class="x" data-vg="mdel" aria-label="Remover ${esc(x.t)}">×</button></li>`).join('')}</ul>`;
  else h+='<p class="empty">A lista começa vazia. Adicione itens ou use as sugestões.</p>';
  h+=`<button class="vadd" data-vg="sugestao">+ Adicionar sugestões básicas</button>`;
  if(ok)h+=`<button class="vadd" data-vg="mreset">Desmarcar tudo para a volta</button>`;
  return h}
function vgDetalhe(v){const it=vItens(v.id),c=vCustos(v);
  let h=`<div class="vgtop"><button class="vgback" data-vg="back">‹ Viagens</button><button class="link" data-vg="editv">Editar viagem</button></div>
  <div class="hero vghero"><p class="vgst">${esc(vStatus(v))}</p><p class="big">${esc(v.destino||v.nome||'Viagem')}</p>${v.nome&&v.destino?`<p class="sub">${esc(v.nome)}</p>`:''}${v.inicio||c.total?`<p class="sub">${v.inicio?esc(vPeriodo(v)):''}${v.inicio&&c.total?' · ':''}${c.total?money(c.total)+' previstos':''}</p>`:''}${vProximo(v,it)}<button class="vcbtn" data-vg="claude">${STAR}<span><b>Preencher com o Claude</b><small>Mande o PDF ou o print da reserva</small></span></button></div>
  <div class="vgtabs" role="tablist">${[['roteiro','Roteiro'],['reservas','Reservas'],['gastos','Gastos'],['mala','Mala']].map(([k,l])=>`<button role="tab" aria-selected="${VG.aba===k}" data-vg="aba" data-aba="${k}">${l}</button>`).join('')}</div><div class="vgbody">`;
  h+=({roteiro:vgRoteiro,reservas:vgReservas,gastos:vgGastos,mala:vgMala}[VG.aba]||vgRoteiro)(v,it,c);
  if(v.notas&&VG.aba==='roteiro')h+=`<h2 class="sec">Notas</h2><p class="vnotas">${esc(v.notas)}</p>`;
  return h+'</div>'}
function vViagens(){const box=$('#vgbox');if(mode==='loading')return void(box.innerHTML=loading());
  let v=VG.sel&&S.viagens.get(VG.sel);if(VG.sel&&!v&&mode==='db'){VG.sel='';ls.set('casa.vgsel','')}
  const op=box.querySelector('details[open]');box.innerHTML=v?vgDetalhe(v):vgLista();if(op&&box.querySelector('details'))box.querySelector('details').open=true}
/* viagem na agenda: voos, transfers, passeios e check-in/out viram compromissos */
const vgRota=x=>[x.info.de,x.info.para].filter(Boolean).join(' → ');
function vgAg(x,remover){const ids=['vg-'+x.id,'vg-'+x.id+'-s'],w={},v=S.viagens.get(x.v),dest=v?(v.destino||v.nome):'viagem';
  if(!remover&&x.d&&['voo','transfer','passeio','hosp'].includes(x.tipo)){const r=vgRota(x);
    if(x.tipo==='voo')w[ids[0]]={t:`Voo ${x.t}${r?' · '+r:''}`,d:x.d,h:x.h,hf:x.h2&&x.h&&x.h2>x.h?x.h2:''};
    else if(x.tipo==='transfer')w[ids[0]]={t:`Transfer ${x.t}${r?' · '+r:''}`,d:x.d,h:x.h};
    else if(x.tipo==='passeio')w[ids[0]]={t:x.t,d:x.d,h:x.h};
    else{w[ids[0]]={t:'Check-in: '+x.t,d:x.d,h:x.h};if(x.d2)w[ids[1]]={t:'Check-out: '+x.t,d:x.d2,h:x.h2}}}
  for(const id of ids){const q=w[id],cur=S.tarefas.get(id);
    if(!q){if(cur)del('tarefas',id);continue}
    const n=`Viagem ${dest}${x.local?' · '+x.local:''}`;
    if(cur&&cur.t===q.t&&cur.d===q.d&&cur.h===(q.h||'')&&cur.hf===(q.hf||'')&&cur.n===n&&cur.k==='e')continue;
    put('tarefas',{id,t:q.t,d:q.d,h:q.h||'',hf:q.hf||'',k:'e',p:cur?cur.p:'ambos',c:'Lazer',r:'',n,cor:cur?cur.cor:'',av:cur?cur.av:'',done:cur?cur.done:false,doneAt:cur?cur.doneAt:0,ct:cur?cur.ct:Date.now(),by:cur?cur.by:me})}}
function vput(x,opt){put('viagem_itens',x,opt);if(x.tipo!=='mala'&&x.tipo!=='gasto')vgAg(S.viagem_itens.get(x.id)||x)}
function vdel(x){del('viagem_itens',x.id);if(x.tipo!=='mala'&&x.tipo!=='gasto')vgAg(x,true)}
function vgAgBackfill(){if(ls.get('casa.vgag',0)>=1||!S.viagem_itens.size)return;for(const x of S.viagem_itens.values())if(x.d&&['voo','transfer','passeio','hosp'].includes(x.tipo)&&S.viagens.has(x.v))vgAg(x);ls.set('casa.vgag',1)}
/* Claude da viagem: lê PDFs e prints de reservas e preenche sozinho */
let vcArq=[],vcBusy=false,vcHist=[];
const vcSheet=()=>$('#svc');
function vcRender(){const box=$('#vcmsgs');
  box.innerHTML=vcHist.length?vcHist.map((m,i)=>m.de==='eu'?`<div class="vcm eu"><p>${esc(m.t)}</p>${m.arqs&&m.arqs.length?`<span class="vcfs">${m.arqs.map(a=>`<i>${esc(a)}</i>`).join('')}</span>`:''}</div>`
    :`<div class="vcm cl"><span class="from">Claude</span><p>${esc(m.t)}</p>${m.feitos&&m.feitos.length?`<ul>${m.feitos.map(f=>`<li>✓ ${esc(f)}</li>`).join('')}</ul>${m.undo?`<button type="button" class="link sm" data-vcundo="${i}">Desfazer</button>`:''}`:''}</div>`).join('')
    +(vcBusy?'<div class="vcm cl"><span class="from">Claude</span><p>Lendo…</p></div>':'')
    :`<p class="nhint">Mande o PDF ou o print da reserva, do bilhete, do voucher ou do e-mail de confirmação, e eu preencho a viagem. Também dá para escrever, ex.: "jantar no Mangai dia 7 às 20h".</p>`;
  $('#vcfiles').innerHTML=vcArq.map((a,i)=>`<span class="vcchip">${esc(a.nome)}<button type="button" data-vcrm="${i}" aria-label="Tirar ${esc(a.nome)}">×</button></span>`).join('');
  $('#vcsend').disabled=vcBusy;box.scrollTop=box.scrollHeight}
function openVC(){if(!S.viagens.get(VG.sel))return;vcSheet().hidden=false;vcRender();setTimeout(()=>$('#vctxt').focus(),60)}
const b64=buf=>{let s='';const u=new Uint8Array(buf);for(let i=0;i<u.length;i+=0x8000)s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));return btoa(s)};
async function vcLer(f){if(f.type==='application/pdf'||/\.pdf$/i.test(f.name)){if(f.size>6e6)throw new Error('O PDF '+f.name+' passa de 6 MB.');return{nome:f.name,tipo:'application/pdf',dados:b64(await f.arrayBuffer())}}
  if(!/^image\//.test(f.type))throw new Error('Mande PDF ou imagem.');
  const bmp=await createImageBitmap(f),k=Math.min(1,1800/Math.max(bmp.width,bmp.height)),cv=document.createElement('canvas');cv.width=Math.round(bmp.width*k);cv.height=Math.round(bmp.height*k);
  const cx=cv.getContext('2d');cx.fillStyle='#fff';cx.fillRect(0,0,cv.width,cv.height);cx.drawImage(bmp,0,0,cv.width,cv.height);
  return{nome:f.name||'imagem',tipo:'image/jpeg',dados:cv.toDataURL('image/jpeg',.85).split(',')[1]}}
$('#vcfile').addEventListener('change',async e=>{const fs=[...e.target.files];e.target.value='';
  for(const f of fs){if(vcArq.length>=4){toast('No máximo 4 arquivos por vez.');break}try{vcArq.push(await vcLer(f))}catch(err){toast(err.message||'Não consegui abrir esse arquivo.')}}
  const tot=vcArq.reduce((s,a)=>s+a.dados.length,0);if(tot>12e6){vcArq.pop();toast('Arquivos grandes demais. Mande um de cada vez.')}vcRender()});
function vcPrompt(v,texto,nArq){const it=vItens(v.id).filter(x=>x.tipo!=='mala'),map={};
  const lin=it.map((x,i)=>{map['i'+(i+1)]=x.id;const inf=Object.entries(x.info).filter(([k])=>k!=='n').map(([k,val])=>k+'='+val).join(' ');return[`i${i+1}`,x.tipo,x.t,x.d,x.h,x.d2,x.h2,x.valor||'',x.local,inf].join('|').replace(/\|+$/,'')}).join('\n')||'(nenhum)';
  const mala=vItens(v.id).filter(x=>x.tipo==='mala').map(x=>x.t).join(', ')||'(vazia)';
  return{map,prompt:`Você organiza a viagem do casal ${P.ivan} e ${P.joyce} no app Casa Barros. Hoje: ${today()}.
Viagem: destino=${v.destino}; nome=${v.nome}; ida=${v.inicio}; volta=${v.fim}; pessoas=${v.pessoas}; comida_por_dia=${v.comida}.
Itens cadastrados (id|tipo|título|data|hora|data2|hora2|valor|local|detalhes):
${lin}
Mala: ${mala}
${nArq?`Arquivos anexados: ${nArq}. Leia todos com atenção (reservas, bilhetes, vouchers, e-mails).\n`:''}Pedido: «${(texto||'Preencha a viagem com o que estiver nos arquivos.').slice(0,2000)}»
Responda só com JSON: {"resposta":"curta, em português, sem travessões","viagem":{},"novos":[],"atualizar":[]}
viagem: só campos a definir ou corrigir (destino,nome,inicio,fim,pessoas,comida). novos: itens {tipo,t,d,h,d2,h2,valor,local,de,para,loc,cod,tel,link,n}. atualizar: {id:"i1",...só os campos que mudam}.
Tipos: voo (passagem aérea, ônibus ou trem; t=companhia e número; de, para; d=data; h=saída; h2=chegada; loc=localizador), hosp (t=nome; local=endereço; d,h=check-in; d2,h2=check-out; cod=código da reserva; tel; link), transfer (t=empresa ou serviço; de, para; d; h; tel), passeio (t; d; h; local), gasto (t; valor), mala (t).
Regras: datas AAAA-MM-DD, horas HH:MM 24h, valor em reais como número (total pago). Se um mesmo valor cobre vários itens (ida e volta compradas juntas), coloque o valor só no primeiro e 0 nos outros. Ida e volta são dois itens voo; cada trecho com conexão é um item. Se o item já existe, use atualizar em vez de novos. Só mude a viagem se a informação vier do pedido ou dos arquivos. Nunca invente dados que não estão lá. Se for só uma pergunta, responda e deixe as listas vazias.`}}
async function vcEnviar(){if(vcBusy)return;const v=S.viagens.get(VG.sel);if(!v)return;const texto=$('#vctxt').value.trim();if(!texto&&!vcArq.length)return;
  if(!navigator.onLine)return toast('Sem internet agora. O Claude precisa de conexão.');
  const arqs=vcArq;vcArq=[];$('#vctxt').value='';vcHist.push({de:'eu',t:texto||'Preencher com os arquivos',arqs:arqs.map(a=>a.nome)});vcBusy=true;vcRender();
  const{map,prompt}=vcPrompt(v,texto,arqs.length);
  try{const{data,error}=await sb.functions.invoke('ia',{body:{prompt,arquivos:arqs.map(a=>({tipo:a.tipo,dados:a.dados})),max:arqs.length?2000:900}});
    if(error){let c='';try{const b=await error.context.json();c=b&&b.erro}catch(x){}throw new Error(c||'falhou')}
    if(!data||!data.ok)throw new Error((data&&data.erro)||'falhou');
    const r=data.data||{},feitos=[],undo=[],cv=S.viagens.get(v.id);
    const ISOr=/^\d{4}-\d\d-\d\d$/,HMr=/^\d\d:\d\d$/,TIP=['voo','hosp','transfer','passeio','gasto','mala'];
    const norm=o=>{const info={};for(const k of VINFO)if(o[k]!=null&&o[k]!=='')info[k]=String(o[k]);return{t:String(o.t||'').trim().slice(0,140),d:ISOr.test(o.d)?o.d:'',h:HMr.test(o.h)?o.h:'',d2:ISOr.test(o.d2)?o.d2:'',h2:HMr.test(o.h2)?o.h2:'',valor:Math.max(0,typeof o.valor==='number'?o.valor:parseValor(o.valor)),local:String(o.local||'').slice(0,200),info}};
    if(r.viagem&&typeof r.viagem==='object'&&cv){const nv={...cv};let mud=false;for(const k of ['destino','nome','inicio','fim','pessoas','comida']){const val=r.viagem[k];if(val==null||val==='')continue;
        if((k==='inicio'||k==='fim')&&!ISOr.test(val))continue;nv[k]=k==='pessoas'?parseInt(val)||cv.pessoas:k==='comida'?Number(val)||cv.comida:String(val).slice(0,80);mud=mud||nv[k]!==cv[k]}
      if(nv.inicio&&nv.fim&&nv.fim<nv.inicio)[nv.inicio,nv.fim]=[nv.fim,nv.inicio];
      if(mud){put('viagens',nv);undo.push(()=>put('viagens',cv));feitos.push('Viagem: '+[nv.destino,vPeriodo(nv)].filter(Boolean).join(' · '))}}
    let ct=Date.now();
    for(const o of (Array.isArray(r.novos)?r.novos:[]).slice(0,30)){const tipo=TIP.includes(o.tipo)?o.tipo:'';const n=norm(o);if(!tipo||!n.t)continue;
      const x={id:uid(),v:v.id,tipo,...n,feito:false,ct:ct++,by:me};vput(x,{novo:true});undo.push(()=>vdel(x));feitos.push(`${tipo==='mala'?'Mala':VNOVO[tipo]}: ${n.t}${n.d?' · '+vdm(n.d):''}`)}
    for(const o of (Array.isArray(r.atualizar)?r.atualizar:[]).slice(0,30)){const old=S.viagem_itens.get(map[o.id]);if(!old)continue;const n=norm({...old,...old.info,...o});
      const x={...old,...Object.fromEntries(Object.entries(n).filter(([k,val])=>k==='info'?true:o[k]!=null&&o[k]!=='')),info:{...old.info,...n.info}};vput(x);undo.push(()=>vput(old));feitos.push('Atualizado: '+x.t)}
    vcHist.push({de:'cl',t:String(r.resposta||'').trim()||(feitos.length?'Pronto!':'Não encontrei nada para preencher.'),feitos,undo:undo.length?undo:null});render()}
  catch(e){vcArq=arqs;const c=e&&e.message;vcHist.push({de:'cl',t:c==='arquivo_grande'?'Os arquivos ficaram grandes demais. Mande um de cada vez.':c==='arquivo_invalido'?'Não consegui ler esse arquivo. Mande em PDF, JPG ou PNG.':iaErro(e)})}
  finally{vcBusy=false;vcRender()}}
$('#vcf').addEventListener('submit',e=>{e.preventDefault();vcEnviar()});
$('#vctxt').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&matchMedia('(pointer:fine)').matches){e.preventDefault();vcEnviar()}});
$('#svc').addEventListener('click',e=>{const rm=e.target.closest('[data-vcrm]');if(rm){vcArq.splice(+rm.dataset.vcrm,1);return vcRender()}
  const u=e.target.closest('[data-vcundo]');if(u){const m=vcHist[+u.dataset.vcundo];if(m&&m.undo){m.undo.slice().reverse().forEach(f=>f());m.undo=null;m.feitos=m.feitos.map(f=>f+' (desfeito)');render();vcRender();toast('Desfeito')}}});
/* formulário da viagem */
let vgEditing=null;
function openViagem(v,foco){vgEditing=v?v.id:null;aberto.v=v;$('#vgtitle').textContent=v?'Editar viagem':'Nova viagem';$('#vgdel').hidden=!v;
  $('#vgdest').value=v?v.destino:'';$('#vgnome').value=v?v.nome:'';$('#vgini').value=v?v.inicio:'';$('#vgfim').value=v?v.fim:'';
  $('#vgpes').value=v?v.pessoas:2;$('#vgcom').value=v&&v.comida?String(v.comida.toFixed(2)).replace('.',','):'';$('#vgnot').value=v?v.notas:'';
  $('#svg').hidden=false;setTimeout(()=>{const el=foco==='comida'?$('#vgcom'):!v?$('#vgdest'):null;if(el)el.focus()},60)}
$('#vgf').addEventListener('submit',e=>{e.preventDefault();const destino=$('#vgdest').value.trim();if(!destino)return;const old=vgEditing&&S.viagens.get(vgEditing);
  let ini=$('#vgini').value,fim=$('#vgfim').value;if(ini&&fim&&fim<ini)[ini,fim]=[fim,ini];
  const o={id:vgEditing||uid(),destino,nome:$('#vgnome').value.trim(),inicio:ini,fim:fim||ini,pessoas:Math.max(1,Math.min(20,parseInt($('#vgpes').value)||2)),comida:parseValor($('#vgcom').value),notas:$('#vgnot').value.trim(),ct:old?old.ct:Date.now(),by:old?old.by:me};
  put('viagens',o,{novo:!old,base:aberto.v});if(old)vItens(o.id).forEach(x=>{if(x.tipo!=='mala'&&x.tipo!=='gasto')vgAg(x)});$('#svg').hidden=true;if(!old){VG.sel=o.id;VG.aba='roteiro';ls.set('casa.vgsel',o.id)}render();toast(old?'Viagem atualizada':'Viagem criada')});
$('#vgdel').addEventListener('click',()=>{const v=S.viagens.get(vgEditing);if(!v)return;const it=vItens(v.id);
  it.forEach(x=>vdel(x));del('viagens',v.id);$('#svg').hidden=true;VG.sel='';ls.set('casa.vgsel','');render();
  toast('Viagem excluída',()=>{put('viagens',v);it.forEach(x=>vput(x));VG.sel=v.id;render()})});
/* formulário de item (passagem, hospedagem, transfer, passeio, gasto) */
let viEditing=null,viTipo='passeio';
function openItem(tipo,x,dia){viTipo=x?x.tipo:tipo;viEditing=x?x.id:null;aberto.i=x;const f=VF[viTipo];if(!f)return;
  const fem=viTipo==='voo'||viTipo==='hosp';$('#vititle').textContent=(x?'Editar ':fem?'Nova ':'Novo ')+VNOVO[viTipo].toLowerCase();
  const val=k=>{if(!x)return k==='d'&&dia!==undefined?dia:'';if(VINFO.includes(k))return x.info[k]||'';if(k==='valor')return x.valor?String(x.valor.toFixed(2)).replace('.',','):'';return x[k]||''};
  let h='',half=[];const fld=([k,l,t,ph,req])=>{const v=esc(val(k)),p=ph?` placeholder="${esc(ph)}"`:'';
    if(t==='area')return`<label>${l}<textarea name="${k}" rows="2" maxlength="600"${p}>${v}</textarea></label>`;
    if(t==='money')return`<label>${l}<input name="${k}" inputmode="decimal" maxlength="14" placeholder="0,00" value="${v}"></label>`;
    return`<label>${l}<input name="${k}" type="${t==='url'?'url':t==='tel'?'tel':t}"${req?' required':''} maxlength="${t==='url'?300:120}"${p} value="${v}"></label>`};
  for(const s of f){if(s[5]){half.push(fld(s));if(half.length===2){h+=`<div class="two">${half.join('')}</div>`;half=[]}}else{if(half.length){h+=half.join('');half=[]}h+=fld(s)}}
  if(half.length)h+=half.join('');
  $('#vifields').innerHTML=h;$('#videl').hidden=!x;enhancePickers($('#svi'));$('#svi').hidden=false;setTimeout(()=>{if(!x)$('#vifields input').focus()},60)}
$('#vif').addEventListener('submit',e=>{e.preventDefault();const fm=new FormData($('#vif')),g=k=>String(fm.get(k)??'').trim();const t=g('t');if(!t)return;
  const old=viEditing&&S.viagem_itens.get(viEditing),info={...(old?old.info:{})};for(const k of VINFO)if(fm.has(k))info[k]=g(k);
  let d=g('d'),d2=g('d2');if(viTipo==='hosp'&&d&&d2&&d2<d)[d,d2]=[d2,d];
  const o={id:viEditing||uid(),v:old?old.v:VG.sel,tipo:viTipo,t,d,h:g('h'),d2,h2:g('h2'),valor:parseValor(g('valor')),local:g('local'),info,feito:old?old.feito:false,ct:old?old.ct:Date.now(),by:old?old.by:me};
  if(!o.v)return;vput(o,{novo:!old,base:aberto.i});$('#svi').hidden=true;render();toast(old?'Atualizado':VNOVO[viTipo]+(viTipo==='voo'||viTipo==='hosp'?' salva':' salvo'))});
$('#videl').addEventListener('click',()=>{const x=S.viagem_itens.get(viEditing);if(!x)return;vdel(x);$('#svi').hidden=true;render();toast('Removido',()=>vput(x))});
/* cliques e formulários da tela */
$('#vgbox').addEventListener('submit',e=>{const f=e.target.closest('[data-vgform]');if(!f)return;e.preventDefault();const inp=f.querySelector('input'),t=inp.value.trim();if(!t||!VG.sel)return;
  put('viagem_itens',{id:uid(),v:VG.sel,tipo:'mala',t,d:'',h:'',d2:'',h2:'',valor:0,local:'',info:{},feito:false,ct:Date.now(),by:me});render();setTimeout(()=>{const i=$('#vgbox [data-vgform] input');if(i)i.focus()},30)});
const vgClick=async e=>{const el=e.target.closest('[data-vg]');if(!el)return;const a=el.dataset.vg,li=el.closest('[data-iid]'),iid=el.dataset.iid||(li&&li.dataset.iid),x=iid&&S.viagem_itens.get(iid),v=S.viagens.get(VG.sel);
  if(a==='open'){VG.sel=el.dataset.vid;ls.set('casa.vgsel',VG.sel);scrollTo(0,0);return render()}
  if(a==='back'){VG.sel='';ls.set('casa.vgsel','');scrollTo(0,0);return render()}
  if(a==='nova')return openViagem(null);
  if(a==='claude')return openVC();
  if(a==='editv')return openViagem(v);
  if(a==='comida')return openViagem(v,'comida');
  if(a==='aba'){VG.aba=el.dataset.aba;ls.set('casa.vgaba',VG.aba);return render()}
  if(a==='add')return openItem(el.dataset.tipo,null,el.dataset.d);
  if(a==='edit'){if(x&&x.tipo!=='mala')openItem(x.tipo,x);return}
  if(a==='feito'&&x){vput({...x,feito:!x.feito});return render()}
  if(a==='mdel'&&x){del('viagem_itens',x.id);render();return toast('Item removido',()=>put('viagem_itens',x))}
  if(a==='mreset'){vItens(VG.sel).filter(y=>y.tipo==='mala'&&y.feito).forEach(y=>put('viagem_itens',{...y,feito:false}));render();return toast('Lista pronta para a volta')}
  if(a==='sugestao'&&v){const tem=new Set(vItens(v.id).filter(y=>y.tipo==='mala').map(y=>semKey(y.t)));let n=0,ct=Date.now();
    for(const t of MALA_SUG)if(!tem.has(semKey(t))){put('viagem_itens',{id:uid(),v:v.id,tipo:'mala',t,d:'',h:'',d2:'',h2:'',valor:0,local:'',info:{},feito:false,ct:ct+n,by:me});n++}
    render();return toast(n?`${n} ${n>1?'itens adicionados':'item adicionado'}`:'As sugestões já estão na lista')}
  if(a==='copy'){try{await navigator.clipboard.writeText(el.dataset.txt);toast('Copiado: '+el.dataset.txt)}catch(_){toast(el.dataset.txt)}return}};
$('#vgbox').addEventListener('click',vgClick);$('#hoje').addEventListener('click',vgClick);

function vChat(){const box=$('#msgs');if(mode==='loading'){box.innerHTML=loading();return}
  const list=[...S.mensagens.values()].sort((a,b)=>a.ts-b.ts);
  const near=innerHeight+scrollY>=document.documentElement.scrollHeight-160;
  let h='',last='';
  if(!list.length&&!thinking)h=`<p class="empty">Nenhuma mensagem ainda. Escreva um recado para ${esc(P[me==='ivan'?'joyce':'ivan'])}, ou toque na estrela ao lado do campo para chamar o Claude. Começar a mensagem com "Claude," também chama ele.</p>`;
  for(const m of list){const d=iso(new Date(m.ts));if(d!==last){h+=`<p class="dsep">${relDay(d)}</p>`;last=d}
    const tm=new Date(m.ts),eu=m.a===me,cl=m.a==='claude'||m.a==='ia';
    h+=`<div class="msg ${cl?'cl':eu?'me':'ot'} p-${cl?'ambos':m.a}">${eu?'':`<span class="from">${esc(P[m.a])}${cl&&m.by?' para '+esc(P[m.by]):''}</span>`}<p>${esc(m.t)}</p>${m.ch.length?`<ul>${m.ch.map(c=>`<li>${esc(c)}</li>`).join('')}</ul>`:''}${undos[m.id]?`<button class="link sm" data-undo="${esc(m.id)}">Desfazer essas alterações</button>`:''}<span class="tm">${pad(tm.getHours())}:${pad(tm.getMinutes())}</span></div>`}
  if(thinking)h+='<div class="msg cl p-ambos"><span class="from">Claude</span><p>Pensando…</p></div>';
  box.innerHTML=h;
  if(near||forceBottom){forceBottom=false;requestAnimationFrame(()=>scrollTo(0,document.documentElement.scrollHeight))}
  const mx=list.length?list[list.length-1].ts:0;if(mx>seen){seen=mx;ls.set('casa.seen',seen)}}

function render(){$('#date').textContent=cap(fLong.format(new Date()));
  const td0=today(),pend=[...S.tarefas.values()].filter(t=>mine(t)&&isTask(t)&&!t.done&&t.d),open=pend.filter(t=>t.d===td0).length,atr=pend.filter(t=>t.d<td0).length;
  $('#dsub').textContent=mode==='loading'?'':[open?`${open} ${open>1?'tarefas pendentes':'tarefa pendente'} hoje`:'',atr?`${atr} ${atr>1?'atrasadas':'atrasada'}`:''].filter(Boolean).join(' · ')||'Nenhuma pendência para hoje';
  document.querySelectorAll('[data-who]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.who===who));
  document.querySelectorAll('.view').forEach(v=>v.hidden=v.id!=='v-'+view);
  document.querySelectorAll('.tab').forEach(b=>b.dataset.go===view?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
  $('#fab').hidden=view==='compras'||view==='chat'||view==='casa'||view==='dev'||view==='viagens';document.body.dataset.v=view;
  const un=me?[...S.mensagens.values()].filter(m=>m.ts>seen&&m.a!==me&&!(m.by===me&&(m.a==='ia'||m.a==='claude'))).length:0;
  $('#badge').hidden=!un||view==='chat';$('#ldot').hidden=!un||view==='chat';$('#badge').textContent=un>9?'9+':un;
  ({hoje:vHoje,tarefas:vTarefas,agenda:vAgenda,compras:vCompras,casa:vCasa,dev:vDev,chat:vChat,viagens:vViagens})[view]();
  if(!$('#ssemp').hidden)renderSempre()}

function go(v){if(v==='contas'||v==='cecilia')v='casa';if(v==='devocional')v='dev';if(v==='viagem')v='viagens';if(!['hoje','tarefas','agenda','compras','casa','dev','chat','viagens'].includes(v))v='hoje';view=v;forceBottom=v==='chat';if(location.hash!=='#'+v)try{history.replaceState(null,'','#'+v)}catch(e){}if(v!=='chat')scrollTo(0,0);render()}

function complete(t){
  if(t.r&&t.d){const nx={...t,id:uid(),d:nextDate(t.d,t.r),done:false,doneAt:0,ct:Date.now()};
    const nt={...t,r:'',done:true,doneAt:Date.now()};put('tarefas',nt);put('tarefas',nx);
    return{msg:'Feita. Próxima: '+relDay(nx.d),undo:()=>{del('tarefas',nx.id);put('tarefas',t,{base:nt})}}}
  const nt={...t,done:true,doneAt:Date.now()};put('tarefas',nt);return{msg:'Tarefa concluída',undo:()=>put('tarefas',t,{base:nt})}}
function toggle(id){const t=S.tarefas.get(id);if(!t)return;
  if(t.done)return put('tarefas',{...t,done:false,doneAt:0});const r=complete(t);toast(r.msg,r.undo)}

function grow(){const t=$('#min');t.style.height='auto';t.style.height=Math.min(t.scrollHeight+3,120)+'px'}
function sendMsg(ask){const t=$('#min').value.trim();if(!t||!me||mode==='loading')return;
  const call=ask||/^@?(claude|gemini|ia)\b/i.test(t);
  put('mensagens',{id:uid(),a:me,t:t.slice(0,4000),ts:Date.now(),ch:[]},{novo:true});
  $('#min').value='';grow();forceBottom=true;render();if(call)askChat(t)}
$('#mform').addEventListener('submit',e=>{e.preventDefault();sendMsg(false)});
$('#mia').addEventListener('click',()=>sendMsg(true));
$('#min').addEventListener('input',grow);
$('#min').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!matchMedia('(pointer:coarse)').matches){e.preventDefault();sendMsg(false)}});

let fmode='t',fEdit=false;
function fModo(m){fmode=m;const ev=m==='e';document.querySelectorAll('[data-fk]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.fk===m));
  $('#stitle').textContent=(fEdit?'Editar ':'Nov'+(ev?'o ':'a '))+(ev?'compromisso':'tarefa');$('#fkw').hidden=!ev;$('#ftl').firstChild.textContent=ev?'Compromisso':'O que fazer';
  if(!$('#ft').dataset.ph)$('#ft').placeholder=ev?'Ex.: consulta, aula, reunião':'Ex.: pagar a conta de luz';
  if(ev&&!$('#fd').value)$('#fd').value=view==='agenda'?sel:today()}
document.querySelector('.fkind').addEventListener('click',e=>{const b=e.target.closest('[data-fk]');if(b)fModo(b.dataset.fk)});
const aberto={};
function openSheet(t,preset){editing=t?t.id:null;aberto.f=t;fEdit=!!t;$('#ft').dataset.ph='';$('#fdel').hidden=!t;$('#fk').checked=!!t&&t.k==='te';
  $('#ft').value=t?t.t:'';$('#fd').value=t?t.d:(view==='agenda'?sel:view==='hoje'?today():'');$('#fh').value=t?t.h:'';$('#fhf').value=t?t.hf:'';avSet(t?avList(t):AVPAD);
  const p=t?t.p:(who==='todos'?'ambos':who);document.querySelectorAll('[name=fp]').forEach(r=>r.checked=r.value===p);
  corSet(t?t.cor:'');$('#fc').value=t?(CATS.includes(t.c)?t.c:''):(preset&&preset.c)||'';$('#fr').value=t?t.r:'';$('#fn').value=t?t.n:'';
  fModo(t?(t.k==='e'||(t.k==='te'&&view==='agenda')?'e':'t'):(preset&&preset.k)||'e');
  $('#sheet').hidden=false;setTimeout(()=>{if(!t)$('#ft').focus()},60)}
function corSet(c){document.querySelectorAll('#fcor [data-cor]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.cor===(c||'')))}
const corGet=()=>(document.querySelector('#fcor [data-cor][aria-pressed=true]')||{dataset:{cor:''}}).dataset.cor;
$('#fcor').innerHTML=`<button type="button" data-cor="" class="cauto" aria-label="Cor da pessoa" title="Cor da pessoa">Auto</button>`+CORES.map(([k,h,n])=>`<button type="button" data-cor="${k}" style="--sw:${h}" aria-label="${n}" title="${n}"></button>`).join('');
$('#fcor').addEventListener('click',e=>{const b=e.target.closest('[data-cor]');if(b)corSet(b.dataset.cor)});
function avSet(l){document.querySelectorAll('#fav [data-av]').forEach(b=>b.setAttribute('aria-pressed',l.includes(+b.dataset.av)));avHint()}
function avGet(){return[...document.querySelectorAll('#fav [data-av][aria-pressed=true]')].map(b=>+b.dataset.av).sort((a,b)=>b-a)}
function avHint(){const sem=!$('#fh').value;$('.avset').classList.toggle('off',sem);$('#favh').textContent=sem?'Os avisos precisam de um horário de início. Sem horário, aparece no resumo das 7h.':avGet().length?'':'Sem avisos para este compromisso.'}
$('#fav').addEventListener('click',e=>{const b=e.target.closest('[data-av]');if(!b)return;b.setAttribute('aria-pressed',b.getAttribute('aria-pressed')!=='true');avHint()});
$('#fh').addEventListener('change',avHint);$('#fh').addEventListener('input',avHint);
function closeSheet(){$('#sheet').hidden=true;editing=null}
$('#f').addEventListener('submit',e=>{e.preventDefault();pkClose();const title=$('#ft').value.trim();if(!title)return;
  const old=editing&&S.tarefas.get(editing),r=$('#fr').value;let d=$('#fd').value;if(r&&!d)d=today();
  const h=$('#fh').value,hf=$('#fhf').value;if(hf&&!h)return toast('Escolha a hora de início também.');if(hf&&hf<=h)return toast('O fim precisa ser depois do início.');
  const avs=avGet(),av=avs.length?(avs.join(',')===AVPAD.join(',')?'':avs.join(',')):'-';
  if(fmode==='e'&&!d)return toast('Escolha o dia do compromisso.');
  const k=fmode==='e'?($('#fk').checked?'te':'e'):(old&&old.k==='te'?'te':'t');
  const o={id:editing||uid(),t:title,d,h,hf,av,k,p:(document.querySelector('[name=fp]:checked')||{}).value||'ambos',c:$('#fc').value,r,n:$('#fn').value.trim(),cor:corGet(),done:old?old.done:false,doneAt:old?old.doneAt:0,ct:old?old.ct:Date.now(),by:old?old.by:me};
  put('tarefas',o,{novo:!old,base:aberto.f});closeSheet();toast(fmode==='e'?(old?'Compromisso atualizado':k==='te'?'Compromisso marcado e colocado nas tarefas':'Compromisso marcado'):(old?'Tarefa atualizada':'Tarefa criada'))});
$('#fdel').addEventListener('click',()=>{const t=S.tarefas.get(editing);if(!t)return;del('tarefas',t.id);closeSheet();toast('Tarefa excluída',()=>put('tarefas',t))});
$('#undo').addEventListener('click',()=>{const f=undoFn;undoFn=null;$('#toast').classList.remove('on');if(f)f()});
$('#q').addEventListener('input',e=>{q=e.target.value;vTarefas()});
$('#avf').addEventListener('submit',e=>{e.preventDefault();const t=$('#avt').value.trim();if(!t)return;
  put('avisos',{id:uid(),t:t.slice(0,140),ate:$('#avd').value,ct:Date.now(),by:me},{novo:true});$('#sav').hidden=true;toast('Aviso fixado')});
$('#cform').addEventListener('submit',e=>{e.preventDefault();const v=$('#cin').value.trim();if(!v)return;put('compras',{id:uid(),t:v.slice(0,80),done:false,ct:Date.now(),by:me},{novo:true});$('#cin').value='';$('#cin').focus()});
$('#prev').addEventListener('click',()=>{const[y,m]=cur.split('-').map(Number);cur=iso(new Date(y,m-2,1)).slice(0,7);vAgenda()});
$('#next').addEventListener('click',()=>{const[y,m]=cur.split('-').map(Number);cur=iso(new Date(y,m,1)).slice(0,7);vAgenda()});
$('#fab').addEventListener('click',()=>openSheet(null));
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!$('#sheet').hidden)closeSheet();for(const s of ['#nc','#ask','#skc','#ssemp','#ssiri','#svg','#svi','#svc'])$(s).hidden=true}});

/* ---------- formulários: conta, Cecília, de sempre ---------- */
let kEditing=null;
$('#kr').innerHTML=Object.entries(RC).map(([k,v])=>`<option value="${k}">${v}</option>`).join('');
function openConta(c){kEditing=c?c.id:null;aberto.k=c;$('#ktitle').textContent=c?'Editar conta':'Nova conta';$('#kdel').hidden=!c;
  $('#kt').value=c?c.t:'';$('#kv').value=c&&c.valor?String(c.valor.toFixed(2)).replace('.',','):'';$('#kd').value=c?c.venc:'';$('#kr').value=c?c.r:'m';$('#kn').value=c?c.n:'';
  const p=c?c.p:'ambos';document.querySelectorAll('[name=kp]').forEach(r=>r.checked=r.value===p);
  $('#skc').hidden=false;setTimeout(()=>{if(!c)$('#kt').focus()},60)}
$('#kf').addEventListener('submit',e=>{e.preventDefault();const t=$('#kt').value.trim();if(!t)return;const old=kEditing&&S.contas.get(kEditing);
  const o={id:kEditing||uid(),t,valor:parseValor($('#kv').value),venc:$('#kd').value||today(),r:$('#kr').value,p:(document.querySelector('[name=kp]:checked')||{}).value||'ambos',n:$('#kn').value.trim(),pago:old?old.pago:false,pagoEm:old?old.pagoEm:0,ct:old?old.ct:Date.now(),by:old?old.by:me};
  put('contas',o,{novo:!old,base:aberto.k});$('#skc').hidden=true;toast(old?'Conta atualizada':'Conta salva')});
$('#kdel').addEventListener('click',()=>{const c=S.contas.get(kEditing);if(!c)return;del('contas',c.id);$('#skc').hidden=true;toast('Conta excluída',()=>put('contas',c))});
function nextVenc(d,r){if(r==='a'){const x=parse(d);x.setFullYear(x.getFullYear()+1);return iso(x)}return nextDate(d,'m')}
function payConta(id){const c=S.contas.get(id);if(!c)return;
  if(c.pago){put('contas',{...c,pago:false,pagoEm:0});return toast('Pagamento desmarcado')}
  if(c.r&&c.venc){const nv=nextVenc(c.venc,c.r),dup=[...S.contas.values()].some(x=>x.id!==c.id&&!x.pago&&semKey(x.t)===semKey(c.t)&&x.venc===nv);
    const nx={...c,id:uid(),venc:nv,pago:false,pagoEm:0,ct:Date.now()};put('contas',{...c,r:'',pago:true,pagoEm:Date.now()});if(!dup)put('contas',nx);
    return toast(`Paga. Próxima: ${dm(nv)}`,()=>{if(!dup)del('contas',nx.id);put('contas',c)})}
  put('contas',{...c,pago:true,pagoEm:Date.now()});toast('Conta paga',()=>put('contas',c))}
$('#selist').addEventListener('change',sempreCount);
$('#selist').addEventListener('click',e=>{const b=e.target.closest('[data-sdel]');if(!b)return;const x=S.sempre.get(b.closest('[data-sid]').dataset.sid);if(x){del('sempre',x.id);toast('Saiu dos de sempre',()=>put('sempre',x))}});
$('#seform').addEventListener('submit',e=>{e.preventDefault();const v=$('#sein').value.trim();if(!v)return;if(!addSempre(v))toast('Esse item já está nos de sempre');$('#sein').value='';$('#sein').focus()});
$('#seadd').addEventListener('click',()=>{const ids=[...$('#selist').querySelectorAll('input:checked')].map(i=>i.closest('[data-sid]').dataset.sid);const novos=[];
  ids.forEach((id,i)=>{const x=S.sempre.get(id);if(!x)return;const o={id:uid(),t:x.t,done:false,ct:Date.now()+i,by:me};novos.push(o);put('compras',o,{novo:true})});
  $('#ssemp').hidden=true;if(novos.length)toast(`${novos.length} ${novos.length>1?'itens adicionados':'item adicionado'}`,()=>novos.forEach(o=>del('compras',o.id)))});



/* ---------- atalho da Siri ---------- */
const FN_ATALHO=SB_URL+'/functions/v1/atalho?k=';
async function openSiri(novo){$('#nc').hidden=true;$('#ssiri').hidden=false;$('#surl').value='Carregando…';$('#scopy').disabled=true;
  const{data,error}=await sb.rpc('meu_atalho',{novo:!!novo});
  if(error||!data){$('#surl').value='Não foi possível carregar. Tente de novo.';return}
  $('#surl').value=FN_ATALHO+data;$('#scopy').disabled=false;if(novo)toast('Endereço novo criado. Atualize no atalho.')}
$('#siriopen').addEventListener('click',()=>openSiri(false));
$('#scopy').addEventListener('click',async()=>{const v=$('#surl').value;try{await navigator.clipboard.writeText(v);toast('Endereço copiado')}catch(e){$('#surl').select();toast('Selecione e copie o endereço')}});
let sArm=false;$('#snew').addEventListener('click',()=>{if(!sArm){sArm=true;$('#snew').textContent='Toque de novo: o atalho antigo para de funcionar';setTimeout(()=>{sArm=false;$('#snew').textContent='Criar endereço novo'},4000);return}sArm=false;$('#snew').textContent='Criar endereço novo';openSiri(true)});

let armed=null;
document.addEventListener('click',e=>{const el=e.target.closest('[data-act],[data-go],[data-who],[data-day],[data-sday],[data-hsel],[data-vgo],[data-close],[data-nclose],[data-aclose],[data-undo],[data-xclose],#clear,#sempreopen');if(!el)return;
  if(el.dataset.xclose!==undefined){el.closest('.sheet').hidden=true;return}
  if(el.id==='sempreopen')return openSempre();
  if(el.dataset.aclose!==undefined){recCancel=true;micStop();$('#ask').hidden=true;return}
  if(el.dataset.undo){const f=undos[el.dataset.undo];delete undos[el.dataset.undo];if(f)f.slice().reverse().forEach(x=>x());toast('Alterações desfeitas');return render()}
  if(el.dataset.nclose!==undefined){$('#nc').hidden=true;return}
  if(el.id==='clear'){if(armed!==el){armed=el;el.textContent='Toque de novo para limpar';setTimeout(()=>{if(armed===el){armed=null;el.textContent='Limpar comprados'}},3000);return}
    armed=null;const got=[...S.compras.values()].filter(x=>x.done);got.forEach(x=>del('compras',x.id));toast('Itens comprados removidos',()=>got.forEach(x=>put('compras',x)));return}
  if(el.dataset.close!==undefined)return closeSheet();
  if(el.dataset.go)return go(el.dataset.go);
  if(el.dataset.who){who=el.dataset.who;savePrefs();return render()}
  if(el.dataset.vgo){VG.sel=el.dataset.vid;VG.aba=el.dataset.vgo;ls.set('casa.vgsel',VG.sel);ls.set('casa.vgaba',VG.aba);go('viagens');return scrollTo(0,0)}
  if(el.dataset.day){sel=el.dataset.day;return vAgenda()}
  if(el.dataset.hsel!==undefined){const d=el.dataset.hsel;hSem=d&&d!==hSem?d:null;return vHoje()}
  if(el.dataset.sday){hSem=null;sel=el.dataset.sday;cur=sel.slice(0,7);return go('agenda')}
  const id=el.closest('li')?.dataset.id,a=el.dataset.act,li=el.closest('li');
  if(a&&a.startsWith('dev'))return devAct(a);
  if(a==='anew'){$('#avt').value='';$('#avd').value='';$('#sav').hidden=false;setTimeout(()=>$('#avt').focus(),50);return}
  if(a==='adel'){const aid=li.dataset.aid,x=S.avisos.get(aid);if(x){del('avisos',aid);toast('Aviso dispensado',()=>put('avisos',x))}return}
  if(a==='knew')return openConta(null);if(a==='kedit')return openConta(S.contas.get(li.dataset.cid));if(a==='kpay')return payConta(li.dataset.cid);
  if(a==='cfav'){const x=S.compras.get(id);if(!x)return;const f=isSempre(x.t);if(f){del('sempre',f.id);toast('Saiu dos de sempre',()=>put('sempre',f))}else{addSempre(x.t);toast('Salvo nos de sempre')}return}
  if(a==='toggle')toggle(id);else if(a==='edit')openSheet(S.tarefas.get(id));
  else if(a==='ctoggle'){const x=S.compras.get(id);if(x){del('compras',id);toast('Comprado: '+x.t,()=>put('compras',{...x,done:false}))}}
  else if(a==='cdel'){const x=S.compras.get(id);if(x){del('compras',id);toast('Item removido',()=>put('compras',x))}}});
addEventListener('hashchange',()=>go(location.hash.slice(1)));
setInterval(()=>{if(today()!==shownDay){shownDay=today();render()}},60000);

/* ---------- avisos dentro do app ---------- */
let nlog=ls.get('casa.nlog',[]);if(!Array.isArray(nlog))nlog=[];
const saveLog=()=>ls.set('casa.nlog',nlog.slice(0,40));
const HOUSE='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/></svg>';
const STAR='<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2c.4 4.6 2.4 7 7 7.5-4.6.5-6.6 2.9-7 7.5-.4-4.6-2.4-7-7-7.5 4.6-.5 6.6-2.9 7-7.5z"/></svg>';
const icon=n=>(n.who==='ia'||n.who==='claude')?`<span class="ic cl">${STAR}</span>`:(n.who==='ivan'||n.who==='joyce')?`<span class="ic av p-${n.who}">${esc(P[n.who][0])}</span>`:`<span class="ic">${HOUSE}</span>`;
function relTime(ts){const d=Date.now()-ts,t=new Date(ts),hm=pad(t.getHours())+':'+pad(t.getMinutes());if(d<60e3)return'agora';if(d<3600e3)return'há '+Math.floor(d/60e3)+' min';const dd=iso(t);return(dd===today()?'hoje':relDay(dd))+' '+hm}
let ac=null;
addEventListener('pointerdown',()=>{try{if(!ac)ac=new(window.AudioContext||window.webkitAudioContext)();if(ac.state==='suspended')ac.resume()}catch(e){}},{passive:true});
function ding(){if(!snd||!ac||ac.state!=='running')return;try{const t=ac.currentTime;[[987.8,0],[1318.5,.11]].forEach(([f,d])=>{const o=ac.createOscillator(),g=ac.createGain();o.type='sine';o.frequency.value=f;g.gain.setValueAtTime(0,t+d);g.gain.linearRampToValueAtTime(.16,t+d+.015);g.gain.exponentialRampToValueAtTime(.001,t+d+.6);o.connect(g).connect(ac.destination);o.start(t+d);o.stop(t+d+.65)})}catch(e){}}
function bellCount(){const n=nlog.filter(x=>!x.read).length;$('#ncount').hidden=!n;$('#ncount').textContent=n>9?'9+':n}
function dismiss(el){if(el.classList.contains('out'))return;el.classList.add('out');setTimeout(()=>el.remove(),260)}
function notify(n,silent){n.ts=Date.now();nlog.unshift({title:n.title,body:n.body||'',go:n.go||'',who:n.who||'',ts:n.ts,read:false});nlog=nlog.slice(0,40);saveLog();bellCount();
  if(silent||document.hidden)return;const box=$('#notifs'),el=document.createElement('button');el.type='button';el.className='nt';
  el.innerHTML=`${icon(n)}<span class="tx"><span class="nhd"><span>Casa Barros</span><span>agora</span></span><b></b><p></p></span>`;
  el.querySelector('b').textContent=n.title;el.querySelector('p').textContent=n.body||'';
  let y0=null;el.addEventListener('pointerdown',e=>{y0=e.clientY});
  el.addEventListener('pointermove',e=>{if(y0!==null)el.style.transform=`translateY(${Math.min(0,e.clientY-y0)}px)`});
  el.addEventListener('pointerup',e=>{const dy=y0===null?0:e.clientY-y0;y0=null;el.style.transform='';if(dy<-25){el.dataset.sw='1';dismiss(el)}});
  el.addEventListener('click',()=>{if(el.dataset.sw)return;dismiss(el);nlog=nlog.filter(x=>x.ts!==n.ts);saveLog();bellCount();if(n.go)go(n.go)});
  box.prepend(el);while(box.children.length>3)box.lastChild.remove();ding();setTimeout(()=>dismiss(el),6000)}
let vistos=[];
function openNC(){const l=$('#nlist');vistos=nlog.slice();
  l.innerHTML=vistos.length?vistos.map((n,i)=>`<button type="button" class="nitem ${n.read?'':'new'}" data-ni="${i}">${icon(n)}<span class="tx"><span class="nhd"><span>${esc(relTime(n.ts))}</span></span><b>${esc(n.title)}</b><p>${esc(n.body)}</p></span></button>`).join(''):'<p class="empty">Nenhuma notificação por enquanto.</p>';
  nlog=[];saveLog();bellCount();$('#nsnd').checked=snd;pushRender();$('#nc').hidden=false}
$('#bell').addEventListener('click',openNC);
$('#nlist').addEventListener('click',e=>{const b=e.target.closest('[data-ni]');if(!b)return;const n=vistos[+b.dataset.ni];$('#nc').hidden=true;if(n&&n.go)go(n.go)});
$('#nclear').addEventListener('click',()=>{nlog=[];saveLog();bellCount();openNC()});
$('#nsnd').addEventListener('change',e=>{snd=e.target.checked;savePrefs();if(snd)ding()});

const forMe=t=>!me||t.p===me||t.p==='ambos';
let shopQ=[],shopT;
function onAdded(col,id){const o=S[col].get(id);if(!o||localIds.has(id))return;const quiet=pushOn;
  if(col==='mensagens'){if(o.a===me||o.by===me)return;if(view==='chat'&&!document.hidden)return;notify({who:o.a,title:P[o.a]+(o.by?' para '+P[o.by]:''),body:o.t,go:'chat'},quiet)}
  else if(col==='tarefas'){if(o.done||o.by===me||!forMe(o)||String(id).startsWith('vg-'))return;
    notify({who:o.by,title:o.by?P[o.by]+(o.k==='e'?' marcou um compromisso':' criou uma tarefa'):'Nova tarefa',body:`${o.t} · ${when(o)}`+(o.p==='ambos'?' · para os dois':' · para você'),go:o.k==='e'?'agenda':o.d===today()?'hoje':'tarefas'},quiet)}
  else if(col==='viagens'){if(o.by===me||!o.by)return;notify({who:o.by,title:P[o.by]+' criou uma viagem',body:`${o.destino}${o.inicio?' · '+vPeriodo(o):''}`,go:'viagens'},quiet)}
  else if(col==='viagem_itens'){if(o.by===me||!o.by||o.tipo==='mala')return;const vv=S.viagens.get(o.v);notify({who:o.by,title:P[o.by]+' adicionou à viagem'+(vv?' '+vv.destino:''),body:`${VNOVO[o.tipo]}: ${o.t}`,go:'viagens'},quiet)}
  else if(col==='avisos'){if(o.by===me||!o.by)return;notify({who:o.by,title:P[o.by]+' deixou um aviso',body:o.t,go:'hoje'},quiet)}
  else if(col==='contas'){if(o.pago||o.by===me||!o.by)return;notify({who:o.by,title:P[o.by]+' adicionou uma conta',body:`${o.t} · ${money(o.valor)} · vence ${dm(o.venc)}`,go:'contas'},quiet)}
  else if(col==='compras'){if(o.done||o.by===me)return;shopQ.push(o);clearTimeout(shopT);
    shopT=setTimeout(()=>{const by=shopQ[0].by,nm=shopQ.map(x=>x.t);shopQ=[];notify({who:by,title:(by?P[by]+' adicionou':'Novo')+' na lista de compras',body:nm.slice(0,4).join(', ')+(nm.length>4?` e mais ${nm.length-4}`:''),go:'compras'},quiet)},2500)}}
const avTit=(off,t)=>off===0?'Agora: '+t.t:off===1440?'Amanhã às '+t.h+': '+t.t:off>=60?`Em ${off/60} ${off===60?'hora':'horas'}: ${t.t}`:`Em ${off} min: ${t.t}`;
function checkReminders(){if(mode==='loading'||!me)return;const td=today(),tm=addDays(td,1),now=new Date(),mins=now.getHours()*60+now.getMinutes();
  const sent=ls.get('casa.rem',{})||{};for(const k in sent)if(!k.includes(td)&&!k.includes(tm))delete sent[k];
  for(const t of S.tarefas.values()){if(t.done||!t.h||!forMe(t)||(t.d!==td&&t.d!==tm))continue;
    const[hh,mm]=t.h.split(':').map(Number),at=(t.d===tm?1440:0)+hh*60+mm,para=t.p==='ambos'?', para os dois.':', para '+P[t.p]+'.';
    for(const off of avList(t)){const k=t.id+'|'+t.d+'|'+t.h+'|'+off,quando=at-off;
      if(mins>=quando&&mins<quando+30&&!sent[k]){sent[k]=1;notify({title:avTit(off,t),body:(t.hf?`Das ${t.h} às ${t.hf}`:`Às ${t.h}`)+para,go:'hoje'},pushOn)}}}
  ls.set('casa.rem',sent)}
setInterval(checkReminders,20000);
let greeted=false;
function greet(){if(greeted)return;greeted=true;const td=today(),sm=ls.get('casa.sum',{})||{};
  const un=[...S.mensagens.values()].filter(m=>m.ts>seen&&m.a!==me).sort((a,b)=>a.ts-b.ts);
  if(un.length&&view!=='chat'){const w=un[un.length-1];notify({who:w.a,title:un.length>1?`${un.length} mensagens novas`:P[w.a],body:w.t,go:'chat'})}
  else if(sm.d!==td&&new Date().getHours()>=5){const l=[...S.tarefas.values()].filter(t=>!t.done&&t.d===td&&forMe(t)).sort(byTime);
    const ov=[...S.tarefas.values()].filter(t=>!t.done&&t.d&&t.d<td&&forMe(t)&&isTask(t)).length;
    if(l.length||ov){const h=new Date().getHours();notify({title:(h<12?'Bom dia':h<18?'Boa tarde':'Boa noite')+', '+P[me]+'!',body:(l.length?`Hoje: ${l.slice(0,3).map(t=>t.t+(t.h?' às '+t.h:'')).join(', ')}${l.length>3?` e mais ${l.length-3}`:''}.`:'Nada marcado para hoje.')+(ov?` ${ov} ${ov>1?'atrasadas':'atrasada'}.`:''),go:'hoje'})}}
  ls.set('casa.sum',{d:td});setTimeout(checkReminders,1500)}

/* ---------- notificações no celular (push) ---------- */
const isIOS=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const pushSupported=()=>'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
function b64u(s){const p='='.repeat((4-s.length%4)%4),b=atob((s+p).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(b,c=>c.charCodeAt(0))}
async function swReg(){if(!('serviceWorker' in navigator))return null;try{return await navigator.serviceWorker.ready}catch(e){return null}}
async function pushCheck(){pushOn=false;if(!pushSupported()||Notification.permission!=='granted')return pushRender();
  const reg=await swReg();const sub=reg&&await reg.pushManager.getSubscription();
  if(sub&&me){pushOn=true;sb.from('push_subs').upsert({endpoint:sub.endpoint,pessoa:me,sub:sub.toJSON()}).then(()=>{})}
  pushRender()}
async function pushEnable(){const st=$('#pst');
  try{st.textContent='Ligando…';const perm=await Notification.requestPermission();
    if(perm!=='granted'){pushRender();return}
    const reg=await swReg();if(!reg)throw new Error('sem service worker');
    let sub=await reg.pushManager.getSubscription();
    if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64u(VAPID)});
    const{error}=await sb.from('push_subs').upsert({endpoint:sub.endpoint,pessoa:me,sub:sub.toJSON()});if(error)throw error;
    pushOn=true;pushRender();toast('Notificações ligadas neste celular')}
  catch(e){console.error(e);pushOn=false;pushRender();st.textContent='Não foi possível ligar as notificações agora. Tente de novo.'}}
async function pushDisable(){try{const reg=await swReg();const sub=reg&&await reg.pushManager.getSubscription();
  if(sub){await sb.from('push_subs').delete().eq('endpoint',sub.endpoint);await sub.unsubscribe()}}catch(e){}pushOn=false;pushRender()}
function pushRender(){const st=$('#pst'),sw=$('#psw');sw.checked=pushOn;$('#ptest').hidden=!pushOn;sw.disabled=false;
  if(!pushSupported()){sw.disabled=true;st.textContent=isIOS&&!standalone?'Para receber notificações com o app fechado, adicione o Casa Barros à Tela de Início (botão Compartilhar do Safari, depois "Adicionar à Tela de Início") e abra por lá.':'Este navegador não recebe notificações.';return}
  if(Notification.permission==='denied'){sw.disabled=true;st.textContent='As notificações foram bloqueadas. Libere em Ajustes, Notificações, Casa Barros.';return}
  st.textContent=pushOn?'Ligadas. Chegam mensagens, tarefas e compras novas e os lembretes de horário, mesmo com o app fechado.':'Desligadas neste celular.'}
$('#psw').addEventListener('change',e=>{e.target.checked?pushEnable():pushDisable()});
$('#ptest').addEventListener('click',async()=>{$('#ptest').disabled=true;const{data,error}=await sb.functions.invoke('push',{body:{tipo:'teste'}});$('#ptest').disabled=false;
  toast(error?'Não foi possível enviar o teste.':(data&&data.ok)?'Teste enviado. Deve chegar em instantes.':'Nenhum celular inscrito ainda.')});

/* ---------- assistente (Claude) ---------- */
let IAMAP={};
function buildPrompt(q,hist){const now=new Date(),td=today(),wd=new Intl.DateTimeFormat('pt-BR',{weekday:'short'});IAMAP={};
  const days=[...Array(14)].map((_,i)=>{const d=addDays(td,i);return wd.format(parse(d)).replace('.','').slice(0,3)+' '+d}).join(', ');
  const recent=Date.now()-864e5;
  const tasks=[...S.tarefas.values()].filter(t=>!t.done||t.doneAt>recent).sort(byTime).slice(0,60).map((t,i)=>{const k='t'+(i+1);IAMAP[k]=t.id;
    return [k,t.t.slice(0,60),t.k,t.p,t.d||'',t.h||'',t.hf||'',t.c||'',t.r||'',t.done?'feita':'',t.n?t.n.slice(0,60):''].join('|').replace(/\|+$/,'')}).join('\n')||'(nenhuma)';
  const shop=[...S.compras.values()].sort((a,b)=>a.ct-b.ct).slice(0,60).map((x,i)=>{const k='c'+(i+1);IAMAP[k]=x.id;return k+'|'+x.t.slice(0,40)}).join('\n')||'(vazia)';
  const kont=[...S.contas.values()].filter(c=>!c.pago).sort(cntSort).slice(0,25).map((c,i)=>{const k='k'+(i+1);IAMAP[k]=c.id;return [k,c.t.slice(0,40),c.valor,c.venc,c.p,c.r].join('|').replace(/\|+$/,'')}).join('\n')||'(nenhuma)';
  return `Assistente do app de tarefas do casal ${P.ivan} (ivan) e ${P.joyce} (joyce). Pede: ${P[me]} (${me}); "eu/mim" = essa pessoa; sem ninguém citado = ambos.
Agora: ${td} ${pad(now.getHours())}:${pad(now.getMinutes())}. Dias: ${days}. Dia da semana sem detalhe = próxima ocorrência, hoje incluído.
Tarefas e compromissos (id|título|tipo t=tarefa e=agenda te=os dois|p|data|hora início|hora fim|categoria|repete d/s/m|feita|nota):
${tasks}
Compras (id|item):
${shop}
Contas a pagar (id|conta|valor R$|vencimento|quem paga|repete m=mensal a=anual):
${kont}
${hist?`Chat recente:\n${hist}\nVocê foi chamado no chat: responda curto e leve.\n`:''}Pedido: «${q}»
Responda apenas com o JSON, sem nenhum texto antes ou depois: {"resposta":"1 ou 2 frases em português, sem travessões","acoes":[...]}
Ações: {"tipo":"criar_tarefa","t","k","d","h","hf","p","c","r","n"} (k: "e" compromisso de agenda com dia e hora marcados, como consulta, aula, reunião, viagem; "t" afazer do dia a dia; "te" só se pedirem nos dois; d AAAA-MM-DD, h início HH:MM, hf fim HH:MM se disser até quando, p ivan|joyce|ambos, c ${CATS.join('|')}, r d|s|m; omita campos vazios) | {"tipo":"atualizar_tarefa","id",só campos que mudam} | {"tipo":"concluir_tarefa","id"} | {"tipo":"excluir_tarefa","id"} | {"tipo":"adicionar_compra","t"} | {"tipo":"marcar_compra","id"} | {"tipo":"remover_compra","id"} | {"tipo":"criar_conta","t","valor":número,"venc":"AAAA-MM-DD","p","r":"m|a"} | {"tipo":"pagar_conta","id"} | {"tipo":"criar_aviso","t","ate":"AAAA-MM-DD opcional"}
Regras: faça só o pedido. Boleto ou conta com valor = criar_conta. Recado para ficar visível aos dois ("avisa a Joyce que...", "deixa um aviso") = criar_aviso. Itens de mercado vão para compras, um por ação. Pergunta: acoes vazio e responda o essencial. Só exclua se pedido claramente. Faltou dado essencial: pergunte, acoes vazio.`}

function applyActions(acts){const undo=[],lines=[],novasT=[],novasC=[];
  for(const a of acts.slice(0,40)){if(!a||typeof a!=='object')continue;const id=IAMAP[a.id]||String(a.id||''),old=S.tarefas.get(id),it=S.compras.get(id);
    if(a.tipo==='criar_tarefa'){const o=clean('tarefas',uid(),{...a,k:['t','e','te'].includes(a.k)?a.k:'t',c:CATS.includes(a.c)?a.c:'',done:false,ct:Date.now(),by:me});if(!o.t.trim())continue;if(o.r&&!o.d)o.d=today();put('tarefas',o);novasT.push(o.id);undo.push(()=>del('tarefas',o.id));lines.push(`${o.k==='e'?'Na agenda':o.k==='te'?'Na agenda e nas tarefas':'Nova tarefa'}: ${o.t} (${when(o)}, ${P[o.p]})`)}
    else if(a.tipo==='atualizar_tarefa'&&old){const m={...old};for(const k of ['t','k','d','h','hf','p','c','r','n'])if(a[k]!==undefined)m[k]=a[k];if(m.c&&!CATS.includes(m.c))m.c=old.c;const o=clean('tarefas',old.id,m);if(!o.t.trim())continue;put('tarefas',o);undo.push(()=>put('tarefas',old));lines.push(`Alterada: ${o.t} (${when(o)}, ${P[o.p]})`)}
    else if(a.tipo==='concluir_tarefa'&&old&&!old.done){undo.push(complete(old).undo);lines.push('Concluída: '+old.t)}
    else if(a.tipo==='excluir_tarefa'&&old){del('tarefas',id);undo.push(()=>put('tarefas',old));lines.push('Excluída: '+old.t)}
    else if(a.tipo==='adicionar_compra'){const t=String(a.t||'').trim().slice(0,80);if(!t)continue;const x={id:uid(),t,done:false,ct:Date.now(),by:me};put('compras',x);novasC.push(x.id);undo.push(()=>del('compras',x.id));lines.push('Na lista de compras: '+t)}
    else if(a.tipo==='criar_aviso'){const t=String(a.t||'').trim().slice(0,140);if(!t)continue;const x={id:uid(),t,ate:/^\d{4}-\d\d-\d\d$/.test(a.ate)?a.ate:'',ct:Date.now(),by:me};put('avisos',x,{novo:true});undo.push(()=>del('avisos',x.id));lines.push('Aviso fixado: '+t)}
    else if(a.tipo==='marcar_compra'&&it){del('compras',id);undo.push(()=>put('compras',{...it,done:false}));lines.push('Comprado: '+it.t)}
    else if(a.tipo==='criar_conta'){const o=clean('contas',uid(),{t:a.t,valor:parseValor(a.valor),venc:a.venc,p:a.p,r:a.r,n:a.n,ct:Date.now(),by:me});if(!o.t.trim())continue;if(!o.venc)o.venc=today();put('contas',o,{novo:true});undo.push(()=>del('contas',o.id));lines.push(`Nova conta: ${o.t}, ${money(o.valor)}, vence ${dm(o.venc)}`)}
    else if(a.tipo==='pagar_conta'&&S.contas.get(id)&&!S.contas.get(id).pago){const c=S.contas.get(id);payConta(id);undo.push(()=>{for(const x of [...S.contas.values()])if(x.id!==c.id&&!x.pago&&x.t===c.t&&x.ct>c.ct&&Date.now()-x.ct<60000)del('contas',x.id);put('contas',c)});lines.push('Paga: '+c.t)}
    else if(a.tipo==='remover_compra'&&it){del('compras',id);undo.push(()=>put('compras',it));lines.push('Saiu da lista: '+it.t)}}
  if(novasT.length)setTimeout(()=>avisar('tarefa',novasT),1500);if(novasC.length)setTimeout(()=>avisar('compra',novasC),1500);
  return{undo,lines}}

async function chamarIA(prompt){const{data,error}=await sb.functions.invoke('ia',{body:{prompt}});
  if(error){let c='';try{const b=await error.context.json();c=b&&b.erro}catch(x){}throw new Error(c||'falhou')}
  if(!data||!data.ok)throw new Error((data&&data.erro)||'falhou');return data.data}
function iaErro(e){const c=e&&e.message;
  return c==='sem_chave'?'O Claude ainda não foi ligado: falta colocar a chave da API no Supabase.':
    c==='limite_diario'?'Vocês chegaram ao limite de pedidos de hoje. Amanhã volta a funcionar.':
    c==='ia_chave'?'A chave do Claude foi recusada. Confira a chave no Console da Anthropic e no Supabase.':
    c==='ia_sem_credito'?'Os créditos da API do Claude acabaram. É preciso colocar mais no Console da Anthropic.':
    c==='ia_ocupada'?'O Claude está ocupado agora. Tente de novo em um minuto.':
    c==='resposta_invalida'?'Não consegui entender a resposta. Tente de novo com outras palavras.':
    navigator.onLine?'Não foi possível falar com o Claude agora. Tente de novo.':'Sem internet agora.'}
/* ---------- falar com o Claude (ditado) ---------- */
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;let rec=null,recOn=false,recTxt='',recCancel=false;
function micUI(on,msg){recOn=on;$('#amic').classList.toggle('on',on);$('#amic span').textContent=on?'Ouvindo… toque para parar':'Falar';$('#amicst').textContent=msg||(on?'':'Toque e fale o pedido. Ele é enviado quando você parar.')}
function micStop(){if(rec)try{rec.stop()}catch(e){}}
function micStart(){if(abusy)return;
  if(!SR){micUI(false,'Este aparelho não aceita voz aqui. Use o microfone do teclado para ditar.');$('#aq').focus();return}
  try{rec=new SR();rec.lang='pt-BR';rec.interimResults=true;rec.continuous=false;rec.maxAlternatives=1}catch(e){micUI(false,'Não deu para usar o microfone. Use o do teclado.');return}
  recCancel=false;const base=$('#aq').value.trim();recTxt='';let enviou=false,erro='';
  rec.onresult=ev=>{let fin='',tmp='';for(const r of ev.results){(r.isFinal?(fin+=r[0].transcript):(tmp+=r[0].transcript))}recTxt=fin;$('#aq').value=(base?base+' ':'')+(fin+tmp).trim()};
  rec.onerror=ev=>{const m=ev.error==='not-allowed'||ev.error==='service-not-allowed'?'O microfone não foi liberado. Libere em Ajustes, ou use o microfone do teclado.':ev.error==='no-speech'?'Não ouvi nada. Tente de novo.':ev.error==='aborted'?'':'Não deu para ouvir agora. Tente de novo.';erro=m;enviou=true};
  rec.onend=()=>{const had=recOn;micUI(false,erro);rec=null;
    if(!enviou&&had&&!recCancel&&$('#aq').value.trim()&&recTxt.trim()){enviou=true;$('#af').requestSubmit()}};
  try{rec.start();micUI(true)}catch(e){micUI(false,'Não deu para usar o microfone. Use o do teclado.')}}
$('#amic').addEventListener('click',()=>recOn?micStop():micStart());
$('#askmic').addEventListener('click',e=>{e.stopPropagation();openAsk(true);$('#aq').value='';$('#aout').hidden=true;setTimeout(micStart,150)});
function aShow(t){$('#aout').hidden=false;$('#atext').textContent=t}
function openAsk(nf){if(!abusy){$('#aout').hidden=true;$('#aqd').hidden=true;$('#aq').placeholder='Ex.: levar o carro na oficina sábado às 9, e coloca ração e café na lista'}$('#ask').hidden=false;if(!nf)setTimeout(()=>$('#aq').focus(),60)}
$('#askbar').addEventListener('click',openAsk);
$('#aex').addEventListener('click',e=>{const b=e.target.closest('button');if(b){$('#aq').value=b.textContent;$('#aq').focus()}});
$('#aundo').addEventListener('click',()=>{if(aUndo)aUndo.slice().reverse().forEach(f=>f());aUndo=null;$('#aundo').hidden=true;$('#achg').innerHTML='<li>Alterações desfeitas.</li>'});
$('#af').addEventListener('submit',async e=>{e.preventDefault();const q=$('#aq').value.trim();if(abusy||!me)return;
  if(!q){$('#aq').classList.remove('shake');void $('#aq').offsetWidth;$('#aq').classList.add('shake');$('#aq').placeholder='Escreva ou toque em Falar para fazer um novo pedido';$('#aq').focus();return}
  if(mode==='loading')return aShow('Espere as tarefas carregarem e tente de novo.');
  abusy=true;const bt=$('#asend');bt.disabled=true;bt.classList.add('busy');bt.textContent='Enviando';$('#achg').innerHTML='';$('#aundo').hidden=true;
  $('#aq').value='';$('#aqd').hidden=false;$('#aqd').textContent='Você pediu: '+q;aShow('Pensando…');$('#aout').classList.add('wait');
  try{const r=await chamarIA(buildPrompt(q));const res=applyActions(Array.isArray(r&&r.acoes)?r.acoes:[]);
    const resp=String((r&&r.resposta)||(res.lines.length?'Pronto.':'Não encontrei nada para fazer.'));
    if(res.undo.length){const u=res.undo;micStop();$('#ask').hidden=true;$('#aout').hidden=true;$('#aqd').hidden=true;
      const curto=res.lines.length===1?res.lines[0]:`Pronto: ${res.lines.length} alterações feitas`;
      toast(curto,()=>{u.slice().reverse().forEach(f=>f());toast('Alterações desfeitas')});return}
    aShow(resp);$('#achg').innerHTML=res.lines.map(l=>`<li>${esc(l)}</li>`).join('');
    $('#aq').placeholder='Quer perguntar mais alguma coisa?'}
  catch(err){aShow(iaErro(err));if(!$('#aq').value)$('#aq').value=q}
  finally{abusy=false;bt.disabled=false;bt.classList.remove('busy');bt.textContent='Enviar';$('#aout').classList.remove('wait')}});
$('#aq').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!matchMedia('(pointer:coarse)').matches){e.preventDefault();$('#af').requestSubmit()}});
async function askChat(q){if(thinking)return;thinking=true;forceBottom=true;render();
  const hist=[...S.mensagens.values()].sort((a,b)=>a.ts-b.ts).slice(-8).map(m=>`${P[m.a]}: ${m.t.slice(0,200)}`).join('\n');
  try{const r=await chamarIA(buildPrompt(q,hist));const res=applyActions(Array.isArray(r&&r.acoes)?r.acoes:[]);
    const m={id:uid(),a:'ia',by:me,t:String((r&&r.resposta)||(res.lines.length?'Pronto.':'Não encontrei nada para fazer.')).slice(0,4000),ts:Date.now(),ch:res.lines};
    if(res.undo.length)undos[m.id]=res.undo;thinking=false;forceBottom=true;put('mensagens',m,{novo:true})}
  catch(err){thinking=false;render();toast(iaErro(err))}}

/* ---------- foto ---------- */
function showPhoto(src){const img=$('#foto');if(src){img.src=src;img.hidden=false;$('#nophoto').hidden=true}else{img.hidden=true;$('#nophoto').hidden=false}}
async function loadPhoto(){const c=ls.get('casa.foto',null);if(c)showPhoto(c);
  const{data}=await sb.from('fotos').select('data').eq('id','capa').maybeSingle();
  if(data&&data.data){if(data.data!==c){showPhoto(data.data);ls.set('casa.foto',data.data)}}else if(!c)showPhoto(null)}
function pickPhoto(){$('#fotoin').click()}
$('#trocafoto').addEventListener('click',()=>{$('#nc').hidden=true;pickPhoto()});
$('#fotoin').addEventListener('change',async e=>{const f=e.target.files&&e.target.files[0];e.target.value='';if(!f)return;
  try{const bmp=await createImageBitmap(f);const sq=Math.min(bmp.width,bmp.height),sx=(bmp.width-sq)/2,sy=Math.max(0,(bmp.height-sq)*.3);
    const cv=document.createElement('canvas');cv.width=cv.height=360;cv.getContext('2d').drawImage(bmp,sx,sy,sq,sq,0,0,360,360);const url=cv.toDataURL('image/jpeg',.82);showPhoto(url);ls.set('casa.foto',url);
    const{error}=await sb.from('fotos').upsert({id:'capa',data:url});toast(error?'Não foi possível salvar a foto.':'Foto atualizada')}
  catch(err){console.error(err);toast('Não foi possível abrir essa foto.')}});

/* ---------- dados e login ---------- */
let channel=null,loadingAll=false;
function iguais(a,b){if(a.size!==b.size)return false;for(const[id,o]of b){const v=a.get(id);if(!v||JSON.stringify(v)!==JSON.stringify(o))return false}return true}
async function loadAll(){if(!sb||loadingAll)return;loadingAll=true;
  try{const[t,c,m,k,se,av,vg,vi]=await Promise.all([sb.from('tarefas').select('*'),sb.from('compras').select('*'),sb.from('mensagens').select('*').order('ts',{ascending:false}).limit(300),sb.from('contas').select('*'),sb.from('sempre').select('*'),sb.from('avisos').select('*'),sb.from('viagens').select('*'),sb.from('viagem_itens').select('*')]);
    let mudou=mode!=='db';const er=[t,c,m,k,se,av,vg,vi].find(x=>x.error);if(er)throw er.error;loadDev();
    for(const[col,res]of[['tarefas',t],['compras',c],['mensagens',m],['contas',k],['sempre',se],['avisos',av],['viagens',vg],['viagem_itens',vi]]){const old=S[col];const nw=new Map();for(const r of res.data)nw.set(r.id,clean(col,r.id,r));for(const it of fila)if(it.col===col){if(it.op==='del')nw.delete(it.id);else if(it.op==='upd'){const b=nw.get(it.id);if(b)nw.set(it.id,clean(col,it.id,{...toRow(col,b),...it.row}))}else nw.set(it.id,clean(col,it.id,it.row))}
      if(mode!=='loading')for(const id of nw.keys())if(!old.has(id)&&greeted)setTimeout(()=>onAdded(col,id),0);if(!mudou&&!iguais(old,nw))mudou=true;S[col]=nw}
    mode='db';setStatus('ok');for(const x of [...S.compras.values()])if(x.done)del('compras',x.id);{const td=today();for(const x of [...S.avisos.values()])if(x.ate&&x.ate<td)del('avisos',x.id)}if(mudou){render();saveCache()}greet();flush();vgAgBackfill()}
  catch(e){console.error(e);setStatus('warn');if(mode==='loading'){mode='db';render()}}
  finally{loadingAll=false}}
function subscribe(){if(channel)sb.removeChannel(channel);
  const h=col=>p=>{const rid=(p.new&&p.new.id)||(p.old&&p.old.id);if(rid&&pendente(col,rid))return;if(p.eventType==='DELETE'){if(p.old&&p.old.id)S[col].delete(p.old.id)}else{const o=clean(col,p.new.id,p.new),ant=S[col].get(o.id),nw=!ant;if(ant&&JSON.stringify(ant)===JSON.stringify(o))return;S[col].set(o.id,o);if(p.eventType==='INSERT'&&nw)onAdded(col,o.id)}saveCache();render()};
  channel=sb.channel('casa');for(const col of ['tarefas','compras','mensagens','contas','sempre','avisos','viagens','viagem_itens'])channel.on('postgres_changes',{event:'*',schema:'public',table:col},h(col));
  for(const tb of ['dev_plano','dev_lido'])channel.on('postgres_changes',{event:'*',schema:'public',table:tb},()=>loadDev());
  channel.subscribe(st=>{if(st==='SUBSCRIBED')setStatus('ok');else if(st==='CHANNEL_ERROR'||st==='TIMED_OUT'||st==='CLOSED')setStatus('warn')})}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&me){flush();loadAll();if(!channel||channel.state!=='joined')subscribe()}});
addEventListener('online',()=>{if(me){flush();loadAll();subscribe()}});

function setNames(){document.querySelectorAll('[data-name]').forEach(el=>el.textContent=P[el.dataset.name])}
/* abre na hora com os dados guardados neste aparelho, enquanto o login é confirmado */
let rapido='';
function abreRapido(){try{if(!Object.keys(localStorage).some(k=>/^sb-.*-auth-token$/.test(k)))return}catch(e){return}
  const c=ls.get('casa.eu',null);if(!c||!c.email||!Array.isArray(c.membros))return;const eu=c.membros.find(r=>String(r.email).toLowerCase()===c.email);if(!eu)return;
  for(const r of c.membros)P[r.pessoa]=r.nome;me=eu.pessoa;if(!loadCache()){me='';return}
  rapido=c.email;setNames();$('#login').hidden=true;$('#meinfo').textContent=`Entrou como ${P[me]} (${c.email})`;mode='db';const f=ls.get('casa.foto',null);if(f)showPhoto(f);render()}
function fechaRapido(){if(!rapido)return;rapido='';me='';for(const c in S)S[c].clear()}
async function enter(session){const email=(session.user.email||'').toLowerCase();
  if(rapido&&rapido!==email)fechaRapido();const jaAberto=!!rapido;
  if(jaAberto){loadPhoto();subscribe();loadAll();pushCheck();flush()}
  let{data,error}=await sb.from('membros').select('pessoa,nome,email');
  if(error&&semRede(error)){const c=ls.get('casa.eu',null);if(c&&c.email===email&&Array.isArray(c.membros)){data=c.membros;error=null}}
  const eu=(data||[]).find(r=>r.email.toLowerCase()===email);
  if(error&&semRede(error)){setStatus('warn');return showLogin('Sem internet para entrar agora. Abra de novo quando tiver conexão.')}
  if(error||!eu){fechaRapido();await sb.auth.signOut();return showLogin('Este e-mail não tem acesso ao Casa Barros.')}
  ls.set('casa.eu',{email,membros:data});
  for(const r of data)P[r.pessoa]=r.nome;me=eu.pessoa;setNames();
  $('#login').hidden=true;$('#meinfo').textContent=`Entrou como ${P[me]} (${email})`;
  if(jaAberto){rapido='';return}
  if(loadCache()){mode='db';render()}
  loadPhoto();subscribe();loadAll();pushCheck();flush()}
function showLogin(msg){$('#login').hidden=false;$('#lerr').textContent=msg||'';mode='loading';render()}
let lmode='entrar';
function lset(m){lmode=m;$('#lpass2w').hidden=m!=='criar';$('#lgo').textContent=m==='criar'?'Criar senha e entrar':'Entrar';
  $('#lswap').textContent=m==='criar'?'Já tenho senha':'Primeiro acesso? Criar senha';$('#lpass').autocomplete=m==='criar'?'new-password':'current-password';$('#lerr').textContent=''}
$('#lswap').addEventListener('click',()=>lset(lmode==='criar'?'entrar':'criar'));
$('#lform').addEventListener('submit',async e=>{e.preventDefault();const email=$('#lemail').value.trim().toLowerCase(),pass=$('#lpass').value;const err=$('#lerr');err.textContent='';
  if(lmode==='criar'){if(pass.length<6)return err.textContent='A senha precisa ter pelo menos 6 caracteres.';if(pass!==$('#lpass2').value)return err.textContent='As duas senhas não são iguais.'}
  $('#lgo').disabled=true;
  try{const r=lmode==='criar'?await sb.auth.signUp({email,password:pass,options:{emailRedirectTo:location.origin+location.pathname}}):await sb.auth.signInWithPassword({email,password:pass});
    if(r.error){const m=r.error.message||'';err.textContent=/Invalid login/i.test(m)?'E-mail ou senha incorretos.':/already registered|already been registered/i.test(m)?'Esse e-mail já tem senha. Use "Já tenho senha".':/Database error|acesso/i.test(m)?'Este e-mail não tem acesso ao Casa Barros.':/confirm/i.test(m)?'Confirme seu e-mail pelo link que enviamos e depois entre aqui.':'Não foi possível entrar: '+m;return}
    if(!r.data.session){err.textContent='Enviamos um e-mail de confirmação. Abra o link e depois entre aqui com sua senha.';lset('entrar');return}
    await enter(r.data.session)}
  catch(x){err.textContent='Sem conexão. Tente de novo.'}
  finally{$('#lgo').disabled=false}});
$('#sair').addEventListener('click',async()=>{$('#nc').hidden=true;await pushDisable();if(channel)sb.removeChannel(channel);channel=null;await sb.auth.signOut();
  fila=[];for(const k of ['casa.cache','casa.foto','casa.nlog','casa.dev','casa.fila','casa.eu'])try{localStorage.removeItem(k)}catch(e){}for(const c in S)S[c].clear();me='';nlog=[];bellCount();showPhoto(null);lset('entrar');showLogin()});

/* ---------- seletores de data e hora no computador (no iPhone fica o nativo do iOS) ---------- */
const touchIOS=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const deskPick=!touchIOS&&matchMedia('(pointer:fine)').matches;
const vDesc=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value');
const fDay=new Intl.DateTimeFormat('pt-BR',{weekday:'short',day:'numeric',month:'short',year:'numeric'});
let pk=null;
function pkLabel(inp){const b=inp._pkb;if(!b)return;const v=inp.value;
  if(inp.type==='time')b.innerHTML=v?`<b>${v}</b>`:'<em>Sem horário</em>';
  else{const td=today();b.innerHTML=v?`<b>${v===td?'Hoje':v===addDays(td,1)?'Amanhã':cap(fDay.format(parse(v)).replace(/\./g,'').replace(/ de (\d{4})$/,new Date().getFullYear()==v.slice(0,4)?'':' de $1'))}</b>`:'<em>Sem data</em>'}}
function enhancePickers(root){if(!deskPick)return;
  (root||document).querySelectorAll('.panel input[type=time],.panel input[type=date]').forEach(inp=>{if(inp._pkb)return;
    const b=document.createElement('button');b.type='button';b.className='pkbtn';inp._pkb=b;inp.classList.add('pkhid');inp.tabIndex=-1;inp.after(b);
    Object.defineProperty(inp,'value',{configurable:true,get(){return vDesc.get.call(this)},set(v){vDesc.set.call(this,v);pkLabel(this)}});
    b.setAttribute('aria-label',(inp.closest('label')?.firstChild?.textContent||'Escolher').trim());
    b.addEventListener('click',e=>{e.stopPropagation();pk&&pk.inp===inp?pkClose():pkOpen(inp)});pkLabel(inp)})}
function pkSet(inp,v){inp.value=v;inp.dispatchEvent(new Event('input',{bubbles:true}));inp.dispatchEvent(new Event('change',{bubbles:true}))}
function pkClose(){if(!pk)return;pk.el.remove();pk.inp._pkb.classList.remove('on');pk=null}
function pkPlace(el,b){const r=b.getBoundingClientRect(),w=el.offsetWidth,h=el.offsetHeight;
  let x=Math.min(Math.max(8,r.left),innerWidth-w-8),y=r.bottom+6;if(y+h>innerHeight-8)y=Math.max(8,r.top-h-6);el.style.left=x+'px';el.style.top=y+'px'}
function pkOpen(inp){pkClose();const el=document.createElement('div');el.className='pkpop';el.addEventListener('click',e=>e.stopPropagation());el.addEventListener('mousedown',e=>e.stopPropagation());
  document.body.append(el);pk={el,inp};inp._pkb.classList.add('on');inp.type==='time'?pkTime(el,inp):pkDate(el,inp,(inp.value||today()).slice(0,7));pkPlace(el,inp._pkb)}
function pkTime(el,inp){const cur=inp.value||'',[ch,cm]=(cur||'--:--').split(':');
  const mins=[...Array(12)].map((_,i)=>pad(i*5));if(cm&&cm!=='--'&&!mins.includes(cm))mins.push(cm),mins.sort();
  el.innerHTML=`<div class="pkhead"><input class="pktxt" value="${cur}" placeholder="ex.: 8:30 ou 1430" aria-label="Digite o horário" inputmode="numeric" maxlength="6"></div>
   <div class="pkchips">${['08:00','09:00','12:00','14:00','18:00','20:00'].map(t=>`<button type="button" data-t="${t}" class="${t===cur?'on':''}">${t}</button>`).join('')}</div>
   <div class="pkcols"><div class="pkcol" data-c="h">${[...Array(24)].map((_,i)=>`<button type="button" data-h="${pad(i)}" class="${pad(i)===ch?'on':''}">${pad(i)}</button>`).join('')}</div><span class="pksep">:</span><div class="pkcol" data-c="m">${mins.map(m=>`<button type="button" data-m="${m}" class="${m===cm?'on':''}">${m}</button>`).join('')}</div></div>
   <div class="pkfoot"><button type="button" class="link sm" data-clear>Sem horário</button><button type="button" class="pri pkok">OK</button></div>`;
  let h=ch&&ch!=='--'?ch:'',m=cm&&cm!=='--'?cm:'';const txt=el.querySelector('.pktxt');
  const mark=()=>{el.querySelectorAll('[data-h]').forEach(b=>b.classList.toggle('on',b.dataset.h===h));el.querySelectorAll('[data-m]').forEach(b=>b.classList.toggle('on',b.dataset.m===m));el.querySelectorAll('[data-t]').forEach(b=>b.classList.toggle('on',b.dataset.t===h+':'+m))};
  const scrollOn=(smooth)=>el.querySelectorAll('.pkcol').forEach(c=>{const o=c.querySelector('.on')||c.querySelector(c.dataset.c==='h'?'[data-h="08"]':'[data-m="00"]');if(o)c.scrollTo({top:o.offsetTop-c.clientHeight/2+o.offsetHeight/2,behavior:smooth?'smooth':'auto'})});
  const done=v=>{pkSet(inp,v);pkClose()};
  const parseT=s=>{s=s.trim().toLowerCase().replace(/h$/,'').replace(/[h.]/,':');let a,b;if(s.includes(':'))[a,b]=s.split(':');else if(s.length<=2)[a,b]=[s,'0'];else[a,b]=[s.slice(0,-2),s.slice(-2)];a=+a;b=+(b||0);return isFinite(a)&&isFinite(b)&&a>=0&&a<24&&b>=0&&b<60&&s!==''?pad(a)+':'+pad(b):null};
  txt.addEventListener('input',()=>{const t=parseT(txt.value);txt.classList.toggle('bad',!!txt.value.trim()&&!t);if(t){[h,m]=t.split(':');mark();scrollOn(true)}});
  txt.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();const t=parseT(txt.value);if(t)done(t);else if(!txt.value.trim()&&h)done(h+':'+(m||'00'))}else if(e.key==='Escape'){e.stopPropagation();pkClose()}});
  el.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
    if(b.dataset.t)return done(b.dataset.t);if(b.dataset.clear!==undefined)return done('');
    if(b.classList.contains('pkok'))return h?done(h+':'+(m||'00')):pkClose();
    if(b.dataset.h){h=b.dataset.h;if(!m)m='00'}if(b.dataset.m){m=b.dataset.m;if(!h)h='08'}
    txt.value=h+':'+m;txt.classList.remove('bad');mark();if(b.dataset.m)done(h+':'+m)});
  requestAnimationFrame(()=>{scrollOn(false);txt.focus();txt.select()})}
function pkDate(el,inp,ym){const cur=inp.value,td=today(),[y,mo]=ym.split('-').map(Number),first=new Date(y,mo-1,1),start=(first.getDay()+6)%7,dim=new Date(y,mo,0).getDate();
  const req=inp.required||inp.dataset.req!==undefined;let c='';for(let i=0;i<start;i++)c+='<span></span>';
  for(let d=1;d<=dim;d++){const s=`${y}-${pad(mo)}-${pad(d)}`;c+=`<button type="button" data-d="${s}" class="${s===cur?'on':''} ${s===td?'td':''}">${d}</button>`}
  el.innerHTML=`<div class="pkmh"><button type="button" class="pknav" data-nav="-1" aria-label="Mês anterior">‹</button><b>${cap(fMonth.format(first))}</b><button type="button" class="pknav" data-nav="1" aria-label="Próximo mês">›</button></div>
   <div class="pkwk"><span>S</span><span>T</span><span>Q</span><span>Q</span><span>S</span><span>S</span><span>D</span></div><div class="pkgrid">${c}</div>
   <div class="pkchips"><button type="button" data-d="${td}">Hoje</button><button type="button" data-d="${addDays(td,1)}">Amanhã</button><button type="button" data-d="${addDays(td,7)}">Daqui a 1 semana</button>${req?'':'<button type="button" data-d="">Sem data</button>'}</div>`;
  el.onclick=e=>{const b=e.target.closest('button');if(!b)return;
    if(b.dataset.nav){const n=new Date(y,mo-1+(+b.dataset.nav),1);pkDate(el,inp,iso(n).slice(0,7));return}
    if(b.dataset.d!==undefined){pkSet(inp,b.dataset.d);pkClose()}}}
document.addEventListener('click',e=>{if(pk&&!e.target.closest('.pkpop')&&e.target!==pk.inp._pkb)pkClose()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&pk){e.stopImmediatePropagation();pkClose()}},true);
addEventListener('resize',()=>{if(pk)pkPlace(pk.el,pk.inp._pkb)});
document.addEventListener('scroll',()=>{if(pk)pkPlace(pk.el,pk.inp._pkb)},true);
enhancePickers();

$('#refresh').addEventListener('click',async()=>{const b=$('#refresh');if(b.classList.contains('spin'))return;b.classList.add('spin');
  try{const reg=navigator.serviceWorker&&await navigator.serviceWorker.getRegistration();if(reg){await Promise.race([reg.update(),new Promise(r=>setTimeout(r,4000))]).catch(()=>{});if(reg.waiting||reg.installing){setTimeout(()=>location.reload(),5000);return}}}catch(e){}
  location.reload()});
if('serviceWorker' in navigator){const hadSW=!!navigator.serviceWorker.controller;let reloading=false;
  navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(reg=>{const up=()=>reg.update().catch(()=>{});document.addEventListener('visibilitychange',()=>{if(!document.hidden)up()});setInterval(up,30*60e3)}).catch(()=>{});
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!hadSW||reloading)return;reloading=true;const vai=()=>{if(!document.querySelector('.sheet:not([hidden])'))location.reload();else setTimeout(vai,1500)};vai()})}
navigator.serviceWorker&&navigator.serviceWorker.addEventListener('message',e=>{if(e.data&&e.data.go)go(e.data.go)});
bellCount();go(location.hash.slice(1)||'hoje');
async function start(){
  if(!window.supabase){setStatus('warn');return showLogin('Não foi possível carregar o app. Verifique a internet e abra de novo.')}
  sb=supabase.createClient(SB_URL,SB_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
  abreRapido();
  const{data:{session},error:es}=await sb.auth.getSession();
  if(session)enter(session);else if(rapido&&es&&(semRede(es)||/Retryable/i.test(es.name||''))){rapido='';setStatus('warn')}else{fechaRapido();showLogin()}
  sb.auth.onAuthStateChange((ev,s)=>{if(ev==='SIGNED_OUT'&&me){me='';showLogin()}});
}
start();
}
