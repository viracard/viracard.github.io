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
async function sincronizarPlanilha() {
  const p = cfgPlanilha(); if (!p.usar) return '';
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
