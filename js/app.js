'use strict';
// ===== tela principal: abas, questão, conferência, gravação e configuração =====
const st = { modoAssunto: false, tipo: '', conf: '', imagem: null, resultado: null, bruto: '', origem: null, gravado: false };

// ---------- abas ----------
function irPara(aba, manterRevisao) {
  $$('.abas button').forEach((b) => b.classList.toggle('ativa', b.dataset.aba === aba));
  $$('.aba').forEach((s) => s.classList.toggle('ativa', s.id === 'aba-' + aba));
  if (aba === 'painel' && !manterRevisao) { $('#revisao').hidden = true; $('#dash').hidden = false; carregarPainel(false); }
  if (aba === 'config') mostrarConfig();
  if (aba === 'erros') mostrarErros();
}
$$('.abas button').forEach((b) => b.addEventListener('click', () => irPara(b.dataset.aba)));
$$('[data-ir]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); irPara(a.dataset.ir); }));

// ---------- modo e classificação ----------
function tipoAtual() { return st.modoAssunto ? 'Assunto' : st.tipo; }
function definirModo(assunto) {
  if (assunto === st.modoAssunto) return;
  if (st.resultado && !st.gravado && !confirm('Há um resultado ainda não gravado. Trocar de modo e descartá-lo?')) return;
  st.modoAssunto = assunto;
  $('#modoQ').classList.toggle('sel', !assunto); $('#modoA').classList.toggle('sel', assunto);
  $('#modoQ').innerHTML = (assunto ? '○' : '●') + '&nbsp; <span class="longo">Registrar questão errada + criar flashcards da questão</span><span class="curto">Questão errada</span>';
  $('#modoA').innerHTML = (assunto ? '●' : '○') + '&nbsp; <span class="longo">Criar flashcards de um assunto</span><span class="curto">Assunto</span>';
  $('#tEnun').textContent = assunto ? 'Assunto ou texto para estudar' : 'Enunciado da questão';
  $('#dEnun').textContent = assunto ? 'tema, trecho de lei, resumo ou print' : 'cole o texto ou um print (Ctrl+V)';
  $('#enun').placeholder = assunto ? 'Ex.: Lei 8.112/90 — estágio probatório e estabilidade (ou cole o texto da lei / seu resumo)' : 'Cole aqui o enunciado (com as alternativas)…';
  $('#tGab').textContent = assunto ? 'O que destacar' : 'Gabarito';
  $('#dGab').textContent = assunto ? 'opcional: ex. "foque nos prazos"' : 'e, se quiser, o comentário do professor';
  $('#gab').placeholder = assunto ? 'Ex.: foque nos prazos e em quem avalia' : 'Ex.: B — e o comentário, se tiver';
  $('#etapa3').hidden = assunto; $('#camposQ').hidden = assunto;
  $('#gerar').textContent = assunto ? 'Gerar cards' : 'Gerar resposta e cards';
  $('#gravar').textContent = assunto ? 'Enviar cards' : 'Confirmar e gravar';
  limparResultado(); atualizarDicaTipo();
}
function marcarChips(grupo, v) { $$(grupo + ' button').forEach((b) => b.classList.toggle('sel', b.dataset.v === v)); }
$$('#chipsTipo button').forEach((b) => b.addEventListener('click', () => { st.tipo = b.dataset.v; marcarChips('#chipsTipo', st.tipo); atualizarDicaTipo(); }));
$$('#chipsConf button').forEach((b) => b.addEventListener('click', () => { st.conf = b.dataset.v; marcarChips('#chipsConf', st.conf); }));
function atualizarDicaTipo() {
  $('#dicaTipo').textContent = !st.tipo ? '' : st.tipo === 'Desconhecimento' ? 'Vai registrar o erro e gerar flashcards.' : 'Vai registrar o erro (sem flashcards: só Desconhecimento vira card).';
  if (st.resultado) desenharCards();
}
$('#modoQ').addEventListener('click', () => definirModo(false));
$('#modoA').addEventListener('click', () => definirModo(true));

// ---------- imagem (colar print ou anexar) ----------
function lerImagem(arquivo) {
  if (!arquivo || !arquivo.type.startsWith('image/')) return;
  const fr = new FileReader();
  fr.onload = () => {
    const img = new Image();
    img.onload = () => {
      // reduz prints grandes para economizar a cota da IA
      const max = 1600; const k = Math.min(1, max / Math.max(img.width, img.height));
      const cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      const url = cv.toDataURL('image/jpeg', 0.88);
      st.imagem = { mime: 'image/jpeg', base64: url.split(',')[1] };
      $('#imgPrev').src = url; $('#imgPrev').hidden = false; $('#tirarImg').hidden = false;
      $('#imgInfo').textContent = `imagem anexada (${cv.width}×${cv.height})`;
      atualizarAvisoImagem();
    };
    img.src = fr.result;
  };
  fr.readAsDataURL(arquivo);
}
function tirarImagem() { st.imagem = null; $('#imgPrev').hidden = true; $('#imgPrev').removeAttribute('src'); $('#tirarImg').hidden = true; $('#imgInfo').textContent = ''; $('#arqImg').value = ''; atualizarAvisoImagem(); }
function atualizarAvisoImagem() {
  const av = $('#avisoImgIA'); const c = config(); const m = MOTORES[c.motor];
  if (!st.imagem || !m || m.tipo === 'gemini') { av.hidden = true; av.innerHTML = ''; return; }
  if (c.motor === 'groq' && c.chaves.gemini) {
    av.hidden = false;
    av.innerHTML = '<span>Print anexado: o Groq padrão não lê imagens.</span> <button id="gerarComGemini" type="button" class="primario">Gerar com Gemini</button>';
    $('#gerarComGemini').onclick = () => gerar('gemini');
    return;
  }
  if (c.motor === 'groq') {
    av.hidden = false;
    av.innerHTML = '<span>Print anexado: o Groq padrão não lê imagens. Para ler prints, configure o <b>Gemini</b> (grátis) na <a href="#" data-ir="config">Configuração</a>.</span>';
    av.querySelector('[data-ir="config"]')?.addEventListener('click', (e) => { e.preventDefault(); irPara('config'); });
    return;
  }
  av.hidden = true; av.innerHTML = '';
}
$('#arqImg').addEventListener('change', (e) => lerImagem(e.target.files[0]));
$('#tirarImg').addEventListener('click', tirarImagem);
document.addEventListener('paste', (e) => {
  if (!$('#aba-questao').classList.contains('ativa')) return;
  const it = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith('image/'));
  if (it) { e.preventDefault(); lerImagem(it.getAsFile()); toast('Print anexado.'); }
});

// ---------- gerar ----------
function contexto() { return { modoAssunto: st.modoAssunto, enun: $('#enun').value.trim(), gab: $('#gab').value.trim(), tipo: st.tipo, conf: st.conf, banca: $('#banca').value.trim(), imagem: !!st.imagem }; }
function validar() {
  const c = config();
  if (!c.motor) { mostrarStatus('Primeiro escolha a IA na aba Configuração (é grátis).', 'aviso'); irPara('config'); return false; }
  if (!$('#enun').value.trim() && !st.imagem) { mostrarStatus(st.modoAssunto ? 'Cole o assunto, o trecho de lei ou o resumo (ou um print) na caixa 1.' : 'Cole o enunciado (ou o print da questão) na caixa 1.', 'aviso'); $('#enun').focus(); return false; }
  if (!st.modoAssunto && (!st.tipo || !st.conf)) { mostrarStatus('Escolha o tipo de erro e a confiança (etapa 3).', 'aviso'); $('#etapa3').scrollIntoView({ behavior: 'smooth', block: 'center' }); return false; }
  if (!st.modoAssunto && !$('#gab').value.trim() && !confirm('O gabarito está vazio. A resposta será marcada como "(não confirmada)". Continuar?')) return false;
  if (st.resultado && !st.gravado && !confirm('Já existe um resultado não gravado. Gerar de novo e substituir?')) return false;
  return true;
}
async function gerar(motorOverride) {
  if (!validar()) return;
  const c = config(); const ctx = contexto();
  const motor = typeof motorOverride === 'string' && MOTORES[motorOverride] ? motorOverride : c.motor;
  if (MOTORES[motor].tipo === 'site') {
    const pedido = (await carregarRegras()) + '\n\n---\n\n' + montarPedido(ctx, true);
    await copiar(pedido); $('#blocoSite').hidden = false; $('#respSite').value = '';
    window.open(c.site, '_blank', 'noopener');
    mostrarStatus('Pedido copiado e site aberto. Cole (Ctrl+V ou "colar"), envie, copie a resposta inteira e cole na caixa abaixo.' + (st.imagem ? ' A questão tem imagem: anexe o print no site também.' : ''), 'info');
    return;
  }
  const btn = $('#gerar'); btn.disabled = true; let tentativa = 0;
  try {
    while (true) {
      tentativa++;
      const r = await chamarIA(montarPedido(ctx, false), st.imagem, (m) => mostrarStatus(m + (tentativa > 1 ? ` (nova tentativa ${tentativa})` : ''), 'info'), motor);
      const an = analisarResposta(r.texto, tipoAtual());
      if (!an.problemas.length || tentativa >= 3 || !confirm(`A resposta da IA veio incompleta:\n\n- ${an.problemas.join('\n- ')}\n\nTentar de novo?`)) {
        mostrarGerado(r.texto, { motor, modelo: r.modelo }, an); break;
      }
    }
  } catch (e) { mostrarStatus('Erro: ' + e.message, 'erro'); }
  finally { btn.disabled = false; mostrarInfoIA(); }
}
$('#gerar').addEventListener('click', () => gerar());
$('#carregarSite').addEventListener('click', () => {
  const t = $('#respSite').value.trim(); if (!t) { mostrarStatus('Cole a resposta da IA na caixa antes de carregar.', 'aviso'); return; }
  mostrarGerado(t, { motor: 'site', modelo: config().site }, analisarResposta(t, tipoAtual()));
});
$('#abrirSite').addEventListener('click', () => window.open(config().site, '_blank', 'noopener'));

// ---------- conferência ----------
function limparResultado() {
  st.resultado = null; st.bruto = ''; st.gravado = false; st.exemplo = false;
  $('#formRes').hidden = true; $('#vazio').hidden = false; $('#gravar').disabled = true; $('#cards').innerHTML = ''; $('#json').hidden = true;
}
function mostrarGerado(texto, origem, an) {
  if (!an.o) { mostrarStatus('A resposta não veio no formato esperado: ' + an.problemas.join('; '), 'erro'); return; }
  const o = an.o; const l = Object.assign({ disciplina: '', assunto: '', enunciado: '', resposta: '', tag: '', comentario: '' }, o.linha);
  const exist = ajustarTaxonomia(l);
  st.resultado = { linha: l, cards: o.cards.map((c) => ({ usar: true, tipo: c.tipo === 'Cloze' ? 'Cloze' : 'Básico', frente: String(c.frente || ''), verso: String(c.verso || '') })) };
  st.bruto = texto; st.origem = origem; st.gravado = false;
  $('#fDisc').value = l.disciplina; $('#fAss').value = l.assunto; $('#fTag').value = l.tag; $('#fResp').value = l.resposta; $('#fRes').value = l.enunciado; $('#fCom').value = l.comentario;
  const marca = (el, ok) => { el.textContent = ok ? '✓ já existe' : '• novo'; el.className = ok ? 'existe' : 'novo'; };
  marca($('#sDisc'), exist.disc); marca($('#sAss'), exist.ass); marca($('#sTag'), exist.tag);
  const al = String(o.alerta || '').trim(); $('#alerta').hidden = !al; $('#alerta').textContent = al ? '⚠ ' + al : '';
  $('#json').textContent = texto; $('#vazio').hidden = true; $('#formRes').hidden = false; $('#gravar').disabled = false; $('#blocoSite').hidden = true;
  desenharCards();
  const av = an.problemas.concat(an.avisos);
  if (av.length) mostrarStatus('Confira: ' + av.join('; ') + '.', 'aviso');
  else mostrarStatus(st.modoAssunto ? 'Pronto. Confira os cards (desmarque os que não quiser) e clique em Enviar cards.' : 'Pronto. Confira e corrija; depois clique em Confirmar e gravar.', 'ok');
  if (innerWidth < 900) $('#conferir').scrollIntoView({ behavior: 'smooth' });
}
function geraCards() { return tipoAtual() === 'Desconhecimento' || tipoAtual() === 'Assunto'; }
function desenharCards() {
  const box = $('#cards'); const r = st.resultado; if (!r) return;
  if (!geraCards()) { box.innerHTML = '<p class="dica">Este tipo de erro não gera flashcards (só Desconhecimento). O erro será registrado para o Painel.</p>'; $('#addCard').hidden = true; $('#tCards').textContent = 'Flashcards'; return; }
  $('#addCard').hidden = false;
  box.innerHTML = r.cards.map((c, i) => `<div class="card ${c.usar ? '' : 'off'}" data-i="${i}">
    <input type="checkbox" ${c.usar ? 'checked' : ''} title="usar este card">
    <select><option value="Cloze" ${c.tipo === 'Cloze' ? 'selected' : ''}>Lacuna</option><option value="Básico" ${c.tipo !== 'Cloze' ? 'selected' : ''}>Pergunta e resposta</option></select>
    <div class="campos"><textarea class="frente ${c.tipo === 'Cloze' && !/\{\{c\d+::/.test(c.frente) ? 'ruim' : ''}" rows="2" placeholder="${c.tipo === 'Cloze' ? 'Frase com o trecho escondido entre {{c1:: e }}' : 'Pergunta'}">${esc(c.frente)}</textarea>
    <input class="verso" value="${esc(c.verso)}" placeholder="${c.tipo === 'Cloze' ? 'Fonte (artigo, lei, súmula)' : 'Resposta'}"></div>
    <button class="link tirar">remover</button></div>`).join('');
  const usados = r.cards.filter((c) => c.usar).length;
  $('#tCards').textContent = `Flashcards: ${usados} de ${r.cards.length} vão para o Anki`;
}
$('#cards').addEventListener('input', (e) => {
  const d = e.target.closest('.card'); if (!d) return; const c = st.resultado.cards[+d.dataset.i];
  if (e.target.classList.contains('frente')) { c.frente = e.target.value; e.target.classList.toggle('ruim', c.tipo === 'Cloze' && !/\{\{c\d+::/.test(c.frente)); }
  if (e.target.classList.contains('verso')) c.verso = e.target.value;
});
$('#cards').addEventListener('change', (e) => {
  const d = e.target.closest('.card'); if (!d) return; const c = st.resultado.cards[+d.dataset.i];
  if (e.target.type === 'checkbox') c.usar = e.target.checked;
  if (e.target.tagName === 'SELECT') c.tipo = e.target.value;
  desenharCards();
});
$('#cards').addEventListener('click', (e) => {
  if (!e.target.classList.contains('tirar')) return; const d = e.target.closest('.card');
  st.resultado.cards.splice(+d.dataset.i, 1); desenharCards();
});
$('#addCard').addEventListener('click', () => { st.resultado.cards.push({ usar: true, tipo: 'Cloze', frente: '', verso: '' }); desenharCards(); $$('#cards .frente').pop().focus(); });
$('#verJson').addEventListener('click', () => { if (st.bruto) $('#json').hidden = !$('#json').hidden; });

// ---------- gravar ----------
async function gravar() {
  const r = st.resultado; if (!r || st.gravado) return;
  if (st.exemplo) { mostrarStatus('Isto é só um exemplo: nada foi gravado. Para usar de verdade, escolha a IA na Configuração e cole uma questão sua.', 'info'); return; }
  const l = { disciplina: $('#fDisc').value.trim(), assunto: $('#fAss').value.trim(), tag: normalizarTag($('#fTag').value), resposta: $('#fResp').value.trim(), enunciado: $('#fRes').value.trim(), comentario: $('#fCom').value.trim() };
  if (!l.disciplina || !l.assunto || !l.tag) { mostrarStatus('Preencha disciplina, assunto e etiqueta antes de gravar.', 'aviso'); return; }
  const usados = geraCards() ? r.cards.filter((c) => c.usar && c.frente.trim()) : [];
  const ruins = usados.map((c, i) => (c.tipo === 'Cloze' && !/\{\{c\d+::/.test(c.frente) ? i + 1 : 0)).filter(Boolean);
  if (ruins.length) { mostrarStatus(`O card ${ruins.join(', ')} está como Lacuna mas não tem trecho escondido. Marque o que esconder com {{c1::...}} ou mude para "Pergunta e resposta".`, 'aviso'); return; }
  if (st.modoAssunto && !usados.length) { mostrarStatus('Marque pelo menos um card para enviar.', 'aviso'); return; }
  const btn = $('#gravar'); btn.disabled = true; mostrarStatus('Gravando…', 'info');
  try {
    const cards = usados.map((c) => ({ tipo: c.tipo, frente: c.frente.trim(), verso: c.verso.trim(), tags: l.tag }));
    let a = null; if (cards.length) a = await entregarCards(cards, l.assunto);
    registrarTaxonomia(l);
    if (st.modoAssunto) {
      st.gravado = true; mostrarStatus(textoEntrega(a), a.modo === 'fila' ? 'aviso' : 'ok'); toast('Cards enviados.');
      limparQuestao(); atualizarFila(); return;
    }
    const e = { id: idNovo(), data: hojeISO(), disciplina: l.disciplina, assunto: l.assunto, banca: $('#banca').value.trim() || 'QConcursos', enunciado: l.enunciado,
      tipo_erro: st.tipo, resposta: l.resposta, confianca: +st.conf, tag: l.tag, comentario: l.comentario,
      virou_flashcard: st.tipo !== 'Desconhecimento' ? 'N/A' : a && a.criados > 0 ? (a.modo === 'anki' ? 'Sim' : 'Sim (arquivo)') : 'Não',
      enunciadoCompleto: $('#enun').value.trim(), gabarito: $('#gab').value.trim(), tinhaImagem: !!st.imagem,
      ia: st.origem?.motor || '', modelo: st.origem?.modelo || '', resposta_ia: st.bruto, versao: VERSAO, cards };
    if (cfgPlanilha().usar) e.planilha = 'pendente';
    const lista = erros(); lista.push(e); salvarErros(lista); st.gravado = true;
    // reincidência: assunto que já tinha erros antigos
    const antes = lista.filter((x) => x.id !== e.id && x.tag === e.tag && x.data < e.data).length;
    if (cfgPlanilha().usar) mostrarStatus('Gravado neste aparelho. Enviando para a planilha…', 'info');
    const plan = await sincronizarPlanilha(); cachePainel = null;
    mostrarStatus(`Erro nº ${lista.length} gravado.` + (a ? ' ' + textoEntrega(a) : '') + plan + (antes ? ` Atenção: você já tinha ${plural(antes, 'erro', 'erros')} em "${separarAssunto(e.assunto).principal}".` : ''), (a && a.modo === 'fila') || /ficou guardada|ficaram guardadas/.test(plan) ? 'aviso' : 'ok');
    toast('Gravado.'); limparQuestao(); atualizarFila(); atualizarContadorRev(); avisoBackup();
    if (antes && montarFila(e.tag).length && confirm(`Você já errou ${plural(antes, 'vez', 'vezes')} neste assunto. Fazer uma revisão rápida dos erros antigos dele agora?`)) abrirRevisao(e.tag);
  } catch (err) { mostrarStatus('Não consegui gravar: ' + err.message, 'erro'); btn.disabled = false; }
}
function limparQuestao() {
  $('#enun').value = ''; $('#gab').value = ''; tirarImagem(); st.tipo = ''; st.conf = ''; marcarChips('#chipsTipo', ''); marcarChips('#chipsConf', ''); atualizarDicaTipo();
  limparResultado(); $('#blocoSite').hidden = true;
}
$('#gravar').addEventListener('click', gravar);
document.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || !$('#aba-questao').classList.contains('ativa')) return;
  if (e.key === 'Enter') { e.preventDefault(); gerar(); }
  if (e.key.toLowerCase() === 's') { e.preventDefault(); if (!$('#gravar').disabled) gravar(); }
});

// ---------- fila de cards (arquivo .apkg / reenviar ao Anki) ----------
function atualizarFila() {
  const n = fila().length; const f = $('#faixaFila'); const c = config();
  if (!n) { f.hidden = true; return; }
  f.hidden = false;
  f.innerHTML = `<span><b>${plural(n, 'card esperando', 'cards esperando')}</b> para entrar no Anki.</span>` +
    `<button class="primario" id="baixarApkg">Baixar cards para o Anki (.apkg)</button>` +
    (c.anki === 'connect' ? '<button class="leve" id="reenviar">Enviar ao Anki aberto</button>' : '') +
    `<button class="link" id="limparFila">descartar</button>`;
  $('#baixarApkg').onclick = baixarApkg;
  if ($('#reenviar')) $('#reenviar').onclick = reenviarFila;
  $('#limparFila').onclick = () => { if (confirm(`Descartar ${plural(n, 'card', 'cards')} da fila? Eles não vão para o Anki.`)) { salvarFila([]); atualizarFila(); } };
}
async function baixarApkg() {
  const f = fila(); if (!f.length) return; const c = config();
  try {
    mostrarStatus('Montando o arquivo do Anki…', 'info');
    const r = await gerarApkg(f, c.deck || 'Concursos');
    baixar(`viracard-cards-${hojeISO()}.apkg`, r.blob);
    salvarFila([]); atualizarFila();
    mostrarStatus(`Arquivo com ${plural(f.length, 'card', 'cards')} baixado. Abra-o (no celular: toque na notificação do download e escolha o Anki; no computador: dois cliques). Os cards entram no baralho "${c.deck || 'Concursos'}".` + (r.avisos.length ? ' ' + r.avisos.join(' ') : ''), 'ok');
  } catch (e) { mostrarStatus('Não consegui montar o arquivo: ' + e.message, 'erro'); }
}
async function reenviarFila() {
  const f = fila(); if (!f.length) return;
  try { const a = await enviarAnkiConnect(f); salvarFila([]); atualizarFila(); mostrarStatus(textoEntrega(Object.assign(a, { modo: 'anki' })), 'ok'); }
  catch (e) { mostrarStatus(e.message, 'erro'); }
}

// ---------- configuração ----------
function mostrarConfig() {
  const c = config();
  $('#opMotor').innerHTML = Object.entries(MOTORES).map(([id, m]) => {
    const temChave = m.tipo !== 'site' && !!c.chaves[id];
    return `<label class="opcao"><input type="radio" name="motor" value="${id}" ${c.motor === id ? 'checked' : ''}> <b>${m.nome}</b>${m.tipo !== 'site' ? ` <span class="existe badge-chave" ${temChave ? '' : 'hidden'}>(chave salva)</span>` : ''}<small>${m.desc}</small></label>`;
  }).join('');
  $$('input[name=motor]').forEach((r) => r.addEventListener('change', () => { const x = config(); x.motor = r.value; salvarConfig(x); garantirPersistencia(); mostrarConfig(); mostrarInfoIA(); }));
  const m = MOTORES[c.motor];
  $('#cfgChave').hidden = !m || m.tipo === 'site'; $('#cfgSite').hidden = !m || m.tipo !== 'site';
  if (m && m.tipo !== 'site') {
    $('#passosChave').innerHTML = m.passos.map((p) => `<li>${p}</li>`).join('');
    $('#chave').type = 'password'; $('#verChave').textContent = 'Mostrar';
    $('#chave').value = c.chaves[c.motor] || ''; $('#modelo').value = c.modelos[c.motor] || '';
    $('#modelo').placeholder = c.motor === 'gemini' ? MODELOS_GEMINI[0] + ' (padrão)' : m.padrao ? m.padrao + ' (padrão)' : 'escolha um modelo';
    $('#resIA').textContent = c.chaves[c.motor] ? '✓ Chave salva neste navegador.' : '';
    $('#resIA').style.color = c.chaves[c.motor] ? 'var(--verde)' : '';
  } else {
    $('#resIA').textContent = ''; $('#resIA').style.color = '';
  }
  $('#pesquisa').checked = !!c.pesquisa; $('#site').value = c.site; $('#areaEstudo').value = c.area || '';
  $$('input[name=anki]').forEach((r) => (r.checked = r.value === c.anki));
  $('#deck').value = c.deck; $('#cfgConnect').hidden = c.anki !== 'connect';
  const p = cfgPlanilha(); $('#usarPlanilha').checked = p.usar; $('#urlPlanilha').value = p.url;
  $('#tokPlanilha').type = 'password'; $('#verTokPlanilha').textContent = 'Mostrar'; $('#tokPlanilha').value = p.token;
  if (p.usar || p.url) $('#detPlanilha').open = true;
  const np = soNoAparelho().length; $('#reenviarPlanilha').hidden = !np || !p.url; $('#reenviarPlanilha').textContent = `Enviar à planilha ${np === 1 ? 'o erro que está' : 'os ' + np + ' erros que estão'} só neste aparelho`;
  // configuração completa do AnkiConnect (a padrão + este site liberado): a pessoa só apaga a caixa e cola
  const origens = [...new Set(['http://localhost', location.origin])];
  $('#corsLinha').textContent = JSON.stringify({ apiKey: null, apiLogPath: null, ignoreOriginList: [], webBindAddress: '127.0.0.1', webBindPort: 8765, webCorsOriginList: origens }, null, 4);
}
function salvarCampo(fn) { const c = config(); fn(c); salvarConfig(c); }
function salvarChaveAtual() {
  const c = config();
  if (!c.motor || MOTORES[c.motor]?.tipo === 'site') return;
  const v = $('#chave').value.trim();
  if (v) c.chaves[c.motor] = v; else delete c.chaves[c.motor];
  try {
    salvarConfig(c); garantirPersistencia();
    const badge = $(`input[name=motor][value="${c.motor}"]`)?.parentElement?.querySelector('.badge-chave');
    if (badge) badge.hidden = !v;
    $('#resIA').textContent = v ? '✓ Chave salva neste navegador.' : '';
    $('#resIA').style.color = v ? 'var(--verde)' : '';
  } catch (e) {
    $('#resIA').textContent = '✗ Não consegui salvar neste navegador: ' + e.message;
    $('#resIA').style.color = 'var(--vermelho)';
  }
}
function alternarSenha(input, btn) {
  const mostrar = input.type === 'password';
  input.type = mostrar ? 'text' : 'password';
  btn.textContent = mostrar ? 'Ocultar' : 'Mostrar';
}
$('#verChave').addEventListener('click', () => alternarSenha($('#chave'), $('#verChave')));
$('#verTokPlanilha').addEventListener('click', () => alternarSenha($('#tokPlanilha'), $('#verTokPlanilha')));
$('#chave').addEventListener('input', salvarChaveAtual);
$('#chave').addEventListener('change', salvarChaveAtual);
const salvarModeloAtual = () => { const c = config(); if (!c.motor) return; c.modelos[c.motor] = $('#modelo').value.trim(); salvarConfig(c); };
$('#modelo').addEventListener('input', salvarModeloAtual);
$('#modelo').addEventListener('change', salvarModeloAtual);
$('#pesquisa').addEventListener('change', () => salvarCampo((c) => (c.pesquisa = $('#pesquisa').checked)));
$('#site').addEventListener('change', () => salvarCampo((c) => (c.site = $('#site').value)));
const salvarAreaAtual = () => salvarCampo((c) => (c.area = $('#areaEstudo').value.trim()));
$('#areaEstudo').addEventListener('input', salvarAreaAtual);
$('#areaEstudo').addEventListener('change', salvarAreaAtual);
const salvarDeckAtual = () => salvarCampo((c) => (c.deck = $('#deck').value.trim() || 'Concursos'));
$('#deck').addEventListener('input', salvarDeckAtual);
$('#deck').addEventListener('change', salvarDeckAtual);
$$('input[name=anki]').forEach((r) => r.addEventListener('change', () => { salvarCampo((c) => (c.anki = r.value)); mostrarConfig(); atualizarFila(); }));
$('#testarIA').addEventListener('click', async () => {
  salvarChaveAtual();
  const c = config();
  $('#resIA').textContent = 'Testando…'; $('#resIA').style.color = '';
  try { await listarModelos(c.motor, c.chaves[c.motor]); $('#resIA').textContent = '✓ Chave funcionando e salva neste navegador. Pode ir para a aba Questão.'; $('#resIA').style.color = 'var(--verde)'; mostrarInfoIA(); }
  catch (e) { $('#resIA').textContent = '✗ A chave não funcionou. Confira se copiou inteira. (' + e.message.split('\n')[0] + ')'; $('#resIA').style.color = 'var(--vermelho)'; }
});
$('#listarModelos').addEventListener('click', async () => {
  salvarChaveAtual();
  const c = config();
  try { const l = await listarModelos(c.motor, c.chaves[c.motor] || $('#chave').value.trim()); $('#listaModelos').innerHTML = l.map((x) => `<option value="${esc(x)}">`).join(''); $('#resIA').textContent = `${l.length} modelos: clique no campo Modelo para escolher.`; $('#modelo').focus(); }
  catch (e) { $('#resIA').textContent = e.message; }
});
$('#testarAnki').addEventListener('click', async () => {
  $('#resAnki').textContent = 'Testando…';
  try { await anki('version'); const id = await idiomaAnki(); $('#resAnki').textContent = `✓ Anki conectado (${id === 'pt' ? 'em português' : 'em inglês'}).`; $('#resAnki').style.color = 'var(--verde)'; }
  catch (e) { $('#resAnki').textContent = '✗ ' + e.message; $('#resAnki').style.color = 'var(--vermelho)'; }
});
// planilha do Google (avançado)
function resPlanilha(t, ok) { $('#resPlanilha').textContent = t; $('#resPlanilha').style.color = ok === true ? 'var(--verde)' : ok === false ? 'var(--vermelho)' : ''; }
const salvarPlanilhaCampos = () => {
  try {
    const url = $('#urlPlanilha').value.trim(), token = $('#tokPlanilha').value.trim();
    salvarCfgPlanilha({ url, token }); garantirPersistencia();
    resPlanilha(url || token ? '✓ Salvo neste navegador.' : '', !!(url || token));
  }
  catch (e) { resPlanilha('✗ Não consegui salvar neste navegador: ' + e.message, false); }
};
$('#usarPlanilha').addEventListener('change', () => salvarCfgPlanilha({ usar: $('#usarPlanilha').checked }));
$('#urlPlanilha').addEventListener('input', salvarPlanilhaCampos);
$('#urlPlanilha').addEventListener('change', salvarPlanilhaCampos);
$('#tokPlanilha').addEventListener('input', salvarPlanilhaCampos);
$('#tokPlanilha').addEventListener('change', salvarPlanilhaCampos);
$('#testarPlanilha').addEventListener('click', async () => {
  salvarCfgPlanilha({ url: $('#urlPlanilha').value.trim(), token: $('#tokPlanilha').value.trim() }); resPlanilha('Testando…');
  try { await chamarPlanilha({ ping: true }); resPlanilha('✓ Planilha conectada.' + (cfgPlanilha().usar ? ' Os próximos erros vão para ela também.' : ' Marque a caixinha acima para mandar os erros para ela.'), true); }
  catch (e) { resPlanilha('✗ ' + e.message, false); }
});
$('#trazerPlanilha').addEventListener('click', async () => {
  resPlanilha('Lendo a planilha…');
  try { const r = await trazerDaPlanilha(); resPlanilha(`✓ ${plural(r.lidas, 'linha lida', 'linhas lidas')}; ${plural(r.novos, 'erro novo trazido', 'erros novos trazidos')} para este aparelho (só o resumo: data, disciplina, assunto, tipo e confiança).`, true); atualizarContadorRev(); }
  catch (e) { resPlanilha('✗ ' + e.message, false); }
});
$('#reenviarPlanilha').addEventListener('click', async () => {
  resPlanilha('Conferindo o que já está na planilha…');
  try {
    const r = await enviarSoNoAparelho();
    if (!r.lista) { resPlanilha(r.texto, true); return; }
    if (!r.enviar) {
      salvarErros(r.lista);
      resPlanilha(`Nada a enviar: ${r.ja === 1 ? 'o erro deste aparelho já estava' : `os ${r.ja} erros deste aparelho já estavam`} na planilha.`, true);
      mostrarConfig(); return;
    }
    let msg = `Enviar ${plural(r.enviar, 'erro', 'erros')} deste aparelho para a planilha?`;
    if (r.ja) msg += `\n\n${r.ja === 1 ? 'Outro já estava' : `Outros ${r.ja} já estavam`} na planilha e não ${r.ja === 1 ? 'vai' : 'vão'} de novo.`;
    msg += '\n\nAs linhas são acrescentadas no fim da aba Erros.';
    if (!confirm(msg)) { resPlanilha('Nada foi enviado.'); return; }
    salvarErros(r.lista); resPlanilha('Enviando…');
    const t = await sincronizarPlanilha(true);
    resPlanilha(t.trim() + (r.ja ? ` (${plural(r.ja, 'já estava lá', 'já estavam lá')})` : ''), !/guardad/.test(t)); mostrarConfig();
  } catch (e) { resPlanilha('✗ ' + e.message, false); }
});
$('#copiarCodigo').addEventListener('click', async () => {
  try { const r = await fetch('planilha/Code.gs', { cache: 'no-cache' }); await copiar(await r.text()); toast('Código copiado. Cole no Apps Script (Ctrl+V) e salve.'); }
  catch { toast('Não consegui copiar o código.'); }
});
$('#gerarToken').addEventListener('click', async () => {
  if ($('#tokPlanilha').value && !confirm('Já existe um token. Gerar outro? Você vai ter que trocar o TOKEN no Apps Script também.')) return;
  const t = gerarToken(); $('#tokPlanilha').value = t; salvarCfgPlanilha({ token: t }); await copiar(t); toast('Token gerado e copiado. Cole como valor da propriedade TOKEN no Apps Script.', 6000);
});
$('#copiarCors').addEventListener('click', async () => { await copiar($('#corsLinha').textContent); toast('Configuração copiada. No Anki: apague tudo da caixa, cole e clique em OK.', 6000); });
$$('[data-copiar]').forEach((b) => b.addEventListener('click', async () => { await copiar(b.dataset.copiar); toast('Copiado.'); }));
function mostrarInfoIA() {
  const c = config(); const m = MOTORES[c.motor]; const uso = Dados.ler('uso', {});
  $('#infoIA').textContent = !m ? '' : `IA: ${m.nome}` + (m.tipo !== 'site' ? ` · ${c.modelos[c.motor] || (c.motor === 'gemini' ? MODELOS_GEMINI[0] : m.padrao) || 'sem modelo'}` + (c.pesquisa ? ' · pesquisa ligada' : '') : '') + (uso.dia === hojeISO() ? ` · hoje: ${plural(uso.n, 'geração', 'gerações')}` : '');
  const opcoes = Object.entries(MOTORES).filter(([id, x]) => id === c.motor || x.tipo === 'site' || !!c.chaves[id]);
  const wrap = $('#wrapMotorRapido'); const sel = $('#motorRapido');
  if (opcoes.length > 1) {
    sel.innerHTML = opcoes.map(([id, x]) => `<option value="${id}" ${id === c.motor ? 'selected' : ''}>${esc(x.nome)}</option>`).join('');
    wrap.hidden = false;
  } else {
    wrap.hidden = true;
  }
  $('#avisoInicio').hidden = !!c.motor || !$('#boasVindas').hidden;
  if (c.motor) $('#boasVindas').hidden = true;
  atualizarAvisoImagem();
}
$('#motorRapido').addEventListener('change', () => {
  const c = config(); c.motor = $('#motorRapido').value; salvarConfig(c); mostrarInfoIA();
  if ($('#aba-config').classList.contains('ativa')) mostrarConfig();
});

// ---------- dados: exportar, cópia de segurança, importar ----------
const COLUNAS = [['data', 'Data'], ['disciplina', 'Disciplina'], ['assunto', 'Assunto'], ['banca', 'Banca'], ['enunciado', 'Enunciado'], ['tipo_erro', 'Tipo de erro'],
  ['resposta', 'Resposta'], ['confianca', 'Confiança'], ['virou_flashcard', 'Virou flashcard'], ['tag', 'Tag'], ['comentario', 'Comentário']];
function csvCampo(v) { return '"' + String(v ?? '').replace(/"/g, '""').replace(/\r?\n/g, ' ') + '"'; }
$('#expCsv').addEventListener('click', () => {
  const l = erros(); if (!l.length) { $('#resDados').textContent = 'Ainda não há erros gravados.'; return; }
  const linhas = [COLUNAS.map((c) => csvCampo(c[1])).join(';')].concat(l.map((e) => COLUNAS.map(([k]) => csvCampo(k === 'data' ? br(e.data) : e[k])).join(';')));
  baixar(`viracard-meus-erros-${hojeISO()}.csv`, '﻿' + linhas.join('\r\n'), 'text/csv;charset=utf-8');
  $('#resDados').textContent = `${plural(l.length, 'erro baixado', 'erros baixados')} (abre no Excel).`;
});
$('#expBackup').addEventListener('click', () => {
  const b = { app: 'estudo-erros', versao: VERSAO, exportado: new Date().toISOString(), erros: erros(), tax: Dados.ler('tax', []), fila: fila() };
  baixar(`viracard-copia-${hojeISO()}.json`, JSON.stringify(b), 'application/json');
  Dados.gravar('backup', { n: erros().length, data: hojeISO() }); avisoBackup();
  $('#resDados').textContent = 'Cópia de segurança baixada. Guarde-a (Drive, e-mail…) — a chave da IA não vai junto.';
});
function lerCsv(t) {
  const linhas = []; let campo = '', linha = [], aspas = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (aspas) { if (ch === '"') { if (t[i + 1] === '"') { campo += '"'; i++; } else aspas = false; } else campo += ch; }
    else if (ch === '"') aspas = true; else if (ch === ';') { linha.push(campo); campo = ''; }
    else if (ch === '\n') { linha.push(campo); linhas.push(linha); linha = []; campo = ''; } else if (ch !== '\r') campo += ch;
  }
  if (campo || linha.length) { linha.push(campo); linhas.push(linha); }
  return linhas;
}
$('#impBackup').addEventListener('change', async (ev) => {
  const arq = ev.target.files[0]; ev.target.value = ''; if (!arq) return;
  try {
    const t = (await arq.text()).replace(/^﻿/, ''); const atuais = erros(); let novos = [];
    const chave = (e) => [e.data, e.assunto, e.enunciado].join('|');
    const tem = new Set(atuais.map(chave));
    if (/^\s*\{/.test(t)) {
      const b = JSON.parse(t); if (!Array.isArray(b.erros)) throw new Error('não é uma cópia deste app');
      novos = b.erros.filter((e) => !tem.has(chave(e)));
      const tax = Dados.ler('tax', []); for (const x of b.tax || []) if (!tax.some((y) => y.tag === x.tag)) tax.push(x); Dados.gravar('tax', tax);
    } else {
      const ls = lerCsv(t); const cab = ls.shift().map((x) => x.trim());
      const idx = Object.fromEntries(COLUNAS.map(([k, n]) => [k, cab.indexOf(n)]));
      if (idx.assunto < 0) throw new Error('não reconheci as colunas (use o meus_erros.csv deste app)');
      for (const r of ls) {
        if (!r.some((x) => x.trim())) continue;
        const e = { id: idNovo() }; for (const [k] of COLUNAS) e[k] = idx[k] >= 0 ? (r[idx[k]] || '').trim() : '';
        e.data = lerDataBR(e.data); e.confianca = +e.confianca || 0; e.tag = normalizarTag(e.tag);
        if (!tem.has(chave(e))) { novos.push(e); tem.add(chave(e)); }
      }
    }
    salvarErros(atuais.concat(novos));
    $('#resDados').textContent = `${plural(novos.length, 'erro importado', 'erros importados')} (os repetidos foram ignorados).`; atualizarContadorRev();
  } catch (e) { $('#resDados').textContent = 'Não consegui importar: ' + e.message; }
});
$('#apagarTudo').addEventListener('click', async () => {
  if (!confirm('Apagar TODOS os erros, revisões e a configuração deste navegador? Não dá para desfazer.')) return;
  if (prompt('Para confirmar, digite APAGAR') !== 'APAGAR') return;
  await Dados.apagarTudo(); location.reload();
});

// ---------- painel: eventos ----------
$('#atualizarPainel').addEventListener('click', () => carregarPainel(true));
$$('#periodos button').forEach((b) => b.addEventListener('click', () => { periodo = +b.dataset.d; mostrarPainel(); }));
$('#revisarAgora').addEventListener('click', () => abrirRevisao(null));
$('#sairRev').addEventListener('click', fecharRevisao);
$('#revMostrar').addEventListener('click', mostrarRespostaRev);
$('#revAcertei').addEventListener('click', () => responderAtual(true));
$('#revErrei').addEventListener('click', () => responderAtual(false));
$('#revPular').addEventListener('click', () => responderAtual(null));

// ---------- início ----------
window.addEventListener('beforeunload', (e) => { if (st.resultado && !st.gravado) { e.preventDefault(); e.returnValue = ''; } });
window.addEventListener('pagehide', () => { if ($('#aba-config').classList.contains('ativa') && !$('#cfgChave').hidden) salvarChaveAtual(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && $('#aba-config').classList.contains('ativa') && !$('#cfgChave').hidden) salvarChaveAtual(); });
(function iniciar() {
  const c = config();
  if (Dados.ler('config', null)) { Espelho.gravarConfig(c); }
  $('#boasVindas').hidden = !!c.motor || erros().length > 0;
  mostrarInfoIA(); atualizarFila(); atualizarContadorRev(); avisoBackup(); carregarRegras().catch(() => {});
  restaurarConfigEspelho().then((res) => {
    if (!res?.config && !res?.erros) {
      if (!Dados.ler('config', null)) try { Dados.gravar('config', config()); } catch {}
      return;
    }
    const c2 = config();
    $('#boasVindas').hidden = !!c2.motor || erros().length > 0;
    mostrarInfoIA(); atualizarContadorRev(); avisoBackup();
    if ($('#aba-config').classList.contains('ativa')) mostrarConfig();
    if ($('#aba-erros').classList.contains('ativa')) mostrarErros();
    if ($('#aba-painel').classList.contains('ativa') && !$('#dash').hidden) mostrarPainel();
  }).catch(() => {});
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
let tRedim; window.addEventListener('resize', () => { clearTimeout(tRedim); tRedim = setTimeout(() => { if ($('#aba-painel').classList.contains('ativa') && !$('#dash').hidden) mostrarPainel(); }, 200); });
// aviso do iPhone/iPad: fora da tela de início, o Safari pode apagar os dados do site depois de uns 7 dias sem uso
(function avisoIos() {
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const instalado = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  $('#avisoIos').hidden = !ios || instalado || Dados.ler('avisoIosVisto', false);
  $('#fecharIos').addEventListener('click', () => { Dados.gravar('avisoIosVisto', true); $('#avisoIos').hidden = true; });
})();

// ---------- boas-vindas e exemplo pronto (primeira visita) ----------
const EXEMPLO = {
  enun: '(TRT – adaptada) Segundo a Constituição Federal, o servidor público estável só perderá o cargo:\nA) em virtude de sentença judicial, ainda que não transitada em julgado;\nB) mediante processo administrativo em que lhe seja assegurada ampla defesa;\nC) por decisão fundamentada da chefia imediata.\n\nMarquei A.',
  gab: 'B',
  resposta: JSON.stringify({ linha: { disciplina: 'Direito Constitucional', assunto: 'Servidores públicos - perda do cargo do estável', enunciado: 'Hipóteses em que o servidor estável perde o cargo (marcou A: sentença não transitada).', resposta: 'B — processo administrativo com ampla defesa', tag: 'const::servidores',
    comentario: 'CF, art. 41, §1º: o estável só perde o cargo por (I) sentença judicial TRANSITADA EM JULGADO, (II) processo administrativo com ampla defesa ou (III) avaliação periódica de desempenho, na forma de lei complementar. A banca tirou o "transitada em julgado" da alternativa A, e a C inventa uma hipótese (decisão da chefia) que não existe.' },
    cards: [{ tipo: 'Cloze', frente: 'O servidor estável só perde o cargo por sentença judicial {{c1::transitada em julgado}}.', verso: 'CF, art. 41, §1º, I' },
      { tipo: 'Cloze', frente: 'O servidor estável também perde o cargo por {{c1::processo administrativo}} em que lhe seja assegurada {{c2::ampla defesa}}.', verso: 'CF, art. 41, §1º, II' },
      { tipo: 'Cloze', frente: 'A terceira hipótese de perda do cargo do estável é a {{c1::avaliação periódica de desempenho}}, na forma de {{c2::lei complementar}}.', verso: 'CF, art. 41, §1º, III' },
      { tipo: 'Básico', frente: 'Sentença transitada × não transitada: qual faz o servidor estável perder o cargo?', verso: 'Só a transitada em julgado (CF, art. 41, §1º, I).' }], alerta: '' }),
};
function mostrarExemplo() {
  if (st.resultado && !st.gravado && !st.exemplo && !confirm('Há um resultado ainda não gravado. Trocar pelo exemplo?')) return;
  definirModo(false); limparQuestao();
  $('#enun').value = EXEMPLO.enun; $('#gab').value = EXEMPLO.gab;
  st.tipo = 'Desconhecimento'; st.conf = '4'; marcarChips('#chipsTipo', st.tipo); marcarChips('#chipsConf', st.conf); atualizarDicaTipo();
  mostrarGerado(EXEMPLO.resposta, { motor: 'exemplo', modelo: '' }, analisarResposta(EXEMPLO.resposta, 'Desconhecimento'));
  st.exemplo = true;
  mostrarStatus('Exemplo: à esquerda, o que você cola; à direita, o que a IA devolve para você conferir. Os cards vão para o Anki quando você grava. Gostou? Clique em "Começar" para escolher a IA.', 'info');
  $('#conferir').scrollIntoView({ behavior: 'smooth', block: 'start' });
}
$('#verExemplo').addEventListener('click', mostrarExemplo);
$('#comecar').addEventListener('click', () => { if (st.exemplo) limparQuestao(); irPara('config'); });

// ---------- lembrete de cópia de segurança (a cada 20 erros, se não usa a planilha) ----------
function avisoBackup() {
  const f = $('#faixaBackup'); const n = erros().length; const b = Dados.ler('backup', { n: 0 });
  if (planilhaConectada() || n - (b.n || 0) < 20) { f.hidden = true; return; }
  f.hidden = false;
  f.innerHTML = `<span><b>${n} erros guardados só neste navegador.</b> Se o navegador for limpo, eles somem. Baixe uma cópia de segurança e guarde no Drive ou no e-mail.</span>` +
    '<button class="primario" id="backupAgora">Baixar cópia agora</button><button class="link" id="backupDepois">depois</button>';
  $('#backupAgora').onclick = () => $('#expBackup').click();
  $('#backupDepois').onclick = () => { Dados.gravar('backup', Object.assign({}, b, { n: n - 10 })); f.hidden = true; };   // lembra de novo daqui a 10 erros
}
// link de contato (e-mail com assunto e dados básicos do aparelho já preenchidos, sem chaves)
(function contato() {
  const corpo = `Conte aqui o problema ou a ideia:\n\n\n---\nViraCard ${VERSAO} · ${navigator.userAgent}`;
  const href = `mailto:${CONTATO}?subject=${encodeURIComponent('ViraCard: problema ou sugestão')}&body=${encodeURIComponent(corpo)}`;
  ['#linkContato', '#linkContato2'].forEach((s) => { const a = $(s); if (a) a.href = href; });
})();
