'use strict';
// ===== motores de IA (chamados direto do navegador, com a chave da própria pessoa) =====
const MOTORES = {
  groq: { nome: 'Groq', desc: 'recomendado: grátis, rápido e com cota boa (para prints da questão, use o Gemini)', tipo: 'openai', url: 'https://api.groq.com/openai/v1', padrao: 'openai/gpt-oss-120b',
    passos: ['Abra <a href="https://console.groq.com/keys" target="_blank" rel="noopener">console.groq.com/keys</a> e entre (dá para usar a conta Google).',
      'Clique em <b>Create API Key</b> e copie a chave.', 'Cole aqui embaixo e clique em <b>Testar</b>.'] },
  gemini: { nome: 'Gemini, do Google', desc: 'grátis e lê prints da questão, mas a cota grátis acaba rápido', tipo: 'gemini', chaveUrl: 'https://aistudio.google.com/apikey',
    passos: ['Clique em <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">abrir o site do Google AI Studio</a> e entre com sua conta Google.',
      'Clique em <b>Create API key</b> (Criar chave de API) e copie a chave.', 'Cole aqui embaixo e clique em <b>Testar</b>.'] },
  openrouter: { nome: 'OpenRouter', desc: 'vários modelos, alguns grátis (terminam em ":free")', tipo: 'openai', url: 'https://openrouter.ai/api/v1', padrao: '',
    passos: ['Abra <a href="https://openrouter.ai/keys" target="_blank" rel="noopener">openrouter.ai/keys</a> e crie uma conta.', 'Crie uma chave e copie.',
      'Cole aqui, clique em <b>Opções avançadas › listar modelos</b> e escolha um terminado em ":free".'] },
  site: { nome: 'Sem chave: copiar e colar', desc: 'usa o site de uma IA que você já usa (ChatGPT, Gemini…); dá um pouco mais de trabalho', tipo: 'site' },
};
const MODELOS_GEMINI = ['gemini-flash-latest', 'gemini-3.5-flash-lite'];
let REGRAS = '';
async function carregarRegras() {
  if (REGRAS) return REGRAS;
  const r = await fetch('regras_ia.md', { cache: 'no-cache' });
  if (!r.ok) throw new Error('Não consegui carregar as regras da IA (regras_ia.md).');
  REGRAS = await r.text(); return REGRAS;
}

function montarPedido(ctx, paraSite) {
  const c = config(); let p = c.area && c.area.trim() ? `ÁREA / CONCURSO DE FOCO DO ALUNO: ${c.area.trim()}\n\n` : '';
  if (ctx.modoAssunto) {
    const enun = ctx.enun || '(o assunto está na imagem anexada)';
    const dest = ctx.gab || '(nada específico: cubra os pontos que mais caem em prova)';
    p += `MODO: FLASHCARDS DE UM ASSUNTO (não é uma questão errada).\n\nASSUNTO / TEXTO PARA ESTUDAR:\n${enun}\n\nO QUE DESTACAR:\n${dest}\n\nOBRIGATÓRIO: o campo "cards" deve trazer de 4 a 10 flashcards sobre esse assunto (nunca vazio). Em "linha", preencha disciplina, assunto e tag.`;
  } else {
    const gab = ctx.gab || '(não informado: marque a resposta como "(não confirmada)")';
    p += `ENUNCIADO:\n${ctx.enun || '(o enunciado está na imagem anexada)'}\n\nGABARITO / RESPOSTA CORRETA:\n${gab}\n\nTipo de erro: ${ctx.tipo}\nConfiança: ${ctx.conf}\nBanca/fonte: ${ctx.banca || 'QConcursos'}`;
  }
  p += '\n\nTAXONOMIA JÁ EXISTENTE (disciplina | assunto principal | tag). Se o tema for o mesmo, use EXATAMENTE estes textos; crie novo só se nenhum servir:\n' + textoTaxonomia();
  if (ctx.imagem) p += '\n\nHá uma IMAGEM da questão anexada (print do enunciado, figura ou tabela): leia-a com atenção.';
  if (paraSite || c.pesquisa) p += '\n\nAntes de responder, pesquise na internet para confirmar artigos, súmulas e a redação atual da lei. Responda só com o JSON.';
  return p;
}

function erroHttp(cod, texto, nome) {
  if (cod === 503 || cod === 500 || cod === 502) return `O ${nome} está sobrecarregado agora. Tente em alguns minutos ou troque a IA na Configuração.`;
  if (cod === 429) return `O ${nome} atingiu o limite (por minuto ou do dia). Espere um pouco ou troque a IA na Configuração.`;
  if ([400, 401, 403].includes(cod)) return `O ${nome} recusou o pedido (${cod}). Confira a chave na Configuração.\n${String(texto).slice(0, 400)}`;
  if (cod === 404) return `O ${nome} não encontrou o modelo. Na Configuração, use "listar modelos".\n${String(texto).slice(0, 300)}`;
  if (cod === 0) return `Sem conexão com o ${nome}. Confira a internet.`;
  return `Erro do ${nome} (${cod}): ${String(texto).slice(0, 400)}`;
}
async function http(url, opcoes) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 150000);
  try { const r = await fetch(url, Object.assign({ signal: ctl.signal }, opcoes)); return { ok: r.ok, codigo: r.status, texto: await r.text() }; }
  catch (e) { return { ok: false, codigo: 0, texto: e.name === 'AbortError' ? 'demorou demais' : e.message }; }
  finally { clearTimeout(t); }
}
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function chamarGemini(c, pedido, img, aviso) {
  const chave = c.chaves.gemini; if (!chave) throw new Error('Falta a chave do Gemini (aba Configuração).');
  const partes = [{ text: pedido }]; if (img) partes.push({ inline_data: { mime_type: img.mime, data: img.base64 } });
  const corpo = { systemInstruction: { parts: [{ text: await carregarRegras() }] }, contents: [{ role: 'user', parts: partes }], generationConfig: { temperature: 0.3 } };
  if (c.pesquisa) corpo.tools = [{ google_search: {} }]; else corpo.generationConfig.responseMimeType = 'application/json';
  const modelos = [...new Set([c.modelos.gemini, ...MODELOS_GEMINI].filter(Boolean))];
  let r, m;
  for (m of modelos) {
    for (let t = 1; t <= 2; t++) {
      aviso(`Gerando com Gemini (${m}), tentativa ${t}…`);
      r = await http(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': chave }, body: JSON.stringify(corpo) });
      if (r.ok || ![500, 503].includes(r.codigo)) break;
      await esperar(4000);
    }
    if (r.ok || ![0, 500, 503, 429, 404].includes(r.codigo)) break;
  }
  if (!r.ok) throw new Error(erroHttp(r.codigo, r.texto, 'Gemini'));
  const res = JSON.parse(r.texto); const p = res.candidates?.[0]?.content?.parts;
  if (!p) throw new Error(`O Gemini não devolveu texto (motivo: ${res.candidates?.[0]?.finishReason || res.promptFeedback?.blockReason || '?'}).`);
  return { texto: p.map((x) => x.text || '').join(''), modelo: m };
}
async function chamarOpenAI(c, pedido, img, aviso, motorId) {
  const id = motorId || c.motor;
  const mo = MOTORES[id]; const chave = c.chaves[id];
  if (!chave) throw new Error(`Falta a chave do ${mo.nome} (aba Configuração).`);
  let modelo = c.modelos[id] || mo.padrao;
  if (!modelo) throw new Error(`Escolha o modelo do ${mo.nome} na Configuração (Opções avançadas › listar modelos).`);
  if (c.pesquisa && id === 'openrouter' && !/:online$/.test(modelo)) modelo += ':online';
  const conteudo = img ? [{ type: 'text', text: pedido }, { type: 'image_url', image_url: { url: `data:${img.mime};base64,${img.base64}` } }] : pedido;
  const corpo = { model: modelo, temperature: 0.3, messages: [{ role: 'system', content: await carregarRegras() }, { role: 'user', content: conteudo }] };
  let r;
  for (let t = 1; t <= 2; t++) {
    aviso(`Gerando com ${mo.nome} (${modelo}), tentativa ${t}…`);
    r = await http(`${mo.url}/chat/completions`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + chave }, body: JSON.stringify(corpo) });
    if (r.ok || ![500, 502, 503].includes(r.codigo)) break;
    await esperar(4000);
  }
  if (!r.ok) {
    let e = erroHttp(r.codigo, r.texto, mo.nome);
    if (img && [400, 404, 422].includes(r.codigo)) e = 'Talvez este modelo não leia imagens: remova a imagem ou use o Gemini.\n' + e;
    throw new Error(e);
  }
  const txt = JSON.parse(r.texto).choices?.[0]?.message?.content;
  if (!txt) throw new Error(`O ${mo.nome} não devolveu texto.`);
  return { texto: String(txt), modelo };
}
async function chamarIA(pedido, img, aviso, motorOverride) {
  const c = config();
  const motor = motorOverride || c.motor;
  const r = MOTORES[motor]?.tipo === 'gemini' ? await chamarGemini(c, pedido, img, aviso) : await chamarOpenAI(c, pedido, img, aviso, motor);
  const uso = Dados.ler('uso', {}); const h = hojeISO(); if (uso.dia !== h) { uso.dia = h; uso.n = 0; } uso.n++; Dados.gravar('uso', uso);
  return r;
}
async function listarModelos(motor, chave) {
  if (!chave) throw new Error('Cole a chave primeiro.');
  if (motor === 'gemini') {
    const r = await http('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': chave } });
    if (!r.ok) throw new Error(erroHttp(r.codigo, r.texto, 'Gemini'));
    return JSON.parse(r.texto).models.filter((m) => (m.supportedGenerationMethods || []).includes('generateContent') &&
      !/image|tts|audio|live|embed|vision|robotics|computer|lyria|research|transcribe|banana/.test(m.name)).map((m) => m.name.replace(/^models\//, ''));
  }
  const mo = MOTORES[motor]; const r = await http(`${mo.url}/models`, { headers: { Authorization: 'Bearer ' + chave } });
  if (!r.ok) throw new Error(erroHttp(r.codigo, r.texto, mo.nome));
  const l = (JSON.parse(r.texto).data || []).map((m) => m.id);
  if (motor === 'openrouter') { const livres = l.filter((x) => /:free$/.test(x)); if (livres.length) return livres; }
  return l;
}
