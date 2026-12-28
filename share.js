/* Vigia · botão "Compartilhar" (1.7.43).
   Coloca um botãozinho "Compartilhar" no topo de cada aba/página e no topo de cada
   cartão/novidade publicado (ADPF 1362, Douglas Ruas/MP, Prefeitura do Rio, Governo do
   Estado, Eduardo Paes, Fabio x Leve Saúde, Aprovação do governo Lula), inclusive na
   notícia aberta e no resultado do leitor de QR/código de barras.
   Os cartões são observados (MutationObserver), então tudo o que as rotinas publicarem
   daqui pra frente já aparece com o botão, sem mexer nos renderizadores.
   Celular: menu nativo (navigator.share). Computador: copia texto + link ("Copiado!").
   Privacidade (Fabio x Leve Saúde): compartilha só o que o cartão mostra (data, título e
   resumo curto); nunca CID, diagnóstico ou laudo. */
(function(){
'use strict';
if (window.__vgShare) return; window.__vgShare = true;
var APP = 'https://chefaofabio-hub.github.io/';

var CSS = ''
 + '.vg-share{display:inline-flex;align-items:center;gap:5px;flex:none;margin:0;padding:5px 11px;min-height:30px;border-radius:999px;'
 + 'border:1.5px solid #1f4fa8;background:#fff;color:#1f4fa8;font:800 12.5px/1 Inter,system-ui,-apple-system,sans-serif;cursor:pointer;'
 + 'box-shadow:0 2px 0 #c9d6ee;white-space:nowrap;-webkit-tap-highlight-color:transparent;touch-action:manipulation;vertical-align:middle}'
 + '.vg-share svg{width:14px;height:14px;flex:none;pointer-events:none}'
 + '.vg-share span{pointer-events:none}'
 + '.vg-share:active{transform:translateY(1px);box-shadow:0 1px 0 #c9d6ee}'
 + '.vg-share.vg-ok{background:#1e9e5a;border-color:#1e9e5a;color:#fff;box-shadow:0 2px 0 #146c3d}'
 + '.vg-share-topo{display:flex;justify-content:flex-end;align-items:center;margin:0 0 6px;clear:both}'
 + '.vg-share-card{display:flex;justify-content:flex-end;align-items:center;margin:0 0 6px;clear:both;position:relative;z-index:2}'
 + '.vg-share-card .vg-share{padding:4px 10px;min-height:28px;font-size:12px}'
 + '.nt-caixa .vg-share-card{justify-content:flex-start;margin:0 0 8px}'
 + '.la-pq > summary > .vg-share-card{margin:0 0 6px}'
 + 'main.aba .st > div:has(> .vg-share-card){flex-wrap:wrap!important}'
 + 'main.aba .st > div > .vg-share-card{flex:0 0 100%;width:100%;height:auto;margin:0 0 4px}'
 + '.la-pq > .vg-share-card{margin:8px 10px 0}'
 + '.la-resumo > .vg-share-card{margin:0 0 4px}'
 + '.adfx-txt > .vg-share-card{margin:0 0 6px}'
 + '#qrResultado .vg-share{background:#1f4fa8;color:#fff;border-color:#5b8def;box-shadow:none}'
 + '#qrResultado .vg-share.vg-ok{background:#1e9e5a;border-color:#1e9e5a}'
 + 'body.inv .vg-share{background:#0d1322;color:#8fb4ff;border-color:#5b8def;box-shadow:0 2px 0 #1b2a4a}'
 + 'body.inv .vg-share.vg-ok{background:#1e9e5a;color:#fff;border-color:#1e9e5a}';

function estilo(){ if (document.getElementById('vgShareCss')) return; var s = document.createElement('style'); s.id = 'vgShareCss'; s.textContent = CSS; (document.head || document.documentElement).appendChild(s); }

var ICO = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg>';

function botao(tipo, rotulo){
  var b = document.createElement('button');
  b.type = 'button'; b.className = 'vg-share'; b.dataset.vgTipo = tipo;
  b.setAttribute('aria-label', rotulo || 'Compartilhar');
  b.innerHTML = ICO + '<span>Compartilhar</span>';
  return b;
}
function linha(tipo, cls, rotulo){
  var d = document.createElement('div'); d.className = 'vg-share-topo ' + (cls || '');
  d.appendChild(botao(tipo, rotulo)); return d;
}

var limpa = function(s){ return String(s || '').replace(/\s+/g, ' ').trim(); };
function txt(el){
  if (!el) return '';
  var c = el.cloneNode(true);
  c.querySelectorAll('.vg-share-topo,.vg-share,.adexc,.nt-x,.nt-exc').forEach(function(x){ x.remove(); });
  return limpa(c.textContent);
}
function corta(s, n){ s = limpa(s); if (s.length <= n) return s; var t = s.slice(0, n); var i = t.lastIndexOf(' '); return (i > n * 0.6 ? t.slice(0, i) : t).replace(/[\s,;:.]+$/, '') + '…'; }
function semSaude(s){ return limpa(String(s || '').split(/(?<=[.!?])\s+/).filter(function(f){ return !/\bCID\b|diagn[oó]stic|laudo/i.test(f); }).join(' ')); }
function linkDe(el){
  if (!el) return '';
  var as = el.querySelectorAll('a[href]');
  for (var i = 0; i < as.length; i++) { var h = as[i].href || ''; if (/^https?:/i.test(h) && h.indexOf(location.origin) !== 0 && !/comunicaapi\.pje\.jus\.br/i.test(h)) return h; }
  return '';
}
function pagina(hash){ return APP + (hash || ''); }
function junta(partes){ return partes.map(limpa).filter(Boolean); }

var ABAS = {
  adpf:       { nome: 'ADPF 1362 · PSD Ação 2º turno', hash: '#adpf' },
  ruas:       { nome: 'Douglas Ruas × Ministério Público', hash: '#ruas' },
  prefeitura: { nome: 'Prefeitura do Rio · quem entrou e quem saiu', hash: '#prefeitura' },
  governo:    { nome: 'Governo do Estado do Rio · quem entrou e quem saiu', hash: '#governo' },
  paes:       { nome: 'Eduardo Paes', hash: '#paes' },
  leve:       { nome: 'Fabio x Leve Saúde', hash: '#leve' },
  aprovacao:  { nome: 'Aprovação do governo Lula', hash: 'lula_aprovacao.html' }
};
var PREFIXO = { adpf: 'ADPF 1362', ruas: 'Douglas Ruas × MP', prefeitura: 'Prefeitura do Rio', governo: 'Governo do Estado do Rio', paes: 'Eduardo Paes', leve: 'Fabio x Leve Saúde', aprovacao: 'Aprovação do governo Lula' };

function abaDe(el){ var m = el && el.closest && el.closest('main'); return m ? m.id.replace(/^aba-/, '') : ''; }

function dadosSecao(main){
  var aba = main.id.replace(/^aba-/, ''), info = ABAS[aba] || { nome: txt(main.querySelector('h1')) || 'Vigia', hash: '' };
  var url = pagina(info.hash), linhas = ['Vigia · ' + info.nome];
  if (aba === 'aprovacao') {
    var r = main.querySelector('.la-resumo');
    if (r) {
      linhas.push(txt(r.querySelector('.la-rt')));
      var rs = r.querySelectorAll('.la-rs'); if (rs[0]) linhas.push(txt(rs[0]));
      var duo = [].map.call(r.querySelectorAll('.la-duo .la-box'), function(b){ var n = b.cloneNode(true), v = n.querySelector('b'); var val = v ? v.textContent : ''; if (v) v.remove(); return limpa(n.textContent) + ' ' + limpa(val); });
      if (duo.length) linhas.push(duo.join(' · '));
      var tri = [].map.call(r.querySelectorAll('.la-tri .la-box'), function(b){ var n = b.cloneNode(true), v = n.querySelector('b'); var val = v ? v.textContent : ''; if (v) v.remove(); return limpa(n.textContent) + ' ' + limpa(val); });
      if (tri.length) linhas.push(tri.join(' · '));
    }
  } else {
    var ass = main.querySelector('[id$="Ass"]'), res = main.querySelector('.subt[id$="Res"]');
    var a = txt(ass).replace(/^Assunto:\s*/i, ''); if (a) linhas.push('Assunto: ' + corta(a, 160));
    var s = txt(res); if (s && aba !== 'leve') linhas.push(corta(s, 200));
    if (aba === 'leve') { var st = main.querySelector('#lvSt'); var fase = ''; if (st) [].forEach.call(st.children, function(d){ var k = txt(d.firstElementChild && d.firstElementChild.classList.contains('vg-share-topo') ? d.children[1] : d.firstElementChild) || txt(d); if (/^Fase/i.test(k)) fase = 'Fase: ' + [].map.call(d.querySelectorAll('b'), txt).join(' '); }); if (fase) linhas.push(corta(semSaude(fase), 160)); }
  }
  linhas.push(url);
  return { title: 'Vigia · ' + info.nome, text: junta(linhas).join('\n'), url: url };
}

function dadosInicio(){
  var url = APP;
  return { title: 'Vigia', text: 'Vigia · novidades: ADPF 1362, Douglas Ruas × MP, Prefeitura e Governo do Rio, Eduardo Paes, Fabio x Leve Saúde e Aprovação do governo Lula.\n' + url, url: url };
}

var JSONS = { adpf: 'adpf.json', ruas: 'ruas.json', prefeitura: 'prefeitura.json', governo: 'governo.json', paes: 'paes.json', leve: 'leve.json' };
var cacheJ = {};
function norm(s){ return limpa(s).replace(/^CAPTADO\s*/i, '').toLowerCase(); }
function prefetch(aba){
  var f = JSONS[aba]; if (!f || cacheJ[f] !== undefined) return;
  cacheJ[f] = null;
  fetch(f + '?t=' + Date.now(), { cache: 'no-store' }).then(function(r){ return r.json(); }).then(function(D){ cacheJ[f] = D; }, function(){ cacheJ[f] = undefined; });
}
function acharUrl(aba, titulo, data){
  var D = cacheJ[JSONS[aba]]; if (!D || !titulo) return '';
  var listas = []; Object.keys(D).forEach(function(k){ if (Array.isArray(D[k])) listas = listas.concat(D[k]); });
  var t = norm(titulo), dd = norm(data);
  var cand = listas.filter(function(a){ return a && a.url && a.titulo && norm(a.titulo) === t; });
  var m = cand.filter(function(a){ return !dd || norm(a.data) === dd; })[0] || cand[0];
  var u = m ? String(m.url) : '';
  if (/comunicaapi\.pje\.jus\.br/i.test(u)) u = '';
  return /^https?:/i.test(u) ? u : '';
}
function dadosCartao(card){
  var aba = abaDe(card), pref = PREFIXO[aba] || 'Vigia';
  var data = txt(card.querySelector('.dt')).replace(/^CAPTADO\s*/i, '').trim();
  var titulo = txt(card.querySelector('h3')) || txt(card.querySelector('.k'));
  var resumo = txt(card.querySelector('.v'));
  var fonte = linkDe(card);
  if (aba === 'leve') { resumo = semSaude(resumo); titulo = semSaude(titulo); }
  var f = txt(card.querySelector('.nota')).replace(/\s*·?\s*Toque para ler.*$/i, '');
  var monta = function(url, temFonte){
    var linhas = [pref + (data ? ' · ' + data : ''), titulo, corta(resumo, 220)];
    if (f && !temFonte) linhas.push(f);
    linhas.push(url);
    return { title: titulo || pref, text: junta(linhas).join('\n'), url: url };
  };
  var base = pagina((ABAS[aba] || {}).hash);
  if (fonte) return monta(fonte, true);
  var u = acharUrl(aba, titulo, data);
  return u ? monta(u, true) : monta(base, false);
}

function dadosStatus(el){
  var aba = abaDe(el), pref = PREFIXO[aba] || 'Vigia';
  var url = pagina((ABAS[aba] || {}).hash);
  var t = [].map.call(el.childNodes, function(n){ if (n.nodeType===1 && n.classList.contains('vg-share-topo')) return ''; return n.nodeType===1 ? txt(n) : limpa(n.textContent); }).filter(Boolean).join(': '); if (aba === 'leve') t = semSaude(t);
  return { title: pref, text: junta([pref, corta(t, 300), url]).join('\n'), url: url };
}

function dadosLulaCard(card){
  var inst = txt(card.querySelector('.pq-inst')), data = txt(card.querySelector('.pq-data'));
  var barras = [].map.call(card.querySelectorAll('.la-bar'), function(b){ return txt(b.querySelector('.nm')) + ' ' + txt(b.querySelector('.vl')); });
  var fonte = linkDe(card);
  var url = fonte || pagina('lula_aprovacao.html');
  return { title: 'Aprovação do governo Lula · ' + inst, text: junta(['Aprovação do governo Lula · ' + inst + (data ? ' · ' + data : ''), barras.join(' · '), url]).join('\n'), url: url };
}
function dadosLulaResumo(card){
  var d = dadosSecao(document.getElementById('aba-aprovacao'));
  var fonte = linkDe(card); if (fonte) { d.url = fonte; d.text = d.text.replace(/\n[^\n]*$/, '\n' + fonte); }
  return d;
}

function dadosModal(corpo){
  var modal = corpo.closest('.nt-caixa') || corpo;
  var data = txt(corpo.querySelector('.dt')).replace(/^CAPTADO\s*/i, '').trim(), titulo = txt(corpo.querySelector('h3'));
  var resumo = txt(corpo.querySelector('.nt-txt'));
  var aba = location.hash.slice(1); if (/lula_aprovacao/.test(location.pathname)) aba = 'aprovacao';
  var pref = PREFIXO[aba] || 'Vigia';
  if (aba === 'leve') { resumo = semSaude(resumo); titulo = semSaude(titulo); }
  var fonte = linkDe(corpo);
  var url = fonte || pagina((ABAS[aba] || {}).hash);
  var f = txt(corpo.querySelector('.nota'));
  var linhas = [pref + (data ? ' · ' + data : ''), titulo, corta(resumo, 260)];
  if (f && !fonte) linhas.push(f);
  linhas.push(url);
  return { title: titulo || pref, text: junta(linhas).join('\n'), url: url };
}

function dadosQr(){
  var t = txt(document.getElementById('qrTexto')), fmt = txt(document.getElementById('qrFormato'));
  var m = t.match(/https?:\/\/\S+/i);
  var url = m ? m[0] : '';
  var linhas = ['Lido no Vigia' + (fmt ? ' · ' + fmt : ''), corta(t, 500)];
  if (!url || t !== url) linhas.push(url);
  if (!url) linhas.push(pagina(''));
  return { title: 'Vigia · leitura', text: junta(linhas).join('\n'), url: url || APP };
}

function dados(b){
  var tipo = b.dataset.vgTipo;
  try {
    if (tipo === 'inicio') return dadosInicio();
    if (tipo === 'secao') { var m = b.closest('main'); return m ? dadosSecao(m) : dadosInicio(); }
    if (tipo === 'cartao') return dadosCartao(b.closest('.cd'));
    if (tipo === 'status') return dadosStatus(b.closest('.st > div, .cd'));
    if (tipo === 'lula') return dadosLulaCard(b.closest('.la-pq'));
    if (tipo === 'lula-resumo') return dadosLulaResumo(b.closest('.la-resumo'));
    if (tipo === 'faixa') { var fx = b.closest('.adfx-txt') || b.parentNode.parentNode; var u = linkDe(fx) || pagina('#adpf'); return { title: 'ADPF 1362', text: junta(['ADPF 1362 · ' + txt(fx.querySelector('.adfx-h')), corta(txt(fx), 260), u]).join('\n'), url: u }; }
    if (tipo === 'modal') return dadosModal(document.getElementById('ntCorpo'));
    if (tipo === 'qr') return dadosQr();
  } catch (e) {}
  return dadosInicio();
}

function copiar(texto){
  if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext !== false) {
    return navigator.clipboard.writeText(texto).catch(function(){ return copiarAntigo(texto); });
  }
  return copiarAntigo(texto);
}
function copiarAntigo(texto){
  return new Promise(function(ok, falha){
    var ta = document.createElement('textarea'); ta.value = texto; ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0';
    document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, texto.length);
    var feito = false; try { feito = document.execCommand('copy'); } catch (e) {}
    ta.remove(); feito ? ok() : falha(new Error('copy'));
  });
}
function aviso(b, msg){
  var s = b.querySelector('span'); if (!s) return;
  if (!b.dataset.vgRot) b.dataset.vgRot = s.textContent;
  s.textContent = msg; b.classList.toggle('vg-ok', msg === 'Copiado!');
  clearTimeout(b.__vgT); b.__vgT = setTimeout(function(){ s.textContent = b.dataset.vgRot; b.classList.remove('vg-ok'); }, 2000);
}
function compartilhar(b){
  var d = dados(b);
  enviar(b, d);
}
function enviar(b, d){
  var tudo = d.text.indexOf(d.url) >= 0 ? d.text : d.text + '\n' + d.url;
  if (typeof navigator.share === 'function') {
    var p;
    try { p = navigator.share({ title: d.title, text: d.text, url: d.url }); } catch (e) { p = Promise.reject(e); }
    Promise.resolve(p).catch(function(err){
      if (err && (err.name === 'AbortError')) return;
      copiar(tudo).then(function(){ aviso(b, 'Copiado!'); }, function(){});
    });
    return;
  }
  copiar(tudo).then(function(){ aviso(b, 'Copiado!'); }, function(){ aviso(b, 'Não copiou'); });
}

// Captura antes dos cliques dos cartões (abrir notícia, marcar novidade lida, abrir detalhes).
['pointerdown', 'mousedown', 'touchstart', 'mouseup', 'touchend'].forEach(function(ev){
  document.addEventListener(ev, function(e){ if (e.target && e.target.closest && e.target.closest('.vg-share')) e.stopPropagation(); }, true);
});
document.addEventListener('click', function(e){
  var b = e.target && e.target.closest && e.target.closest('.vg-share');
  if (!b) return;
  e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
  compartilhar(b);
}, true);
document.addEventListener('keydown', function(e){
  if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.closest && e.target.closest('.vg-share')) e.stopPropagation();
}, true);

function porTopo(el, tipo, rotulo){
  if (!el || el.querySelector(':scope > .vg-share-topo')) return;
  el.insertBefore(linha(tipo, 'vg-share-card', rotulo), el.firstChild);
}

function decorar(){
  estilo();
  // Tela inicial
  var nav = document.getElementById('nav');
  if (nav && !document.querySelector('.vg-share-inicio')) {
    var l = linha('inicio', 'vg-share-inicio', 'Compartilhar o Vigia');
    l.style.margin = '2px 6px 6px';
    nav.parentNode.insertBefore(l, nav);
  }
  // Topo de cada aba/página de conteúdo
  Object.keys(ABAS).forEach(function(aba){
    var m = document.getElementById('aba-' + aba); if (!m) return;
    if (m.querySelector(':scope > .vg-share-secao')) return;
    var l = linha('secao', 'vg-share-secao', 'Compartilhar ' + ABAS[aba].nome);
    if (aba === 'aprovacao') {
      var antes = m.querySelector('h1'); m.insertBefore(l, antes || m.firstChild);
    } else m.insertBefore(l, m.firstChild);
  });
  // Cartões de novidades/notícias
  Object.keys(JSONS).forEach(function(aba){ var m = document.getElementById('aba-' + aba); if (m && !m.hidden) prefetch(aba); });
  document.querySelectorAll('.cd.pacd, .cd.pfcd, .cd.rscd, .cd.lvcd, .cd.gecd, .cd.adcd, .cd.fbcd').forEach(function(c){ porTopo(c, 'cartao'); });
  // Demais cartões de conteúdo (situação do processo, ministros, fontes, contexto)
  document.querySelectorAll('main.aba .cd:not(.pacd):not(.pfcd):not(.rscd):not(.lvcd):not(.gecd):not(.adcd):not(.fbcd)').forEach(function(c){ porTopo(c, 'status'); });
  document.querySelectorAll('main.aba .st > div').forEach(function(c){ porTopo(c, 'status'); });
  // Faixa de decisão da ADPF
  document.querySelectorAll('#adFaixa .adfx-txt').forEach(function(c){ porTopo(c, 'faixa'); });
  // Aprovação do governo Lula: resumo e cada pesquisa
  document.querySelectorAll('#laResumo .la-resumo').forEach(function(c){ porTopo(c, 'lula-resumo', 'Compartilhar resumo'); });
  document.querySelectorAll('#laCartoes .la-pq').forEach(function(c){
    if (c.querySelector('.vg-share-topo')) return;
    var sm = c.querySelector(':scope > summary') || c;
    sm.insertBefore(linha('lula', 'vg-share-card', 'Compartilhar pesquisa'), sm.firstChild);
  });
  // Notícia aberta (janela de leitura)
  var nc = document.getElementById('ntCorpo');
  if (nc && nc.children.length && !nc.querySelector(':scope > .vg-share-topo')) nc.insertBefore(linha('modal', 'vg-share-card', 'Compartilhar notícia'), nc.firstChild);
  // Resultado do leitor de QR / código de barras
  var qr = document.getElementById('qrResultado');
  if (qr && !qr.querySelector(':scope > .vg-share-topo')) qr.insertBefore(linha('qr', 'vg-share-card', 'Compartilhar leitura'), qr.firstChild);
}

var pend = false;
function agendar(){ if (pend) return; pend = true; setTimeout(function(){ pend = false; try { decorar(); } catch (e) {} }, 30); }
function iniciar(){
  try { decorar(); } catch (e) {}
  new MutationObserver(agendar).observe(document.body, { childList: true, subtree: true });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
