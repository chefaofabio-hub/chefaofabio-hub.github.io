// Aba "Aprovação do governo Lula" — pesquisas nacionais de aprovação/avaliação do governo (dados: lula_aprovacao.json).
// Visual no padrão da aba Pesquisas da eleição (cartões .pq, gráfico .pq-svg).
(function(){
const A='aprovacao', $=i=>document.getElementById(i);
const e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dBR=iso=>{const [y,m,d]=String(iso).split('-');return d+'/'+m+'/'+y};
const pc=x=>x==null?'—':(Number.isInteger(x)?String(x):String(x).replace('.',','))+'%';
const fint=x=>x==null?'':Number(x).toLocaleString('pt-BR');
const chave=n=>String(n).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim().toLowerCase();
const COR={a:'#1e9e5a',d:'#c8102e',ob:'#1e9e5a',rg:'#d99a0b',rp:'#c8102e'};
const CORES_INST=['#1f4fa8','#d97706','#7c3aed','#0891b2','#be185d','#4d7c0f','#475569','#b45309'];
const MESES=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
let legTodos=[], D=null, filtro='todos', carregando=false, ult=0;
const dia=iso=>Date.UTC(...String(iso).split('-').map((v,i)=>i===1?+v-1:+v))/864e5;

// Gráfico de evolução com eixo do tempo real (datas de divulgação).
// series: [{nome, cor, tracejado, pts:[{d:'YYYY-MM-DD', v:num, rotulo:bool}]}]
function graficoTempo(series, titulo, nota, opts){
  opts=opts||{};
  series=series.map(s=>({...s,pts:s.pts.filter(p=>p.v!=null).sort((a,b)=>a.d.localeCompare(b.d))})).filter(s=>s.pts.length);
  if(!series.length) return '';
  const W=330,H=200,L=32,R=14,T=20,B=34;
  const todos=series.flatMap(s=>s.pts);
  const ds=todos.map(p=>dia(p.d)); let d0=Math.min(...ds), d1=Math.max(...ds);
  if(d1-d0<10){d0-=5;d1+=5}
  const vs=todos.map(p=>p.v);
  let y0=Math.floor((Math.min(...vs)-3)/5)*5, y1=Math.ceil((Math.max(...vs)+3)/5)*5;
  y0=Math.max(0,y0); y1=Math.min(100,y1);
  const datas=[...new Set(todos.map(p=>p.d))].sort();
  const X=opts.cat?(d=>datas.length===1?(L+W-R)/2:L+16+(W-L-R-32)*datas.indexOf(d)/(datas.length-1)):(d=>L+(W-L-R)*(dia(d)-d0)/(d1-d0));
  const Y=v=>T+(H-T-B)*(1-(v-y0)/(y1-y0));
  let s='<svg viewBox="0 0 '+W+' '+H+'" class="pq-svg" role="img" aria-label="'+e(titulo)+'" font-family="Inter,system-ui,sans-serif">';
  for(let y=y0;y<=y1;y+=5)
    s+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+Y(y)+'" y2="'+Y(y)+'" stroke="'+(y===50?'#9aa3b5':'#e6eaf2')+'"'+(y===50?' stroke-dasharray="4 3"':'')+'/><text x="'+(L-5)+'" y="'+(Y(y)+3.5)+'" font-size="10" text-anchor="end" fill="#5f697d" font-weight="600">'+y+'%</text>';
  const iniY=new Date(d0*864e5).getUTCFullYear(), iniM=new Date(d0*864e5).getUTCMonth();
  if(opts.cat){
    datas.forEach(d=>{const x=X(d);s+='<line x1="'+x+'" x2="'+x+'" y1="'+T+'" y2="'+(H-B)+'" stroke="#eef1f6"/><text x="'+x+'" y="'+(H-B+15)+'" font-size="'+(datas.length>6?9:10.5)+'" text-anchor="middle" fill="#141c2d" font-weight="700">'+dBR(d).slice(0,5)+'</text>'});
  } else {
  const marcas=[];
  let yy=iniY, mm=iniM;
  marcas.push({t:d0,lab:MESES[new Date(d0*864e5).getUTCMonth()]});
  mm++; if(mm>11){mm=0;yy++}
  while(Date.UTC(yy,mm,1)/864e5<=d1){if(Date.UTC(yy,mm,1)/864e5-d0>12)marcas.push({t:Date.UTC(yy,mm,1)/864e5,lab:MESES[mm]});mm++; if(mm>11){mm=0;yy++}}
  marcas.forEach(m=>{const x=L+(W-L-R)*(m.t-d0)/(d1-d0);const anc=m.t===d0?'start':'middle';
    s+='<line x1="'+x+'" x2="'+x+'" y1="'+T+'" y2="'+(H-B)+'" stroke="#eef1f6"/><text x="'+(m.t===d0?x-2:x)+'" y="'+(H-B+15)+'" font-size="10.5" text-anchor="'+anc+'" fill="#141c2d" font-weight="700">'+m.lab+'</text>'});
  }
  s+='<text x="'+(W-R)+'" y="'+(H-4)+'" font-size="9.5" text-anchor="end" fill="#5f697d" font-weight="600">2026 · data de divulgação</text>';
  series.forEach(se=>{
    if(se.pts.length>1)s+='<polyline points="'+se.pts.map(p=>X(p.d)+','+Y(p.v)).join(' ')+'" fill="none" stroke="'+se.cor+'" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"'+(se.tracejado?' stroke-dasharray="6 4"':'')+'/>';
  });
  series.forEach(se=>se.pts.forEach(p=>{s+='<circle cx="'+X(p.d)+'" cy="'+Y(p.v)+'" r="3.8" fill="#fff" stroke="'+se.cor+'" stroke-width="2.6"><title>'+e(dBR(p.d)+' · '+se.nome+' '+pc(p.v))+'</title></circle>'}));
  const ocup=[];
  const cruza=(b,o)=>!(b[2]<o[0]||b[0]>o[2]||b[3]<o[1]||b[1]>o[3]);
  series.forEach(se=>se.pts.forEach(p=>{
    if(!p.rotulo)return;
    const x=X(p.d),y=Y(p.v),w=pc(p.v).length*6.2;
    const xc=Math.max(L+w/2-4,Math.min(W-R-w/2+4,x));
    const cands=se.rotuloAcima!==false?[y-8,y+16,y-19,y+27,y-30]:[y+16,y-8,y+27,y-19,y+38];
    let best=null,bn=1e9;
    for(const ly of cands){ if(ly<12||ly>H-B-2)continue; const b=[xc-w/2,ly-10,xc+w/2,ly+3]; const n=ocup.filter(o=>cruza(b,o)).length; if(n<bn){bn=n;best=[ly,b]} if(n===0)break }
    if(!best)return; ocup.push(best[1]);
    s+='<text x="'+xc+'" y="'+best[0]+'" font-size="10.5" font-weight="900" text-anchor="middle" fill="'+se.cor+'" stroke="#fff" stroke-width="3" paint-order="stroke" stroke-linejoin="round">'+pc(p.v)+'</text>';
  }));
  s+='</svg>';
  const leg=(!opts.cat&&legTodos.length)?legTodos.map(x=>'<span class="la-leg"><i style="border-color:'+x.cor+'"></i>'+e(x.nome)+'</span>').join(''):series.map(se=>'<span class="la-leg"><i style="border-color:'+se.cor+(se.tracejado?';border-top-style:dashed':'')+'"></i>'+e(se.nome)+'</span>').join('');
  return '<div class="pq-graf la-bloco"><div class="pq-gcab"><span>'+e(titulo)+'</span></div><div class="la-legs">'+leg+'</div>'+s+(nota?'<div class="pq-gnota">'+nota+'</div>':'')+'</div>';
}
const temAv=p=>p.otimo_bom!=null&&p.ruim_pessimo!=null;

function barras(p){
  const b=(nm,v,c,cls)=>v==null?'':'<div class="la-bar"><span class="nm '+cls+'">'+nm+'</span><div class="tr"><i style="width:'+Math.min(100,v)+'%;background:'+c+'"></i></div><span class="vl '+cls+'">'+pc(v)+'</span></div>';
  let h='<div class="la-barras">';
  if(p.aprova!=null) h+=b('Aprova',p.aprova,COR.a,'vd')+b('Desaprova',p.desaprova,COR.d,'vm');
  if(temAv(p)) h+='<div style="height:3px"></div>'+b('Ótimo/Bom',p.otimo_bom,COR.ob,'vd')+b('Regular',p.regular,COR.rg,'am')+b('Ruim/Péss.',p.ruim_pessimo,COR.rp,'vm');
  return h+'</div>';
}
function tag(p){
  if(p.aprova==null||p.desaprova==null)return '';
  const d=Math.round((p.aprova-p.desaprova)*10)/10;
  if(d>0)return '<span class="la-tag pos">Aprovação maior (+'+pc(d).replace('%','')+' p.p.)</span>';
  if(d<0)return '<span class="la-tag neg">Desaprovação maior (+'+pc(-d).replace('%','')+' p.p.)</span>';
  return '<span class="la-tag emp">Empate</span>';
}
function detalhes(p){
  return [
    p.campo?'<span>Campo: <b>'+e(p.campo)+'</b></span>':'',
    p.entrevistas?'<span>Entrevistas: <b>'+fint(p.entrevistas)+'</b></span>':'',
    p.margem?'<span>Margem de erro: <b>±'+e(p.margem)+' p.p.</b></span>':'',
    p.ns!=null?'<span>Não sabe/não respondeu (aprovação): <b>'+pc(p.ns)+'</b></span>':'',
    p.obs?'<span>'+e(p.obs)+'</span>':'',
    p.fonte?'<span>Fonte: <a href="'+e(p.fonte)+'" target="_blank" rel="noopener">'+e(p.fonte_nome||'ver fonte')+' ↗</a>'+(p.fonte2?' · <a href="'+e(p.fonte2)+'" target="_blank" rel="noopener">'+e(p.fonte2_nome||'fonte')+' ↗</a>':'')+'</span>':''
  ].filter(Boolean).join('');
}
function cartao(p){
  return '<details class="pq la-pq"><summary><div class="pq-esq"><div class="pq-inst">'+e(p.instituto)+'</div><div class="pq-data">'+dBR(p.divulgacao)+'</div>'+tag(p)
    +'<div class="pq-base">'+(p.entrevistas?fint(p.entrevistas)+' entrevistas':'')+(p.entrevistas&&p.margem?' · ':'')+(p.margem?'margem ±'+e(p.margem)+' p.p.':'')+'</div>'
    +(p.fonte?'<div class="pq-base">Fonte: <a href="'+e(p.fonte)+'" target="_blank" rel="noopener" onclick="event.stopPropagation()">'+e(p.fonte_nome||'ver fonte')+' ↗</a></div>':'')
    +'</div><div class="pq-mini">'+barras(p)+'</div></summary>'
    +'<div class="pq-det">'+detalhes(p)+'</div></details>';
}
function resumo(ps){
  // pesquisa nacional mais recente (em caso de empate na data, todas as divulgadas nesse dia)
  const ultimas=ps.filter(p=>p.divulgacao===ps[0].divulgacao);
  return ultimas.map(p=>'<div class="la-resumo"><div class="la-rt">Pesquisa mais recente · '+e(p.instituto)+'</div><div class="la-rs">Divulgada em '+dBR(p.divulgacao)+(p.campo?' · campo: '+e(p.campo):'')+'</div>'
    +'<div class="la-rs">'+(p.entrevistas?fint(p.entrevistas)+' entrevistados':'')+(p.margem?' · margem ±'+e(p.margem)+' p.p.':'')+'</div>'
    +(p.aprova!=null?'<div class="la-tipo">Aprova ou desaprova o trabalho de Lula</div><div class="la-duo"><div class="la-box vd-bg">Aprovam<b>'+pc(p.aprova)+'</b></div><div class="la-box vm-bg">Desaprovam<b>'+pc(p.desaprova)+'</b></div></div>':'')
    +(temAv(p)?'<div class="la-tipo">Avaliação do governo</div><div class="la-tri"><div class="la-box vd-bg">Ótimo/Bom<b>'+pc(p.otimo_bom)+'</b></div><div class="la-box am-bg">Regular<b>'+pc(p.regular)+'</b></div><div class="la-box vm-bg">Ruim/Péssimo<b>'+pc(p.ruim_pessimo)+'</b></div></div>':'')
    +(p.fonte?'<span class="la-fonte">Fonte: <a href="'+e(p.fonte)+'" target="_blank" rel="noopener">'+e(p.fonte_nome||'ver fonte')+' ↗</a></span>':'')+'</div>').join('');
}
function render(){
  if(!D)return;
  const todas=(D.pesquisas||[]).filter(p=>p&&p.instituto&&p.divulgacao).slice()
    .sort((a,b)=>b.divulgacao.localeCompare(a.divulgacao));
  const insts=[]; todas.forEach(p=>{if(!insts.some(i=>chave(i)===chave(p.instituto)))insts.push(p.instituto)});
  if(filtro!=='todos'&&!insts.some(i=>chave(i)===filtro))filtro='todos';
  const ps=filtro==='todos'?todas:todas.filter(p=>chave(p.instituto)===filtro);
  $('laFiltro').innerHTML=['todos',...insts.map(chave)].map((k,i)=>'<button type="button" class="la-chip'+(filtro===k?' on':'')+'" data-f="'+e(k)+'">'+(k==='todos'?'Todos':e(insts[i-1]))+'</button>').join('');
  $('laFiltro').querySelectorAll('.la-chip').forEach(b=>b.onclick=()=>{filtro=b.dataset.f;render()});
  $('laResumo').innerHTML=ps.length?resumo(ps):'<div class="vazio">Nenhuma pesquisa.</div>';
  let g='';
  if(filtro==='todos'){
    const series=[], legInst=[];
    insts.forEach((inst,i)=>{
      const l=todas.filter(p=>chave(p.instituto)===chave(inst)&&p.aprova!=null);
      if(l.length<2)return;
      const cor=CORES_INST[i%CORES_INST.length]; legInst.push({nome:inst,cor});
      series.push({nome:inst+' aprova',cor,pts:l.map(p=>({d:p.divulgacao,v:p.aprova,inst}))});
      series.push({nome:inst+' desaprova',cor,tracejado:true,pts:l.map(p=>({d:p.divulgacao,v:p.desaprova,inst}))});
    });
    legTodos=legInst;
    g=graficoTempo(series,'Evolução 2026 · todos os institutos','Linha cheia = aprovam · linha tracejada = desaprovam. Cada cor é um instituto (só institutos com 2 ou mais pesquisas). Toque num instituto acima para ver só ele.');
    const solos=insts.filter(inst=>todas.filter(p=>chave(p.instituto)===chave(inst)).length<2);
    if(solos.length)g=g.replace('</div></div>','</div><div class="pq-gnota">Com apenas 1 pesquisa em 2026 (aparece nos cartões abaixo): '+e(solos.join(', '))+'.</div></div>');
  } else {
    const nome=ps[0].instituto;
    g=graficoTempo([
      {nome:'Aprovam',cor:COR.a,rotuloAcima:true,pts:ps.map(p=>({d:p.divulgacao,v:p.aprova,rotulo:true}))},
      {nome:'Desaprovam',cor:COR.d,rotuloAcima:false,pts:ps.map(p=>({d:p.divulgacao,v:p.desaprova,rotulo:true}))}
    ],'Evolução '+nome+' · aprovam x desaprovam','"Aprova ou desaprova o governo/trabalho do presidente Lula?" (% sobre o total).',{cat:true});
    const av=ps.filter(temAv);
    if(av.length)g+=graficoTempo([
      {nome:'Ótimo/Bom',cor:COR.ob,pts:av.map(p=>({d:p.divulgacao,v:p.otimo_bom,rotulo:av.length<=6}))},
      {nome:'Regular',cor:COR.rg,pts:av.map(p=>({d:p.divulgacao,v:p.regular,rotulo:av.length<=6}))},
      {nome:'Ruim/Péssimo',cor:COR.rp,pts:av.map(p=>({d:p.divulgacao,v:p.ruim_pessimo,rotulo:av.length<=6}))}
    ],'Evolução '+nome+' · avaliação do governo','Ótimo/bom, regular, ruim/péssimo (pergunta diferente da aprovação).',{cat:true});
  }
  $('laGraf').innerHTML=g;
  $('laCartoes').innerHTML=ps.map(cartao).join('');
  const nInst=new Set(ps.map(p=>chave(p.instituto))).size;
  $('laRod').innerHTML='<b>'+nInst+' instituto'+(nInst===1?'':'s')+' · '+ps.length+' pesquisa'+(ps.length===1?'':'s')+'</b> · '+e(D.nota||'')+' Atualizado em '+e(D.atualizado_em||'')+' (horário de Brasília).';
}
async function carregar(forcar){
  if(carregando||(!forcar&&D&&Date.now()-ult<60000))return; carregando=true;
  try{const r=await fetch('lula_aprovacao.json?t='+Date.now(),{cache:'no-store'});D=await r.json();ult=Date.now();render();}
  catch(x){if(!$('laResumo').innerHTML)$('laResumo').innerHTML='<div class="vazio">Não consegui carregar as pesquisas agora. Tente de novo em instantes.</div>'}
  finally{carregando=false}
}
function abrir(){
  const on=location.hash==='#'+A, m=$('aba-'+A); if(!m)return;
  if(on){for(const x of document.querySelectorAll('main.aba'))x.hidden=x!==m;for(const a of document.querySelectorAll('#nav a'))a.classList.toggle('atual',a.dataset.aba===A);carregar(true);window.scrollTo(0,0)}
  else m.hidden=true;
}
window.addEventListener('hashchange',abrir);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',abrir);else abrir();
window.addEventListener('load',abrir);
})();
