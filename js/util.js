'use strict';
// ===== utilidades gerais, dados guardados no navegador e taxonomia =====
const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
const VERSAO = 'web-1.1';
// contato para os usuários mandarem problemas e sugestões
const CONTATO = 'rangelcorreiaconcursos@gmail.com';

// ---- espelho e armazenamento em IndexedDB (evita limite de 5 MB do localStorage para erros e protege as chaves) ----
const Espelho = {
  _abrir() {
    return new Promise((res, rej) => {
      if (typeof indexedDB === 'undefined') return res(null);
      const req = indexedDB.open('viracard-db', 1);
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('kv')) req.result.createObjectStore('kv'); };
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
  },
  async ler(chave) {
    try {
      const db = await this._abrir(); if (!db) return null;
      return await new Promise((res) => {
        const tx = db.transaction('kv', 'readonly');
        const r = tx.objectStore('kv').get(chave);
        r.onsuccess = () => res(r.result !== undefined ? r.result : null);
        r.onerror = () => res(null);
        tx.oncomplete = () => db.close();
      });
    } catch { return null; }
  },
  async gravar(chave, valor) {
    try {
      const db = await this._abrir(); if (!db) return false;
      return await new Promise((res) => {
        const tx = db.transaction('kv', 'readwrite');
        tx.objectStore('kv').put(valor, chave);
        tx.oncomplete = () => { db.close(); res(true); };
        tx.onerror = () => { db.close(); res(false); };
      });
    } catch { return false; }
  },
  lerConfig() { return this.ler('config'); },
  gravarConfig(c) { return this.gravar('config', c); },
  async apagar() {
    try {
      const db = await this._abrir(); if (!db) return;
      await new Promise((res) => {
        const tx = db.transaction('kv', 'readwrite');
        tx.objectStore('kv').clear();
        tx.oncomplete = () => { db.close(); res(); };
        tx.onerror = () => { db.close(); res(); };
      });
    } catch {}
  },
};
function garantirPersistencia() { try { navigator.storage?.persist?.().catch(() => {}); } catch {} }

// ---- armazenamento (localStorage com prefixo ee. + erros em IndexedDB) ----
const Dados = {
  ler(k, padrao) { try { const v = localStorage.getItem('ee.' + k); return v ? JSON.parse(v) : padrao; } catch { return padrao; } },
  gravar(k, v) {
    try { localStorage.setItem('ee.' + k, JSON.stringify(v)); }
    catch (e) { throw new Error('O navegador não deixou guardar (memória cheia?). Baixe a cópia de segurança na Configuração. ' + e.message); }
  },
  apagarTudo() {
    _errosCache = [];
    Object.keys(localStorage).filter((k) => k.startsWith('ee.')).forEach((k) => localStorage.removeItem(k));
    return Espelho.apagar();
  },
};
function config() {
  const lido = Dados.ler('config', {});
  const c = Object.assign({ motor: '', chaves: {}, modelos: {}, pesquisa: true, site: 'https://gemini.google.com/app', area: '', anki: '', deck: 'Concursos', idiomaAnki: '' }, lido && typeof lido === 'object' ? lido : {});
  c.chaves = Object.assign({}, c.chaves && typeof c.chaves === 'object' ? c.chaves : {});
  c.modelos = Object.assign({}, c.modelos && typeof c.modelos === 'object' ? c.modelos : {});
  if (c.planilha && typeof c.planilha === 'object') c.planilha = Object.assign({}, c.planilha);
  if (!c.anki) c.anki = ehCelular() ? 'arquivo' : 'connect';
  return c;
}
function salvarConfig(c) {
  let err = null;
  try { Dados.gravar('config', c); } catch (e) { err = e; }
  Espelho.gravarConfig(c);
  if (err) throw err;
}
let _errosCache = null;
function erros() {
  if (_errosCache !== null) return _errosCache;
  const leg = Dados.ler('erros', null);
  _errosCache = Array.isArray(leg) ? leg : [];
  return _errosCache;
}
function salvarErros(l) {
  _errosCache = Array.isArray(l) ? l : [];
  if (typeof indexedDB !== 'undefined') {
    Espelho.gravar('erros', _errosCache).then((ok) => {
      if (ok) { try { localStorage.removeItem('ee.erros'); } catch {} }
      else { try { Dados.gravar('erros', _errosCache); } catch {} }
    });
    garantirPersistencia();
    return;
  }
  Dados.gravar('erros', _errosCache);
}
async function restaurarConfigEspelho() {
  try { localStorage.removeItem('ee.ultimoApkg'); } catch {}
  const esp = await Espelho.lerConfig();
  let configMudou = false;
  if (esp && typeof esp === 'object') {
    const atual = Dados.ler('config', null);
    const c = config();
    if (!atual) {
      Object.assign(c, esp);
      c.chaves = Object.assign({}, esp.chaves || {});
      c.modelos = Object.assign({}, esp.modelos || {});
      if (esp.planilha) c.planilha = Object.assign({}, esp.planilha);
      configMudou = true;
    } else {
      if (!c.motor && esp.motor) { c.motor = esp.motor; configMudou = true; }
      if (!c.area && esp.area) { c.area = esp.area; configMudou = true; }
      for (const [k, v] of Object.entries(esp.chaves || {})) if (v && !c.chaves[k]) { c.chaves[k] = v; configMudou = true; }
      for (const [k, v] of Object.entries(esp.modelos || {})) if (v && !c.modelos[k]) { c.modelos[k] = v; configMudou = true; }
      if (esp.planilha) {
        c.planilha = Object.assign({}, c.planilha || {});
        for (const k of ['url', 'token']) if (esp.planilha[k] && !c.planilha[k]) { c.planilha[k] = esp.planilha[k]; configMudou = true; }
        if (esp.planilha.usar && !c.planilha.usar && c.planilha.url && c.planilha.token) { c.planilha.usar = true; configMudou = true; }
      }
    }
    if (configMudou) { try { Dados.gravar('config', c); } catch {} }
  }
  let errosMudou = false;
  const espErros = await Espelho.ler('erros');
  const legErros = Dados.ler('erros', null);
  if (Array.isArray(espErros) && espErros.length) {
    if (Array.isArray(legErros) && legErros.length) {
      const ids = new Set(espErros.map((x) => x.id));
      const extras = legErros.filter((x) => x && !ids.has(x.id));
      _errosCache = extras.length ? espErros.concat(extras) : espErros;
      if (extras.length) await Espelho.gravar('erros', _errosCache);
    } else {
      _errosCache = espErros;
    }
    errosMudou = true;
    try { localStorage.removeItem('ee.erros'); } catch {}
  } else if (Array.isArray(legErros) && legErros.length) {
    _errosCache = legErros;
    if (await Espelho.gravar('erros', _errosCache)) {
      try { localStorage.removeItem('ee.erros'); } catch {}
    }
  }
  return { config: configMudou, erros: errosMudou };
}
const fila = () => Dados.ler('fila', []);            // cards ainda não entregues ao Anki
const salvarFila = (l) => Dados.gravar('fila', l);
function ehCelular() { return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent); }

// ---- texto ----
function semAcento(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, ''); }
function normalizarTag(t) {
  return semAcento(t).toLowerCase().trim().replace(/\s*::\s*/g, '::').replace(/[\s-]+/g, '_').replace(/[^a-z0-9_:]/g, '').replace(/^_+|_+$/g, '');
}
function chaveTexto(s) { return semAcento(s).toLowerCase().replace(/[^a-z0-9]/g, ''); }
function raiz(s) { return chaveTexto(s).replace(/(oes|aes|es|s)$/, ''); }
function chaveAssunto(s) { return raiz(String(s || '').replace(/\(.*?\)/g, '')); }
function separarAssunto(a) {
  const p = String(a || '').split(/\s+-\s+/); const principal = (p.shift() || '').trim();
  return { principal, sub: p.join(' - ').trim() };
}
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function plural(n, um, varios) { return `${n} ${n === 1 ? um : varios}`; }

// ---- datas (guardadas como aaaa-mm-dd) ----
function hojeISO(d = new Date()) { const z = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; }
function lerISO(s) { if (!s) return null; const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
function somarDias(iso, n) { const d = lerISO(iso) || new Date(); d.setDate(d.getDate() + n); return hojeISO(d); }
function diasEntre(a, b) { return Math.round((lerISO(b) - lerISO(a)) / 86400000); }
function br(iso) { const d = lerISO(iso); return d ? d.toLocaleDateString('pt-BR') : ''; }
function brCurto(iso) { const d = lerISO(iso); return d ? d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '--/--'; }
function lerDataBR(s) { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(String(s || '').trim()); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : (lerISO(s) ? String(s).slice(0, 10) : ''); }

// ---- interface ----
let toastTimer;
function toast(msg, ms = 3500) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), ms); }
function mostrarStatus(msg, tipo = 'info') { const s = $('#status'); s.className = 'status ' + (msg ? tipo : ''); s.textContent = msg || ''; }
function baixar(nome, conteudo, tipo) {
  const blob = conteudo instanceof Blob ? conteudo : new Blob([conteudo], { type: tipo || 'application/octet-stream' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}
async function copiar(t) {
  try { await navigator.clipboard.writeText(t); return true; }
  catch { const x = document.createElement('textarea'); x.value = t; document.body.appendChild(x); x.select(); const ok = document.execCommand('copy'); x.remove(); return ok; }
}
function idNovo() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

// ---- taxonomia: reaproveita disciplina / assunto / tag já usados ----
function taxonomia() {
  const m = new Map();
  for (const t of Dados.ler('tax', [])) if (t.tag) m.set(t.tag, t);
  for (const e of erros()) if (e.tag && !m.has(e.tag)) m.set(e.tag, { disciplina: e.disciplina, assunto: separarAssunto(e.assunto).principal, tag: e.tag });
  return [...m.values()];
}
function registrarTaxonomia(l) {
  const tax = Dados.ler('tax', []);
  if (!l.tag || tax.some((t) => t.tag === l.tag)) return;
  tax.push({ disciplina: l.disciplina, assunto: separarAssunto(l.assunto).principal, tag: l.tag }); Dados.gravar('tax', tax);
}
function textoTaxonomia() {
  const t = taxonomia().sort((a, b) => (a.disciplina + a.assunto).localeCompare(b.disciplina + b.assunto));
  return t.length ? t.map((x) => `- ${x.disciplina} | ${x.assunto} | ${x.tag}`).join('\n') : '(nenhuma ainda: crie seguindo o padrão)';
}
function ajustarTaxonomia(l) {
  // garante que a IA reaproveite nomes já usados; devolve o que já existia (para mostrar "já existe" / "novo")
  const tax = taxonomia(); const st = { disc: false, ass: false, tag: false };
  l.tag = normalizarTag(l.tag); const sep = separarAssunto(l.assunto);
  let ref = tax.find((t) => t.tag === l.tag);
  if (!ref && sep.principal) { const k = chaveAssunto(sep.principal); ref = tax.find((t) => chaveAssunto(t.assunto) === k); }
  if (!ref && l.tag.includes('::')) {
    const fim = raiz(l.tag.split('::')[1]); const c = tax.filter((t) => raiz((t.tag.split('::')[1]) || '') === fim);
    if (c.length === 1) ref = c[0];
  }
  if (ref) { l.tag = ref.tag; l.disciplina = ref.disciplina; sep.principal = ref.assunto; st.tag = st.ass = st.disc = true; }
  else {
    const d = tax.find((t) => chaveTexto(t.disciplina) === chaveTexto(l.disciplina));
    if (d) {
      l.disciplina = d.disciplina; st.disc = true;
      const prefixo = d.tag.split('::')[0]; const resto = l.tag.includes('::') ? l.tag.split('::').slice(1).join('_') : l.tag;
      if (!l.tag.startsWith(prefixo + '::')) l.tag = `${prefixo}::${resto}`;
    }
  }
  l.assunto = sep.sub ? `${sep.principal} - ${sep.sub}` : sep.principal;
  return st;
}

// ---- conferência da resposta da IA ----
function extrairJson(t) {
  t = String(t || ''); const i = t.indexOf('{'); const f = t.lastIndexOf('}');
  if (i < 0 || f <= i) throw new Error('Não encontrei a resposta em formato JSON. Copie a resposta inteira da IA (de { até }).');
  return JSON.parse(t.slice(i, f + 1));
}
function analisarResposta(texto, tipo) {
  let o;
  try { o = extrairJson(texto); } catch (e) { return { o: null, problemas: ['não veio no formato combinado (JSON). ' + e.message], avisos: [] }; }
  if (!o.linha) return { o: null, problemas: ['faltou o bloco "linha" (disciplina, assunto, comentário...)'], avisos: [] };
  const prob = []; const av = [];
  const campos = tipo === 'Assunto' ? { disciplina: 'a disciplina', assunto: 'o assunto', tag: 'a etiqueta' }
    : { disciplina: 'a disciplina', assunto: 'o assunto', enunciado: 'o enunciado resumido', resposta: 'a resposta correta', tag: 'a etiqueta', comentario: 'o comentário' };
  for (const k in campos) if (!String(o.linha[k] ?? '').trim()) prob.push('veio sem ' + campos[k]);
  const tg = normalizarTag(o.linha.tag);
  if (tg && !/^[a-z0-9_]+::[a-z0-9_]+$/.test(tg)) av.push(`a etiqueta '${tg}' está fora do padrão disciplina::assunto`);
  o.cards = (Array.isArray(o.cards) ? o.cards : []).filter(Boolean);
  if (tipo === 'Desconhecimento' || tipo === 'Assunto') {
    if (!o.cards.length) prob.push('não gerou flashcards');
    const sem = o.cards.filter((c) => !String(c.frente || '').trim()).length; if (sem) prob.push(`${sem} card(s) sem frente`);
    const lim = tipo === 'Assunto' ? 14 : 8;
    if (o.cards.length > lim) av.push(`veio com ${o.cards.length} cards (o normal é até ${tipo === 'Assunto' ? 10 : 6}): desmarque os que sobrarem`);
    const lac = o.cards.filter((c) => c.tipo === 'Cloze' && !/\{\{c\d+::/.test(c.frente || '')).length;
    if (lac) av.push(`${lac} card(s) de Lacuna sem trecho escondido: marque com {{c1::...}} ou mude para Pergunta e resposta`);
  }
  return { o, problemas: prob, avisos: av };
}
