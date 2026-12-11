'use strict';
// ===== aba "Meus erros": ver, buscar, corrigir e apagar os erros guardados neste aparelho =====
let limiteLista = 30, abertoErro = null;
const TIPOS = ['Desconhecimento', 'Desatenção', 'Pegadinha da banca', 'Interpretação'];

function filtrarErros() {
  const q = chaveTexto($('#busca').value); const d = $('#filtroDisc').value; const t = $('#filtroTipo').value;
  return erros().filter((e) => (!d || e.disciplina === d) && (!t || e.tipo_erro === t) &&
    (!q || chaveTexto([e.assunto, e.disciplina, e.tag, e.enunciado, e.enunciadoCompleto, e.resposta, e.comentario, e.banca].join(' ')).includes(q)))
    .sort((a, b) => (b.data || '').localeCompare(a.data || '') || String(b.id).localeCompare(String(a.id)));
}
function mostrarErros() {
  const todos = erros();
  const discs = [...new Set(todos.map((e) => e.disciplina).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const sel = $('#filtroDisc'); const atual = sel.value;
  sel.innerHTML = '<option value="">Todas as disciplinas</option>' + discs.map((d) => `<option ${d === atual ? 'selected' : ''}>${esc(d)}</option>`).join('');
  const l = filtrarErros();
  $('#infoErros').textContent = !todos.length ? '' : l.length === todos.length ? `${plural(todos.length, 'erro guardado', 'erros guardados')} neste aparelho.` : `${l.length} de ${todos.length} erros.`;
  if (!todos.length) {
    $('#listaErros').innerHTML = '<div class="cartao vazio">Nenhum erro guardado neste aparelho ainda.<br>Grave uma questão na aba Questão' + (planilhaConectada() ? ', ou traga os da planilha em Configuração › Planilha do Google.' : '.') + '</div>';
    $('#maisErros').hidden = true; return;
  }
  if (!l.length) { $('#listaErros').innerHTML = '<div class="cartao vazio">Nada encontrado com esses filtros.</div>'; $('#maisErros').hidden = true; return; }
  $('#listaErros').innerHTML = l.slice(0, limiteLista).map((e) => itemErro(e)).join('');
  $('#maisErros').hidden = l.length <= limiteLista; $('#maisErros').textContent = `Mostrar mais (${l.length - limiteLista} restantes)`;
}
function itemErro(e) {
  const est = estadoRevisao(e); const nomeEst = { consolidado: 'consolidado', revisando: 'acertando', persistente: 'errou de novo', aguardando: 'aguardando revisão' }[est];
  const cab = `<div class="erro-cab" data-id="${esc(e.id)}">
    <span class="erro-data">${brCurto(e.data)}</span>
    <span class="erro-tit"><b>${esc(e.assunto || '(sem assunto)')}</b><small>${esc(e.disciplina || '')} · ${esc(e.tipo_erro || '')}${e.confianca ? ' · confiança ' + e.confianca : ''}</small></span>
    <span class="estado" style="background:${CORES_ESTADO[est]}">${nomeEst}</span></div>`;
  if (abertoErro !== e.id) return `<div class="cartao erro">${cab}</div>`;
  const campo = (k, rot, area) => `<label>${rot} ${area ? `<textarea data-k="${k}" rows="${area}">${esc(e[k] || '')}</textarea>` : `<input data-k="${k}" value="${esc(e[k] || '')}">`}</label>`;
  const cardsHtml = e.cards?.length ? `<details><summary>Flashcards salvos (${e.cards.length})</summary><ol class="erro-cards-lista">${e.cards.map((c) => `<li><b>${esc(c.tipo)}:</b> ${esc(c.frente)}${c.verso ? ` <span class="dica">(${esc(c.verso)})</span>` : ''}</li>`).join('')}</ol></details>` : '';
  return `<div class="cartao erro aberto">${cab}
    <div class="erro-det">
      ${e.enunciadoCompleto ? `<details><summary>Questão como você colou</summary><pre>${esc(e.enunciadoCompleto)}${e.gabarito ? '\n\nGabarito: ' + esc(e.gabarito) : ''}</pre></details>` : ''}
      ${cardsHtml}
      <div class="grade2">${campo('disciplina', 'Disciplina')}${campo('tag', 'Etiqueta')}</div>
      ${campo('assunto', 'Assunto')}
      <div class="grade2">
        <label>Tipo de erro <select data-k="tipo_erro">${TIPOS.map((t) => `<option ${t === e.tipo_erro ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <label>Confiança <select data-k="confianca">${[1, 2, 3, 4, 5].map((n) => `<option ${n === +e.confianca ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      </div>
      ${campo('resposta', 'Resposta')}${campo('enunciado', 'Resumo do enunciado', 2)}${campo('comentario', 'Comentário', 4)}
      <p class="dica">Gravado em ${br(e.data)}${e.planilha ? ' · planilha: ' + esc(e.planilha) : ''}${e.rev ? ` · revisões: ${e.rev.acertos || 0} acerto(s), ${e.rev.erros || 0} erro(s); próxima em ${br(e.rev.proxima)}` : ''}.
      ${planilhaConectada() ? ' As correções valem só neste aparelho: o site nunca altera nem apaga linhas da planilha.' : ''}</p>
      <div class="linha-botoes quebra">
        <button class="primario" data-acao="salvar">Salvar correções</button>
        <button class="leve" data-acao="revisar">Revisar este agora</button>
        ${e.cards?.length ? '<button class="leve" data-acao="enviarCards">Enviar cards ao Anki</button>' : ''}
        <button class="leve" data-acao="gerarCards">${e.cards?.length ? 'Gerar novos cards' : 'Gerar flashcards'}</button>
        <button class="link vermelho-txt" data-acao="apagar">apagar este erro</button>
      </div>
    </div></div>`;
}
$('#listaErros').addEventListener('click', async (ev) => {
  const cab = ev.target.closest('.erro-cab');
  if (cab) { abertoErro = abertoErro === cab.dataset.id ? null : cab.dataset.id; mostrarErros(); return; }
  const b = ev.target.closest('[data-acao]'); if (!b) return;
  const caixa = b.closest('.erro'); const id = caixa.querySelector('.erro-cab').dataset.id;
  const l = erros(); const i = l.findIndex((x) => x.id === id); if (i < 0) return; const e = l[i];
  if (b.dataset.acao === 'salvar') {
    caixa.querySelectorAll('[data-k]').forEach((c) => { e[c.dataset.k] = c.dataset.k === 'confianca' ? +c.value : c.dataset.k === 'tag' ? normalizarTag(c.value) : c.value.trim(); });
    if (!e.disciplina || !e.assunto || !e.tag) { toast('Disciplina, assunto e etiqueta não podem ficar vazios.'); return; }
    salvarErros(l); registrarTaxonomia(e); cachePainel = null; toast('Correções salvas.'); mostrarErros();
  }
  if (b.dataset.acao === 'enviarCards') {
    if (!e.cards?.length) return;
    const tagAtual = normalizarTag(caixa.querySelector('[data-k="tag"]')?.value || e.tag);
    const assuntoAtual = caixa.querySelector('[data-k="assunto"]')?.value.trim() || e.assunto;
    b.disabled = true;
    try {
      const cards = e.cards.map((c) => ({ tipo: c.tipo, frente: c.frente, verso: c.verso, tags: tagAtual || c.tags || '' }));
      const a = await entregarCards(cards, assuntoAtual);
      e.virou_flashcard = a.modo === 'anki' ? 'Sim' : 'Sim (arquivo)';
      salvarErros(l); atualizarFila(); toast(textoEntrega(a), 5000); mostrarErros();
    } catch (err) { toast('Erro ao enviar: ' + err.message, 5000); b.disabled = false; }
  }
  if (b.dataset.acao === 'gerarCards') {
    const c = config();
    if (!c.motor) { toast('Escolha uma IA na aba Configuração primeiro.', 4000); return; }
    const tagAtual = normalizarTag(caixa.querySelector('[data-k="tag"]')?.value || e.tag);
    const respAtual = caixa.querySelector('[data-k="resposta"]')?.value.trim() || e.resposta;
    const enunAtual = caixa.querySelector('[data-k="enunciado"]')?.value.trim() || e.enunciado;
    const confAtual = caixa.querySelector('[data-k="confianca"]')?.value || e.confianca || 3;
    const ctx = { modoAssunto: false, enun: e.enunciadoCompleto || enunAtual || e.assunto, gab: e.gabarito || respAtual, tipo: 'Desconhecimento', conf: String(confAtual), banca: e.banca || '', imagem: false };
    if (MOTORES[c.motor]?.tipo === 'site') {
      try {
        const pedido = (await carregarRegras()) + '\n\n---\n\n' + montarPedido(ctx, true);
        await copiar(pedido); window.open(c.site, '_blank', 'noopener');
        toast('Pedido copiado e site aberto. Para gerar direto aqui, configure uma chave grátis na Configuração.', 6000);
      } catch (err) { toast('Não consegui montar o pedido: ' + err.message, 5000); }
      return;
    }
    const rotOrig = b.textContent; b.disabled = true; b.textContent = 'Gerando…';
    try {
      const r = await chamarIA(montarPedido(ctx, false), null, (m) => toast(m, 2500));
      const an = analisarResposta(r.texto, 'Desconhecimento');
      const novos = (an.o?.cards || []).filter((x) => String(x?.frente || '').trim()).map((x) => ({
        tipo: x.tipo === 'Cloze' ? 'Cloze' : 'Básico', frente: String(x.frente).trim(), verso: String(x.verso || '').trim(), tags: tagAtual || an.o?.linha?.tag || '',
      }));
      if (!novos.length) throw new Error('A IA não devolveu flashcards.');
      e.cards = novos; e.virou_flashcard = 'Não';
      salvarErros(l); toast(`${plural(novos.length, 'flashcard gerado', 'flashcards gerados')}! Confira abaixo e clique em "Enviar cards ao Anki".`, 5000);
      mostrarErros();
    } catch (err) { toast('Erro ao gerar cards: ' + err.message, 5000); b.disabled = false; b.textContent = rotOrig; }
  }
  if (b.dataset.acao === 'apagar') {
    if (!confirm(`Apagar o erro "${e.assunto}" de ${br(e.data)} deste aparelho?\n\nNão dá para desfazer` + (String(e.planilha || '').startsWith('linha') ? ', e a linha continua na planilha (o site não apaga lá).' : '.'))) return;
    l.splice(i, 1); salvarErros(l); abertoErro = null; cachePainel = null; atualizarContadorRev(); toast('Erro apagado.'); mostrarErros();
  }
  if (b.dataset.acao === 'revisar') { filaRev = [e]; posRev = 0; tituloRev = 'Revisão: ' + (e.assunto || ''); $('#dash').hidden = true; $('#revisao').hidden = false; irPara('painel', true); mostrarRevisao(); }
});
let tBusca; $('#busca').addEventListener('input', () => { clearTimeout(tBusca); tBusca = setTimeout(() => { limiteLista = 30; mostrarErros(); }, 200); });
$('#filtroDisc').addEventListener('change', () => { limiteLista = 30; mostrarErros(); });
$('#filtroTipo').addEventListener('change', () => { limiteLista = 30; mostrarErros(); });
$('#maisErros').addEventListener('click', () => { limiteLista += 30; mostrarErros(); });
