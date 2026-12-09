'use strict';
// ===== Anki: direto no Anki do computador (AnkiConnect) ou arquivo .apkg (celular / sem Anki) =====
async function anki(acao, params) {
  let r;
  try {
    // text/plain evita a pré-consulta (preflight); o AnkiConnect lê o JSON do corpo do mesmo jeito
    r = await fetch('http://127.0.0.1:8765', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ action: acao, version: 6, params: params || {} }) });
  } catch (e) {
    const err = new Error('O Anki não respondeu. Ele está aberto? O AnkiConnect está instalado e com este site liberado (Configuração › passo 2)?');
    err.semConexao = true; throw err;
  }
  if (r.status === 403) { const err = new Error('O AnkiConnect bloqueou este site. Na Configuração, faça o passo 2 (liberar o site no AnkiConnect) e reinicie o Anki.'); err.semConexao = true; throw err; }
  const j = await r.json();
  if (j.error) throw new Error('Anki: ' + j.error);
  return j.result;
}
async function idiomaAnki() {
  const nomes = await anki('modelNames');
  const id = nomes.includes('Omissão de Palavras') ? 'pt' : nomes.includes('Cloze') ? 'en' : '';
  if (!id) throw new Error("Não achei os tipos de nota padrão do Anki ('Omissão de Palavras' ou 'Cloze').");
  return id;
}
function modelosAnki(idioma) {
  return idioma === 'en' ? { basico: 'Basic', bf: 'Front', bv: 'Back', cloze: 'Cloze', ct: 'Text', cv: 'Back Extra' }
    : { basico: 'Básico', bf: 'Frente', bv: 'Verso', cloze: 'Omissão de Palavras', ct: 'Texto', cv: 'Verso Extra' };
}
function prepararCard(x) {
  let tipo = x.tipo === 'Cloze' ? 'Cloze' : 'Básico'; let frente = String(x.frente || '').trim(); let verso = String(x.verso || '').trim(); let aviso = '';
  if (tipo === 'Cloze' && !/\{\{c\d+::/.test(frente)) {
    tipo = 'Básico'; frente = 'Verdadeiro ou falso? ' + frente; verso = ('Verdadeiro. ' + verso).trim();
    aviso = 'Um card de lacuna sem trecho escondido foi salvo como pergunta e resposta (verdadeiro ou falso).';
  }
  return { tipo, frente, verso, tags: x.tags || '', aviso };
}
function html(s) { return esc(s).replace(/\n/g, '<br>'); }

async function enviarAnkiConnect(cards) {
  const c = config(); const m = modelosAnki(await idiomaAnki());
  await anki('createDeck', { deck: c.deck || 'Concursos' });
  const avisos = []; const notas = cards.map((x) => {
    const p = prepararCard(x); if (p.aviso) avisos.push(p.aviso);
    const cl = p.tipo === 'Cloze';
    return { deckName: c.deck || 'Concursos', modelName: cl ? m.cloze : m.basico,
      fields: cl ? { [m.ct]: html(p.frente), [m.cv]: html(p.verso) } : { [m.bf]: html(p.frente), [m.bv]: html(p.verso) },
      tags: String(p.tags).split(/\s+/).filter(Boolean), options: { allowDuplicate: false } };
  });
  let validas = notas; const recusados = [];
  try {
    const chk = await anki('canAddNotesWithErrorDetail', { notes: notas });
    if (chk.length === notas.length) {
      validas = notas.filter((n, i) => {
        if (chk[i].canAdd) return true;
        recusados.push(`card ${i + 1} (${/duplicate/.test(chk[i].error) ? 'já existe no Anki' : chk[i].error})`); return false;
      });
    }
  } catch (e) { if (e.semConexao) throw e; }
  let criados = 0;
  if (validas.length) criados = (await anki('addNotes', { notes: validas })).filter((x) => x != null).length;
  return { criados, total: notas.length, recusados, avisos: [...new Set(avisos)] };
}

// entrega os cards conforme a configuração; o que não entrar vai para a fila (botão "Baixar cards" / "Reenviar")
async function entregarCards(cards, origem) {
  const c = config();
  if (c.anki === 'connect') {
    try { const a = await enviarAnkiConnect(cards); a.modo = 'anki'; return a; }
    catch (e) { adicionarFila(cards, origem); return { criados: 0, total: cards.length, recusados: [], avisos: [], modo: 'fila', erro: e.message }; }
  }
  adicionarFila(cards, origem);
  return { criados: cards.length, total: cards.length, recusados: [], avisos: [], modo: 'arquivo' };
}
function adicionarFila(cards, origem) { const f = fila(); for (const x of cards) f.push(Object.assign({}, x, { origem: origem || '' })); salvarFila(f); }
function textoEntrega(a) {
  if (a.modo === 'arquivo') return `${plural(a.criados, 'card ficou', 'cards ficaram')} na fila para o Anki: toque em "Baixar cards para o Anki" quando quiser.`;
  if (a.modo === 'fila') return `${a.erro} Os cards ficaram guardados: clique em "Enviar ao Anki" depois.`;
  let t = `Anki: ${a.criados} de ${a.total} cards criados.`;
  if (a.recusados.length) t += ' Recusados: ' + a.recusados.join('; ') + '.';
  if (a.avisos.length) t += ' ' + a.avisos.join(' ');
  return t;
}

// ---------- arquivo .apkg (formato clássico, que o Anki do computador, AnkiDroid e AnkiMobile importam) ----------
let SQL = null;
async function sqlJs() { if (!SQL) SQL = await initSqlJs({ locateFile: (f) => 'vendor/' + f }); return SQL; }
async function sha1hex(s) { const b = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join(''); }
function semHtml(s) { return String(s).replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&'); }
function numDeck(nome) { let h = 0; for (const ch of nome) h = (h * 31 + ch.codePointAt(0)) % 1000000007; return 1600000000000 + h; }
const ID_BASICO = 1733900000101, ID_LACUNA = 1733900000102;

async function gerarApkg(cards, deckNome) {
  const S = await sqlJs(); const db = new S.Database();
  db.run(`CREATE TABLE col (id integer primary key, crt integer not null, mod integer not null, scm integer not null, ver integer not null, dty integer not null, usn integer not null, ls integer not null, conf text not null, models text not null, decks text not null, dconf text not null, tags text not null);
CREATE TABLE notes (id integer primary key, guid text not null, mid integer not null, mod integer not null, usn integer not null, tags text not null, flds text not null, sfld integer not null, csum integer not null, flags integer not null, data text not null);
CREATE TABLE cards (id integer primary key, nid integer not null, did integer not null, ord integer not null, mod integer not null, usn integer not null, type integer not null, queue integer not null, due integer not null, ivl integer not null, factor integer not null, reps integer not null, lapses integer not null, left integer not null, odue integer not null, odid integer not null, flags integer not null, data text not null);
CREATE TABLE revlog (id integer primary key, cid integer not null, usn integer not null, ease integer not null, ivl integer not null, lastIvl integer not null, factor integer not null, time integer not null, type integer not null);
CREATE TABLE graves (usn integer not null, oid integer not null, type integer not null);
CREATE INDEX ix_notes_usn on notes (usn); CREATE INDEX ix_cards_usn on cards (usn); CREATE INDEX ix_revlog_usn on revlog (usn);
CREATE INDEX ix_cards_nid on cards (nid); CREATE INDEX ix_cards_sched on cards (did, queue, due); CREATE INDEX ix_revlog_cid on revlog (cid); CREATE INDEX ix_notes_csum on notes (csum);`);
  const agora = Date.now(); const seg = Math.floor(agora / 1000); const did = numDeck(deckNome);
  const latexPre = '\\documentclass[12pt]{article}\n\\special{papersize=3in,5in}\n\\usepackage[utf8]{inputenc}\n\\usepackage{amssymb,amsmath}\n\\pagestyle{empty}\n\\setlength{\\parindent}{0in}\n\\begin{document}\n';
  const campo = (name, ord) => ({ name, ord, sticky: false, rtl: false, font: 'Arial', size: 20, media: [] });
  const css = '.card { font-family: arial; font-size: 20px; text-align: center; color: black; background-color: white; }\n.cloze { font-weight: bold; color: blue; }\n.nightMode .cloze { color: lightblue; }';
  const base = { mod: seg, usn: -1, sortf: 0, did, css, latexPre, latexPost: '\\end{document}', latexsvg: false, tags: [], vers: [], req: [[0, 'any', [0]]] };
  const models = {
    [ID_BASICO]: Object.assign({}, base, { id: ID_BASICO, name: 'Estudo Concurso - Básico', type: 0, flds: [campo('Frente', 0), campo('Verso', 1)],
      tmpls: [{ name: 'Card 1', ord: 0, qfmt: '{{Frente}}', afmt: '{{FrontSide}}\n\n<hr id=answer>\n\n{{Verso}}', bqfmt: '', bafmt: '', did: null, bfont: '', bsize: 0 }] }),
    [ID_LACUNA]: Object.assign({}, base, { id: ID_LACUNA, name: 'Estudo Concurso - Lacuna', type: 1, flds: [campo('Texto', 0), campo('Verso Extra', 1)],
      tmpls: [{ name: 'Omissão', ord: 0, qfmt: '{{cloze:Texto}}', afmt: '{{cloze:Texto}}<br>\n{{Verso Extra}}', bqfmt: '', bafmt: '', did: null, bfont: '', bsize: 0 }] }),
  };
  const deck = (id, name) => ({ id, name, mod: seg, usn: -1, lrnToday: [0, 0], revToday: [0, 0], newToday: [0, 0], timeToday: [0, 0], collapsed: false, browserCollapsed: false, desc: '', dyn: 0, conf: 1, extendNew: 0, extendRev: 0 });
  const decks = { 1: deck(1, 'Default'), [did]: deck(did, deckNome) };
  const dconf = { 1: { id: 1, name: 'Default', mod: 0, usn: 0, maxTaken: 60, autoplay: true, timer: 0, replayq: true, dyn: false,
    new: { bury: true, delays: [1, 10], initialFactor: 2500, ints: [1, 4, 7], order: 1, perDay: 20, separate: true },
    lapse: { delays: [10], leechAction: 0, leechFails: 8, minInt: 1, mult: 0 },
    rev: { bury: true, ease4: 1.3, fuzz: 0.05, ivlFct: 1, maxIvl: 36500, minSpace: 1, perDay: 200 } } };
  const conf = { activeDecks: [1], curDeck: 1, newSpread: 0, collapseTime: 1200, timeLim: 0, estTimes: true, dueCounts: true, curModel: String(ID_BASICO), nextPos: cards.length + 1, sortType: 'noteFld', sortBackwards: false, addToCur: true };
  db.run('INSERT INTO col VALUES (1,?,?,?,11,0,0,0,?,?,?,?,?)', [Math.floor(new Date().setHours(4, 0, 0, 0) / 1000), agora, agora, JSON.stringify(conf), JSON.stringify(models), JSON.stringify(decks), JSON.stringify(dconf), '{}']);
  const avisos = []; let nid = agora, cid = agora, pos = 0;
  for (const x of cards) {
    const p = prepararCard(x); if (p.aviso) avisos.push(p.aviso);
    const cl = p.tipo === 'Cloze'; const f1 = html(p.frente), f2 = html(p.verso);
    const guid = (await sha1hex('estudo-concurso|' + p.frente)).slice(0, 10);
    const sf = semHtml(f1); const csum = parseInt((await sha1hex(sf)).slice(0, 8), 16);
    const tags = String(p.tags).split(/\s+/).filter(Boolean); nid++; pos++;
    db.run('INSERT INTO notes VALUES (?,?,?,?,-1,?,?,?,?,0,\'\')', [nid, guid, cl ? ID_LACUNA : ID_BASICO, seg, tags.length ? ` ${tags.join(' ')} ` : '', f1 + '\x1f' + f2, sf, csum]);
    const ords = cl ? [...new Set([...p.frente.matchAll(/\{\{c(\d+)::/g)].map((m) => +m[1] - 1))].sort((a, b) => a - b) : [0];
    for (const o of ords) { cid++; db.run('INSERT INTO cards VALUES (?,?,?,?,?,-1,0,0,?,0,0,0,0,0,0,0,0,\'\')', [cid, nid, did, o, seg, pos]); }
  }
  const bytes = db.export(); db.close();
  const zip = new JSZip(); zip.file('collection.anki2', bytes); zip.file('media', '{}');
  return { blob: await zip.generateAsync({ type: 'blob', mimeType: 'application/octet-stream' }), avisos: [...new Set(avisos)] };
}
