'use strict';
// ===== Planilha do Google (opcional, avançado): o mesmo Apps Script (Code.gs) do app do Windows =====
// O script só ACRESCENTA linhas e lê um resumo; nunca altera nem apaga. O token fica só neste navegador.
function cfgPlanilha() { return Object.assign({ usar: false, url: '', token: '' }, config().planilha || {}); }
function salvarCfgPlanilha(p) { const c = config(); c.planilha = Object.assign(cfgPlanilha(), p); salvarConfig(c); }

async function chamarPlanilha(corpo) {
  const p = cfgPlanilha();
  if (!/^https:\/\/script\.google(usercontent)?\.com\/.+\/exec$/.test(p.url)) throw new Error('A URL da planilha deve ser a do App da Web do Apps Script (começa com https://script.google.com e termina em /exec).');
  if (!p.token) throw new Error('Falta o token da planilha.');
  let r;
  // text/plain evita a pré-consulta; o Google redireciona e devolve a resposta liberada para qualquer site
  try { r = await fetch(p.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({}, corpo, { token: p.token })), redirect: 'follow' }); }
  catch { throw new Error('A planilha não respondeu. Confira a internet e se a implantação está como "Qualquer pessoa".'); }
  let j; try { j = JSON.parse(await r.text()); } catch { throw new Error('A URL respondeu, mas não parece ser o Apps Script deste app (confira se colou a URL do App da Web).'); }
  if (!j.ok) throw new Error(j.error === 'unauthorized' ? 'A planilha recusou o token: ele deve ser igual ao TOKEN das Propriedades do script.' : 'A planilha recusou: ' + j.error);
  return j;
}
function linhaPlanilha(e) {
  return { data: br(e.data), disciplina: e.disciplina, assunto: e.assunto, banca: e.banca, enunciado: e.enunciado, tipo_erro: e.tipo_erro,
    resposta: e.resposta, confianca: e.confianca, virou_flashcard: e.virou_flashcard, tag: e.tag, comentario: e.comentario };
}
// envia à planilha os erros ainda não enviados (o novo e os que falharam antes); devolve um texto para o status
async function sincronizarPlanilha(forcar) {
  const p = cfgPlanilha(); if (!p.usar && !forcar) return '';
  const l = erros(); const pend = l.filter((e) => e.planilha === 'pendente');
  if (!pend.length) return '';
  let ok = 0, erro = '';
  for (const e of pend) {
    try { const r = await chamarPlanilha(linhaPlanilha(e)); e.planilha = 'linha ' + r.row; ok++; }
    catch (x) { erro = x.message; break; }
  }
  salvarErros(l);
  if (erro) return ` Planilha: ${erro} ${plural(pend.length - ok, 'linha ficou guardada', 'linhas ficaram guardadas')} para enviar depois.`;
  return ok === 1 ? ` Planilha: ${pend.find((e) => e.planilha.startsWith('linha')).planilha}.` : ` Planilha: ${ok} linhas enviadas.`;
}
function pendentesPlanilha() { return erros().filter((e) => e.planilha === 'pendente').length; }
// traz para este aparelho os erros que estão na planilha e não estão aqui (só o resumo que o script devolve)
async function trazerDaPlanilha() {
  const j = await chamarPlanilha({ listar: true }); const atuais = erros();
  const chave = (e) => [e.data, chaveTexto(e.assunto), e.tipo_erro, String(e.confianca)].join('|');
  const tem = new Set(atuais.map(chave)); const novos = [];
  for (const x of j.linhas || []) {
    const e = { id: idNovo(), data: lerDataBR(x.data), disciplina: x.disciplina || '', assunto: x.assunto || '', tipo_erro: x.tipo_erro || '', confianca: +x.confianca || 0,
      tag: normalizarTag(x.tag), virou_flashcard: x.virou_flashcard || '', enunciado: '', resposta: '', comentario: '', planilha: 'veio da planilha' };
    if (!tem.has(chave(e))) { novos.push(e); tem.add(chave(e)); }
  }
  salvarErros(atuais.concat(novos));
  return { lidas: (j.linhas || []).length, novos: novos.length };
}
function gerarToken() { const b = new Uint8Array(24); crypto.getRandomValues(b); return [...b].map((x) => x.toString(16).padStart(2, '0')).join(''); }

// erros que estão só neste aparelho: nunca enviados (gravados antes de ligar a planilha, importados de CSV/cópia) ou que falharam
function soNoAparelho() { return erros().filter((e) => !String(e.planilha || '').startsWith('linha') && e.planilha !== 'veio da planilha' && e.planilha !== 'já estava na planilha'); }
// confere com a planilha antes, para não duplicar o que já está lá; depois envia o resto
async function enviarSoNoAparelho() {
  const cand = soNoAparelho(); if (!cand.length) return { enviar: 0, ja: 0, texto: 'Todos os erros deste aparelho já estão na planilha.' };
  const j = await chamarPlanilha({ listar: true });
  const chave = (e) => [lerDataBR(e.data) || e.data, chaveTexto(e.assunto), e.tipo_erro, String(+e.confianca || '')].join('|');
  const naPlanilha = new Set((j.linhas || []).map(chave));
  const l = erros(); let enviar = 0, ja = 0;
  for (const e of l) {
    if (!cand.some((c) => c.id === e.id)) continue;
    if (naPlanilha.has(chave(e))) { e.planilha = 'já estava na planilha'; ja++; } else { e.planilha = 'pendente'; enviar++; }
  }
  return { enviar, ja, lista: l };
}

// ---------- Painel lendo a planilha (quando ela está conectada) ----------
let cachePainel = null;   // { linhas, hora } ou { erro }
function planilhaConectada() { const p = cfgPlanilha(); return !!(p.usar && p.url && p.token); }
function chavePainel(e) { return [lerDataBR(e.data) || e.data || '', chaveTexto(e.assunto), e.tipo_erro || '', String(+e.confianca || '')].join('|'); }
async function carregarPainel(forcar) {
  if (planilhaConectada() && (forcar || !cachePainel)) {
    $('#infoPainel').textContent = 'Lendo a planilha…'; $('#atualizarPainel').disabled = true;
    try {
      const j = await chamarPlanilha({ listar: true });
      // junta com o que está neste aparelho: revisões, resposta certa e o que ainda não subiu para a planilha
      const locais = new Map(); for (const e of erros()) if (!locais.has(chavePainel(e))) locais.set(chavePainel(e), e);
      const usados = new Set();
      const linhas = (j.linhas || []).map((x, i) => {
        const e = { id: 'p' + i, data: lerDataBR(x.data), disciplina: x.disciplina || '', assunto: x.assunto || '', tipo_erro: x.tipo_erro || '', confianca: +x.confianca || 0, tag: normalizarTag(x.tag), virou_flashcard: x.virou_flashcard || '' };
        const loc = locais.get(chavePainel(e)); if (loc) { usados.add(loc.id); e.rev = loc.rev; e.resposta = loc.resposta; e.idLocal = loc.id; }
        return e;
      });
      const pend = erros().filter((e) => e.planilha === 'pendente' && !usados.has(e.id));
      cachePainel = { linhas: linhas.concat(pend), lidas: linhas.length, pend: pend.length, hora: new Date() };
    } catch (e) { cachePainel = { erro: e.message }; }
    $('#atualizarPainel').disabled = false;
  }
  mostrarPainel();
}
// lista que o Painel usa: a planilha (se conectada e lida) ou os erros deste aparelho
function fontePainel() {
  const info = $('#infoPainel');
  if (!planilhaConectada()) { info.textContent = `${plural(erros().length, 'erro guardado', 'erros guardados')} neste aparelho.`; $('#atualizarPainel').hidden = true; return erros(); }
  $('#atualizarPainel').hidden = false;
  if (!cachePainel || cachePainel.erro) {
    info.innerHTML = `<span style="color:var(--vermelho)">Não consegui ler a planilha${cachePainel ? ': ' + esc(cachePainel.erro.replace(/\.$/, '')) : ''}.</span> Mostrando os erros deste aparelho.`;
    return erros();
  }
  info.textContent = `${plural(cachePainel.lidas, 'erro lido', 'erros lidos')} da planilha às ${cachePainel.hora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` +
    (cachePainel.pend ? ` + ${cachePainel.pend} ainda não enviado${cachePainel.pend === 1 ? '' : 's'} deste aparelho.` : '.');
  return cachePainel.linhas;
}
