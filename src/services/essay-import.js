// Extrai texto de arquivos de redação: .txt, .docx (leitor ZIP próprio, sem dependências) e .pdf (pdf.js sob demanda).

const PDFJS = {
  script: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
  worker: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js',
};
export const MAX_FILE_BYTES = 8 * 1024 * 1024;

const decodeEntities = (s) => s
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&amp;/g, '&');

async function inflateRaw(bytes) {
  if (typeof DecompressionStream === 'undefined') throw new Error('Seu navegador não consegue abrir .docx. Cole o texto ou use um navegador mais recente.');
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Lê uma entrada de um ZIP pelo nome (via diretório central). */
export async function readZipEntry(buf, wanted) {
  const u8 = new Uint8Array(buf);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('Arquivo .docx inválido (ZIP não reconhecido).');
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  for (let n = 0; n < count; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true);
    const elen = dv.getUint16(p + 30, true);
    const clen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nlen));
    if (name === wanted) {
      const lnlen = dv.getUint16(local + 26, true);
      const lelen = dv.getUint16(local + 28, true);
      const data = u8.subarray(local + 30 + lnlen + lelen, local + 30 + lnlen + lelen + csize);
      if (method === 0) return data;
      if (method === 8) return inflateRaw(data);
      throw new Error('Compressão de .docx não suportada.');
    }
    p += 46 + nlen + elen + clen;
  }
  return null;
}

/** Texto de um .docx: parágrafos separados por quebra de linha. */
export async function extractDocxText(buf) {
  const xml = await readZipEntry(buf, 'word/document.xml');
  if (!xml) throw new Error('Não encontrei o texto dentro do .docx.');
  const s = new TextDecoder('utf-8').decode(xml);
  const text = s
    .replace(/<w:tab\s*\/>/g, '\t').replace(/<w:(br|cr)\b[^>]*\/>/g, '\n')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<[^>]+>/g, '');
  return decodeEntities(text).replace(/\n{3,}/g, '\n\n').trim();
}

let pdfLoading = null;
function loadPdfJs() {
  if (globalThis.pdfjsLib) return Promise.resolve(globalThis.pdfjsLib);
  pdfLoading ||= new Promise((resolve, reject) => {
    const el = document.createElement('script');
    el.src = PDFJS.script;
    el.onload = () => { globalThis.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS.worker; resolve(globalThis.pdfjsLib); };
    el.onerror = () => { pdfLoading = null; reject(new Error('Não consegui carregar o leitor de PDF (sem internet?). Cole o texto ou envie um .docx.')); };
    document.head.append(el);
  });
  return pdfLoading;
}

export async function extractPdfText(buf) {
  const pdfjs = await loadPdfJs();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
  const pages = [];
  for (let i = 1; i <= Math.min(doc.numPages, 12); i++) {
    const content = await (await doc.getPage(i)).getTextContent();
    let line = '';
    let lastY = null;
    const lines = [];
    for (const it of content.items) {
      const y = it.transform?.[5];
      if (lastY !== null && Math.abs(y - lastY) > 2) { lines.push(line); line = ''; }
      line += it.str + (it.hasEOL ? '\n' : '');
      lastY = y;
    }
    lines.push(line);
    pages.push(lines.join('\n'));
  }
  return pages.join('\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** Ponto de entrada: recebe um File e devolve o texto. */
export async function extractEssayText(file) {
  if (file.size > MAX_FILE_BYTES) throw new Error('Arquivo grande demais (máximo 8 MB).');
  const name = file.name.toLowerCase();
  const buf = await file.arrayBuffer();
  let text;
  if (name.endsWith('.txt')) text = new TextDecoder('utf-8').decode(buf);
  else if (name.endsWith('.docx')) text = await extractDocxText(buf);
  else if (name.endsWith('.pdf')) text = await extractPdfText(buf);
  else if (name.endsWith('.doc')) throw new Error('O formato .doc antigo não é suportado. Salve como .docx ou PDF.');
  else throw new Error('Formato não suportado. Envie .docx, .pdf ou .txt.');
  if (!text || text.replace(/\s/g, '').length < 20) throw new Error('Não encontrei texto no arquivo (PDF escaneado/imagem?). Cole o texto manualmente.');
  return text;
}
