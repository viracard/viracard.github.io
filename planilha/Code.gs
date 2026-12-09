/**
 * Endpoint da planilha de erros (aba "Erros").
 * Cole este arquivo em Extensões > Apps Script (dentro da planilha de erros).
 * Obrigatório: Configurações do projeto > Propriedades do script > TOKEN = (texto longo e aleatório).
 * Com o token, faz só duas coisas: acrescentar uma linha na aba Erros e ler um resumo para o Painel
 * (data, disciplina, assunto, tag, tipo de erro, confiança). Nunca altera nem apaga linhas.
 */
const ABA = 'Erros';
const TIPOS = ['Desconhecimento', 'Desatenção', 'Pegadinha da banca', 'Interpretação'];
// Prefixos do cabeçalho (sem acento, minúsculo) -> campo do JSON
const PREFIXOS = [
  ['data', 'data'], ['disciplina', 'disciplina'], ['assunto', 'assunto'], ['banca', 'banca'],
  ['enunciado', 'enunciado'], ['tipo de erro', 'tipo_erro'], ['resposta', 'resposta'],
  ['conceito', 'resposta'], ['confianca', 'confianca'], ['virou', 'virou_flashcard'],
  ['tag', 'tag'], ['comentario', 'comentario'], ['observ', 'comentario']
];
// Campos devolvidos ao Painel (sem enunciado nem comentário)
const CAMPOS_PAINEL = ['data', 'disciplina', 'assunto', 'tipo_erro', 'confianca', 'tag', 'virou_flashcard'];

function norm_(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\(.*?\)/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
}
function campoDe_(cabecalho) {
  const n = norm_(cabecalho);
  for (const [pre, campo] of PREFIXOS) if (n.indexOf(pre) === 0) return campo;
  return null;
}
function resposta_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function seguro_(v) {
  // evita que texto começando com = + @ vire fórmula
  const t = String(v === undefined || v === null ? '' : v);
  return /^[=+@]/.test(t) ? "'" + t : v === undefined || v === null ? '' : v;
}
// acha a linha de cabeçalho (primeiras 6 linhas) pela coluna "Tipo de erro"
function cabecalho_(sh) {
  const topo = sh.getRange(1, 1, 6, sh.getLastColumn()).getValues();
  for (let r = 0; r < topo.length; r++) {
    if (topo[r].some(c => campoDe_(c) === 'tipo_erro')) return { linha: r + 1, campos: topo[r].map(campoDe_) };
  }
  return null;
}

function doGet() {
  return resposta_({ ok: true, msg: 'ativo', versao: 3 });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const corpo = JSON.parse(e.postData.contents);
    const token = PropertiesService.getScriptProperties().getProperty('TOKEN');
    if (!token || corpo.token !== token) return resposta_({ ok: false, error: 'unauthorized' });
    // Teste de conexão do app: só confere o token, não grava nada.
    if (corpo.ping) return resposta_({ ok: true, ping: true });

    const sh = SpreadsheetApp.getActive().getSheetByName(ABA);
    if (!sh) return resposta_({ ok: false, error: 'aba nao encontrada: ' + ABA });
    const cab = cabecalho_(sh);
    if (!cab) return resposta_({ ok: false, error: 'cabecalho com "Tipo de erro" nao encontrado' });
    const campos = cab.campos, linhaCab = cab.linha;
    const colEnun = campos.indexOf('enunciado') + 1;
    if (colEnun === 0) return resposta_({ ok: false, error: 'coluna Enunciado nao encontrada' });

    // Painel do app: só lê um resumo das linhas preenchidas. Não grava nada.
    if (corpo.listar) {
      const ult = sh.getLastRow();
      if (ult <= linhaCab) return resposta_({ ok: true, linhas: [] });
      const vals = sh.getRange(linhaCab + 1, 1, ult - linhaCab, campos.length).getDisplayValues();
      const linhas = vals.filter(r => String(r[colEnun - 1]).trim() !== '').map(r => {
        const o = {};
        campos.forEach((c, i) => { if (c && CAMPOS_PAINEL.indexOf(c) >= 0 && !(c in o)) o[c] = r[i]; });
        return o;
      });
      return resposta_({ ok: true, linhas: linhas });
    }

    if (corpo.tipo_erro && TIPOS.indexOf(corpo.tipo_erro) === -1)
      return resposta_({ ok: false, error: 'tipo_erro invalido: use ' + TIPOS.join(' | ') });
    const conf = Number(corpo.confianca);
    if (corpo.confianca !== undefined && corpo.confianca !== '' && !(conf >= 1 && conf <= 5))
      return resposta_({ ok: false, error: 'confianca deve ser de 1 a 5' });
    if (!String(corpo.enunciado || '').trim())
      return resposta_({ ok: false, error: 'enunciado vazio' });

    // primeira linha livre = depois da última linha com Enunciado preenchido
    const maxLin = sh.getMaxRows();
    const colunaEnun = sh.getRange(1, colEnun, maxLin, 1).getValues();
    let ultima = linhaCab;
    for (let i = maxLin - 1; i >= linhaCab; i--) {
      if (String(colunaEnun[i][0]).trim() !== '') { ultima = i + 1; break; }
    }
    const alvo = ultima + 1;
    const linha = campos.map(c => (c ? seguro_(corpo[c]) : ''));
    sh.getRange(alvo, 1, 1, linha.length).setValues([linha]);
    return resposta_({ ok: true, row: alvo });
  } catch (err) {
    return resposta_({ ok: false, error: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}
