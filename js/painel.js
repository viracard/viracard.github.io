'use strict';
// ===== Painel de desempenho e revisão espaçada (7, 21 e 60 dias) =====
const INTERVALOS = [7, 21, 60];
const CORES_TIPO = { 'Desconhecimento': '#257de0', 'Desatenção': '#f47230', 'Pegadinha da banca': '#00b894', 'Interpretação': '#f2a600' };
const CORES_ESTADO = { consolidado: '#008a17', revisando: '#257de0', persistente: '#ec4647', aguardando: '#c4c9d2' };
let periodo = 30;

function estadoRevisao(e) {
  const r = e.rev; if (!r) return 'aguardando';
  if (r.seq >= INTERVALOS.length) return 'consolidado';
  return r.ultimo === 'errei' ? 'persistente' : 'revisando';
}
function proximaRevisao(e) { return e.rev?.proxima || somarDias(e.data || hojeISO(), INTERVALOS[0]); }
function montarFila(tag) {
  const h = hojeISO();
  let f = erros().filter((e) => tag ? (normalizarTag(e.tag) === tag && e.data && e.data < h) : (estadoRevisao(e) !== 'consolidado' && proximaRevisao(e) <= h));
  return f.sort((a, b) => ((estadoRevisao(a) === 'persistente' ? 0 : 1) - (estadoRevisao(b) === 'persistente' ? 0 : 1))
    || ((+b.confianca || 0) - (+a.confianca || 0)) || proximaRevisao(a).localeCompare(proximaRevisao(b)));
}
function responderRevisao(id, acertou) {
  const l = erros(); const e = l.find((x) => x.id === id); if (!e) return;
  const r = e.rev || { seq: 0, acertos: 0, erros: 0 };
  if (acertou) { r.seq++; r.acertos++; } else { r.seq = 0; r.erros++; }
  const h = hojeISO(); r.ultimo = acertou ? 'acertei' : 'errei'; r.ultima = h;
  r.proxima = somarDias(h, r.seq < INTERVALOS.length ? INTERVALOS[r.seq] : 180);
  e.rev = r; salvarErros(l);
}
function atualizarContadorRev() {
  const n = montarFila().length; const b = $('#contRev'); b.textContent = n; b.hidden = !n;
  $('#tRev').textContent = n; $('#revisarAgora').disabled = !n;
  if (n) $('#tRevCap').textContent = 'Para revisar hoje';
  else {
    const prox = erros().filter((e) => estadoRevisao(e) !== 'consolidado').map(proximaRevisao).sort()[0];
    $('#tRevCap').textContent = prox ? `Nada para hoje · próxima: ${brCurto(prox)}` : 'Nada para revisar ainda';
  }
}

// ---------- gráficos (SVG) ----------
function rosca(itens, centro, sub) {
  const total = itens.reduce((s, i) => s + i.n, 0); const R = 70, W = 22, C = 2 * Math.PI * R;
  let arcos = `<circle cx="90" cy="90" r="${R}" fill="none" stroke="#e9edf3" stroke-width="${W}"/>`; let ac = 0;
  if (total) for (const i of itens) {
    if (!i.n) continue; const len = (i.n / total) * C; const gap = itens.filter((x) => x.n).length > 1 ? 2 : 0;
    arcos += `<circle cx="90" cy="90" r="${R}" fill="none" stroke="${i.cor}" stroke-width="${W}" stroke-dasharray="${Math.max(0, len - gap)} ${C}" stroke-dashoffset="${-ac}" transform="rotate(-90 90 90)"><title>${esc(i.nome)}: ${i.n}</title></circle>`;
    ac += len;
  }
  const leg = itens.map((i) => `<span><i style="background:${i.cor}"></i>${esc(i.nome)} <b>${i.n}</b></span>`).join('');
  return `<svg viewBox="0 0 180 180" width="180" height="180" style="display:block;margin:0 auto">${arcos}
    <text x="90" y="92" text-anchor="middle" font-size="26" font-weight="600" fill="#1f2937">${esc(centro)}</text>
    <text x="90" y="114" text-anchor="middle" font-size="11" fill="#6b7280">${esc(sub)}</text></svg><div class="legenda">${leg}</div>`;
}
function serieHistorico(lista, dias) {
  const h = hojeISO(); let ini;
  const datas = lista.map((e) => e.data).filter(Boolean).sort();
  if (dias) ini = somarDias(h, -(Math.max(dias, 7) - 1)); else ini = datas[0] || h;
  const total = diasEntre(ini, h) + 1;
  const unid = total <= 31 ? 'dia' : total <= 200 ? 'semana' : 'mês';
  const grupos = new Map();
  const chave = (iso) => unid === 'dia' ? iso : unid === 'semana' ? somarDias(ini, Math.floor(diasEntre(ini, iso) / 7) * 7) : iso.slice(0, 7);
  for (let d = ini; d <= h; d = somarDias(d, 1)) { const k = chave(d); if (!grupos.has(k)) grupos.set(k, 0); }
  for (const e of lista) if (e.data && e.data >= ini) { const k = chave(e.data); grupos.set(k, (grupos.get(k) || 0) + 1); }
  const rot = [...grupos.keys()].map((k) => unid === 'mês' ? k.slice(5, 7) + '/' + k.slice(2, 4) : brCurto(k));
  return { unid, valores: [...grupos.values()], rotulos: rot };
}
function area(s, largura) {
  const W = Math.max(280, Math.round(largura || 640)), H = 220, E = 34, B = 26, n = s.valores.length; const max = Math.max(1, ...s.valores);
  const passo = max <= 5 ? 1 : max <= 10 ? 2 : max <= 25 ? 5 : max <= 50 ? 10 : Math.ceil(max / 50) * 10; const topo = Math.ceil(max / passo) * passo;
  const x = (i) => E + (n <= 1 ? (W - E - 10) / 2 : (i * (W - E - 10)) / (n - 1)); const y = (v) => H - B - (v / topo) * (H - B - 12);
  let g = ''; for (let v = 0; v <= topo; v += passo) g += `<line x1="${E}" x2="${W - 6}" y1="${y(v)}" y2="${y(v)}" stroke="#eef0f3"/><text x="${E - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="#6b7280">${v}</text>`;
  const pts = s.valores.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  const cada = Math.ceil(n / 9); let rot = '';
  s.rotulos.forEach((r, i) => { if (i % cada === 0 || i === n - 1) rot += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle" font-size="11" fill="#6b7280">${r}</text>`; });
  const pontos = s.valores.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="${n > 40 ? 2 : 3}" fill="#257de0"><title>${s.rotulos[i]}: ${v}</title></circle>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="height:220px;display:block">${g}
    <polygon points="${x(0)},${y(0)} ${pts} ${x(n - 1)},${y(0)}" fill="#257de0" fill-opacity=".12"/>
    <polyline points="${pts}" fill="none" stroke="#257de0" stroke-width="2"/>${pontos}${rot}</svg>`;
}

// ---------- painel ----------
function mostrarPainel() {
  const h = hojeISO(); const todos = fontePainel();
  const lista = todos.filter((e) => !periodo || (e.data && diasEntre(e.data, h) < periodo));
  const nomePer = periodo === 1 ? 'hoje' : periodo === 0 ? 'desde o começo' : `nos últimos ${periodo} dias`;
  $('#olaPainel').textContent = `Veja como está o seu desempenho ${nomePer}`;
  $$('#periodos button').forEach((b) => b.classList.toggle('sel', +b.dataset.d === periodo));
  const total = lista.length; const desc = lista.filter((e) => e.tipo_erro === 'Desconhecimento').length;
  const confs = lista.map((e) => +e.confianca).filter((n) => n > 0);
  $('#tTotal').textContent = total; $('#tDesc').textContent = desc;
  $('#tDescCap').textContent = total ? `Por desconhecimento (${Math.round((100 * desc) / total)}%)` : 'Por desconhecimento';
  $('#tConf').textContent = confs.length ? (confs.reduce((a, b) => a + b, 0) / confs.length).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '–';
  atualizarContadorRev();

  const q = { consolidado: 0, revisando: 0, persistente: 0, aguardando: 0 }; for (const e of lista) q[estadoRevisao(e)]++;
  const rev = q.consolidado + q.revisando + q.persistente;
  $('#gAprend').innerHTML = rosca([{ nome: 'Consolidados', n: q.consolidado, cor: CORES_ESTADO.consolidado }, { nome: 'Acertando', n: q.revisando, cor: CORES_ESTADO.revisando },
    { nome: 'Errou de novo', n: q.persistente, cor: CORES_ESTADO.persistente }, { nome: 'Aguardando', n: q.aguardando, cor: CORES_ESTADO.aguardando }],
  rev ? Math.round((100 * (q.consolidado + q.revisando)) / rev) + '%' : total ? '–' : '', rev ? 'acertou na última revisão' : total ? 'nenhum revisado ainda' : 'sem erros no período');
  const itT = Object.keys(CORES_TIPO).map((k) => ({ nome: k === 'Pegadinha da banca' ? 'Pegadinha' : k, n: lista.filter((e) => e.tipo_erro === k).length, cor: CORES_TIPO[k] }));
  $('#gTipos').innerHTML = rosca(itT, total ? String(total) : '', total ? (total === 1 ? 'erro' : 'erros') : 'sem erros no período');
  const se = serieHistorico(lista, periodo); $('#tHist').textContent = `Erros registrados por ${se.unid}`; $('#gHist').innerHTML = area(se, $('#gHist').clientWidth);

  const tx = $('#txtPainel');
  if (!total) { tx.innerHTML = `<h3>Nenhum erro registrado ${nomePer}</h3><p class="dica">Escolha um período maior ou grave questões pela aba Questão.</p>`; return; }
  let out = '';
  const semData = todos.filter((e) => !e.data).length;
  if (periodo && semData) out += `<p class="dica" style="color:var(--ambar)">${semData} erro(s) sem data só aparecem em "Sempre".</p>`;
  // revisar primeiro
  const grupos = {}; for (const e of lista) { const k = e.tag || separarAssunto(e.assunto).principal; if (!k) continue; (grupos[k] ||= []).push(e); }
  const g = Object.values(grupos).map((l) => { const rec = l.slice().sort((a, b) => (b.data || '').localeCompare(a.data || ''))[0];
    const sete = l.filter((e) => e.data && diasEntre(e.data, h) <= 7).length;
    return { nome: separarAssunto(rec.assunto).principal || '(sem assunto)', disc: rec.disciplina || 'sem disciplina', n: l.length, ult: rec.data, pontos: l.length + sete }; })
    .sort((a, b) => b.pontos - a.pontos || (b.ult || '').localeCompare(a.ult || '')).slice(0, 5);
  out += '<h3>Revisar primeiro</h3><p class="dica">Assuntos com mais erros, pesando mais os da última semana.</p>';
  g.forEach((x, i) => { const dd = x.ult ? diasEntre(x.ult, h) : null;
    const quando = dd == null ? '' : dd <= 0 ? ', último hoje' : dd === 1 ? ', último ontem' : `, último há ${dd} dias`;
    out += `<p>${i + 1}. <b>${esc(x.nome)}</b> (${esc(x.disc)}) — ${plural(x.n, 'erro', 'erros')}${quando}</p>`; });
  const pers = {}; for (const e of lista) if (estadoRevisao(e) === 'persistente') { const k = separarAssunto(e.assunto).principal; pers[k] = (pers[k] || 0) + 1; }
  const pl = Object.entries(pers).sort((a, b) => b[1] - a[1]).slice(0, 5);
  if (pl.length) out += `<p style="color:var(--laranja)">Você errou de novo nas revisões de: ${pl.map(([k, n]) => `${esc(k)} (${n})`).join(', ')}</p>`;
  // confiança alta
  const altos = lista.filter((e) => +e.confianca >= 4).sort((a, b) => (b.data || '').localeCompare(a.data || ''));
  out += '<h3>Errei tendo certeza (confiança 4 ou 5)</h3>';
  if (!altos.length) out += '<p class="dica">Nenhum neste período.</p>';
  else {
    out += `<p>${altos.length} de ${total} erros (${Math.round((100 * altos.length) / total)}%). Você achava que sabia: são as ideias erradas mais perigosas na prova. Revise estes antes dos outros.</p>`;
    for (const a of altos.slice(0, 10)) out += `<p><span class="dica">${brCurto(a.data)}</span> &nbsp;<b>${esc(a.assunto || '(sem assunto)')}</b> <span class="dica">(${esc(a.disciplina)}; ${esc(String(a.tipo_erro).toLowerCase())}; confiança ${a.confianca})</span>${a.resposta ? `<br><span class="dica" style="margin-left:46px">Resposta certa: ${esc(a.resposta)}</span>` : ''}</p>`;
    if (altos.length > 10) out += `<p class="dica">… e mais ${altos.length - 10}. Baixe seus erros em Excel (Configuração) para ver todos.</p>`;
  }
  // mapa de reincidência
  out += '<h3>Mapa de reincidência</h3><p class="dica">Onde os erros se repetem, por disciplina e assunto.</p>';
  const disc = {}; for (const e of lista) { const d = e.disciplina || '(sem disciplina)'; const a = separarAssunto(e.assunto).principal || '(sem assunto)'; const k = chaveAssunto(a);
    disc[d] ||= { n: 0, ass: {} }; disc[d].n++; disc[d].ass[k] ||= { nome: a, n: 0 }; disc[d].ass[k].n++; }
  const maxA = Math.max(1, ...Object.values(disc).flatMap((d) => Object.values(d.ass).map((a) => a.n)));
  for (const [nome, d] of Object.entries(disc).sort((a, b) => b[1].n - a[1].n)) {
    out += `<p><b>${esc(nome)}</b> <span class="dica">— ${plural(d.n, 'erro', 'erros')}</span></p>`;
    for (const a of Object.values(d.ass).sort((x, y) => y.n - x.n)) out += `<div class="barra"><span>${esc(a.nome)}</span><div><i style="width:${(100 * a.n) / maxA}%"></i></div><span>${a.n}</span></div>`;
  }
  tx.innerHTML = out;
}

// ---------- revisão ----------
let filaRev = [], posRev = 0, tituloRev = '';
function abrirRevisao(tag) {
  filaRev = montarFila(tag); posRev = 0; tituloRev = tag ? `Revisão rápida: ${tag}` : 'Revisão de hoje';
  $('#dash').hidden = true; $('#revisao').hidden = false; irPara('painel', true); mostrarRevisao(); window.scrollTo(0, 0);
}
function fecharRevisao() { $('#revisao').hidden = true; $('#dash').hidden = false; mostrarPainel(); }
function mostrarRevisao() {
  $('#revTitulo').textContent = tituloRev;
  const fim = posRev >= filaRev.length; ['#revMostrar', '#revPular'].forEach((s) => ($(s).hidden = fim)); $('#revAcertei').hidden = $('#revErrei').hidden = true;
  if (fim) {
    $('#revInfo').textContent = '';
    $('#revCorpo').innerHTML = filaRev.length ? '<b>Pronto! Revisão concluída.</b>\nOs próximos aparecem aqui no dia certo.' : '<b>Nada para revisar agora.</b>\nCada erro volta 7 dias depois de gravado.';
    atualizarContadorRev(); return;
  }
  const e = filaRev[posRev]; const est = estadoRevisao(e);
  $('#revInfo').textContent = `${posRev + 1} de ${filaRev.length} · ${e.disciplina} › ${e.assunto} · errado em ${br(e.data)}` + (est === 'persistente' ? ' · você errou na última revisão' : '');
  $('#revCorpo').innerHTML = `<div>${esc(e.enunciadoCompleto || e.enunciado || (`Assunto: ${e.assunto}
(veio da planilha, sem o enunciado: lembre do que caiu sobre este assunto)`))}</div>`;
}
function mostrarRespostaRev() {
  const e = filaRev[posRev]; if (!e) return;
  $('#revCorpo').insertAdjacentHTML('beforeend', `<div class="resp"><b>Resposta:</b> ${esc(e.resposta)}\n\n<span class="dica">${esc(e.comentario)}</span></div>`);
  $('#revMostrar').hidden = true; $('#revAcertei').hidden = $('#revErrei').hidden = false;
}
function responderAtual(acertou) { const e = filaRev[posRev]; if (e && acertou != null) responderRevisao(e.id, acertou); posRev++; mostrarRevisao(); }
