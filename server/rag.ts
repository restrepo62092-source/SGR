import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';

export interface RagChunk {
  id: string;
  doc: string;
  file: string;
  article: string | null;
  page: number;
  text: string;
  normative_version: string;
  pending_2025: boolean;
  is_draft_warning: boolean;
  embedding?: number[];
  tokens: string[];
}

export interface RagCitation {
  chunkId: string;
  doc: string;
  file: string;
  article: string | null;
  page: number;
  verbatim_quote: string;
  score: number;
  pending_2025: boolean;
  is_draft_warning: boolean;
}

export interface RagSearchResult {
  citations: RagCitation[];
  retrievalMode: 'HYBRID_EMBEDDING' | 'LEXICAL_FALLBACK';
  indexedDocs: number;
  indexedChunks: number;
  normativeVersion: string;
  indexedAt: string;
  warnings: string[];
}

interface RagIndexState {
  chunks: RagChunk[];
  idf: Map<string, number>;
  avgDocLen: number;
  indexedDocs: number;
  normativeVersion: string;
  indexedAt: string;
  embeddingAvailable: boolean;
  warnings: string[];
}

const CORPUS_DIR = path.resolve(process.cwd(), 'public/assets/aistudio');
const RULES_PATH = path.resolve(process.cwd(), 'docs/reglas_sgr.md');
const CACHE_PATH = path.resolve(process.cwd(), 'data/rag-index.json');

interface DocSpec {
  file: string;
  doc: string;
  maxPages: number;
  startPage?: number;
  isDraftWarning?: boolean;
  pending2025?: boolean;
}

const DOC_SPECS: DocSpec[] = [
  {
    file: 'Decreto_1821_de_2020_f4221efe.pdf',
    doc: 'Decreto 1821 de 2020 (DUR SGR)',
    maxPages: 75,
  },
  {
    file: 'Ley_2056_de_2020_498744c7.pdf',
    doc: 'Ley 2056 de 2020 (SGR)',
    maxPages: 60,
  },
  {
    file: 'acuerdo-unico-comision-rectora-2025-07-15_da86753f.pdf',
    doc: 'Acuerdo Único Comisión Rectora (2025-07-15)',
    maxPages: 80,
    pending2025: true,
  },
  {
    file: 'Decreto_1082_de_2015_Sector_Administrativo_de_Planeaci_n_Nacional_4778e199.pdf',
    doc: 'Decreto 1082 de 2015 (DUR Planeación)',
    maxPages: 90,
    startPage: 1,
  },
  {
    file: 'Ley_80_de_1993_a175990e.pdf',
    doc: 'Ley 80 de 1993 (Estatuto Contractual)',
    maxPages: 35,
  },
  {
    file: 'Ley_1150_de_2007_f1c72ef8.pdf',
    doc: 'Ley 1150 de 2007',
    maxPages: 25,
  },
  {
    file: 'Decreto_111_de_1996_9be4dac1.pdf',
    doc: 'Decreto 111 de 1996 (EOP)',
    maxPages: 45,
  },
  {
    file: 'cce-gco-ma-03_manual_de_supervision_e_interventoria_v1_28112024_2_1-1_6b8558d7.pdf',
    doc: 'Manual Supervisión e Interventoría CCE (2024)',
    maxPages: 55,
  },
  {
    file: 'GESTION_DEL_VALOR_GANADO_EVM_Gestion_del_3e2ab6b8.pdf',
    doc: 'Gestión del Valor Ganado (EVM)',
    maxPages: 10,
  },
  {
    file: 'Guia_del_PMBOK_sexta_edicion_espanol_f9f2f570.pdf',
    doc: 'Guía PMBOK 6.ª edición (Sección Costos/EVM)',
    startPage: 267,
    maxPages: 40,
  },
  {
    file: 'Manual_conceptual_a809555a.pdf',
    doc: 'Manual Conceptual MGA (BORRADOR julio 2015)',
    maxPages: 40,
    isDraftWarning: true,
  },
];

const STOPWORDS = new Set([
  'de', 'la', 'el', 'los', 'las', 'en', 'del', 'y', 'o', 'a', 'que', 'por', 'para',
  'con', 'sin', 'su', 'sus', 'se', 'es', 'son', 'al', 'un', 'una', 'unos', 'unas',
  'no', 'si', 'como', 'mas', 'pero', 'cuando', 'sobre', 'entre', 'hasta', 'desde',
  'esta', 'este', 'estos', 'estas', 'ese', 'esa', 'eso', 'que', 'cual', 'cuales',
  'ser', 'estar', 'haber', 'tener', 'todo', 'toda', 'todos', 'todas', 'otros', 'otras',
  'dicho', 'dicha', 'cada', 'sido', 'sea', 'sean', 'bajo', 'hacia', 'ante', 'tras',
  'mediante', 'segun', 'durante', 'dentro', 'fuera', 'donde', 'quien', 'quienes',
]);

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9._-]+/g, ' ')
    .trim();
}

function tokenize(input: string): string[] {
  const norm = normalizeText(input);
  if (!norm) return [];
  return norm
    .split(/\s+/)
    .filter((tok) => tok.length >= 2 && !STOPWORDS.has(tok));
}

function detectArticle(text: string): string | null {
  const match = text.match(/art[íi]culo\s+([0-9]+(?:\.[0-9]+)*[A-Za-z]?)/i)
    || text.match(/art\.?\s*([0-9]+(?:\.[0-9]+)*[A-Za-z]?)/i)
    || text.match(/secci[óo]n\s+([0-9]+(?:\.[0-9]+)*)/i);
  if (!match) return null;
  return match[0].replace(/\s+/g, ' ').trim();
}

function hasPending2025Marker(text: string): boolean {
  return /PENDIENTE\s+VERIFICACI[ÓO]N\s+2025|4\.5\.2\.7|80\s*%|15\s+primeros\s+d[íi]as|PAC\s*>\s*30\s*%/i.test(text);
}

function splitIntoChunks(
  text: string,
  doc: string,
  file: string,
  page: number,
  normativeVersion: string,
  opts: { isDraftWarning?: boolean; pending2025?: boolean }
): RagChunk[] {
  const cleaned = text.replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  if (cleaned.length < 60) return [];

  const targetLen = 900;
  const overlap = 140;
  const out: RagChunk[] = [];
  let start = 0;
  let idx = 0;

  while (start < cleaned.length) {
    let end = Math.min(cleaned.length, start + targetLen);
    if (end < cleaned.length) {
      const lastPeriod = cleaned.lastIndexOf('. ', end);
      const lastBreak = cleaned.lastIndexOf('\n', end);
      const cut = Math.max(lastPeriod, lastBreak);
      if (cut > start + 260) {
        end = cut + 1;
      }
    }
    const slice = cleaned.slice(start, end).trim();
    if (slice.length >= 60) {
      const article = detectArticle(slice);
      const id = crypto
        .createHash('sha256')
        .update(`${file}:${page}:${idx}:${slice.slice(0, 40)}`)
        .digest('hex')
        .slice(0, 16);
      out.push({
        id: `chk-${id}`,
        doc,
        file,
        article,
        page,
        text: slice,
        normative_version: normativeVersion,
        pending_2025: Boolean(opts.pending2025 || hasPending2025Marker(slice)),
        is_draft_warning: Boolean(opts.isDraftWarning),
        tokens: tokenize(`${doc} ${article ?? ''} ${slice}`),
      });
      idx += 1;
    }
    if (end >= cleaned.length) break;
    start = Math.max(end - overlap, start + 200);
  }
  return out;
}

function computeIdf(chunks: RagChunk[]): { idf: Map<string, number>; avgDocLen: number } {
  const df = new Map<string, number>();
  let totalLen = 0;
  for (const chunk of chunks) {
    totalLen += chunk.tokens.length;
    const unique = new Set(chunk.tokens);
    for (const tok of unique) {
      df.set(tok, (df.get(tok) ?? 0) + 1);
    }
  }
  const N = Math.max(chunks.length, 1);
  const idf = new Map<string, number>();
  for (const [tok, freq] of df.entries()) {
    idf.set(tok, Math.log((N - freq + 0.5) / (freq + 0.5) + 1));
  }
  return { idf, avgDocLen: totalLen / N };
}

function bm25Score(queryTokens: string[], chunk: RagChunk, idf: Map<string, number>, avgDocLen: number): number {
  if (queryTokens.length === 0 || chunk.tokens.length === 0) return 0;
  const k1 = 1.4;
  const b = 0.72;
  const tf = new Map<string, number>();
  for (const tok of chunk.tokens) {
    tf.set(tok, (tf.get(tok) ?? 0) + 1);
  }
  let score = 0;
  for (const q of queryTokens) {
    const f = tf.get(q) ?? 0;
    if (f === 0) continue;
    const termIdf = idf.get(q) ?? 0.5;
    const denom = f + k1 * (1 - b + b * (chunk.tokens.length / Math.max(avgDocLen, 1)));
    score += termIdf * ((f * (k1 + 1)) / denom);
  }
  // Small boost if the exact article number appears
  const normArticle = normalizeText(chunk.article ?? '');
  for (const q of queryTokens) {
    if (/\d/.test(q) && normArticle.includes(q)) {
      score += 2.2;
    }
  }
  // Slight preference for authoritative non-draft docs over July 2015 draft
  if (chunk.is_draft_warning) {
    score *= 0.85;
  }
  return score;
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom === 0 ? 0 : dot / denom;
}

function buildVerbatimQuote(text: string, queryTokens: string[]): string {
  const sentences = text.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter((s) => s.length >= 20);
  if (sentences.length === 0) return text.slice(0, 260);
  let best = sentences[0];
  let bestHits = -1;
  for (const s of sentences) {
    const norm = normalizeText(s);
    let hits = 0;
    for (const q of queryTokens) {
      if (norm.includes(q)) hits += 1;
    }
    if (hits > bestHits) {
      bestHits = hits;
      best = s;
    }
  }
  return best.length > 320 ? `${best.slice(0, 317).trim()}...` : best;
}

let cachedState: RagIndexState | null = null;
let indexingPromise: Promise<RagIndexState> | null = null;

async function extractPdfPages(filePath: string, startPage = 1, maxPages = 60): Promise<Array<{ page: number; text: string }>> {
  const unpdf = await import('unpdf');
  const data = new Uint8Array(fs.readFileSync(filePath));
  const pdf = await unpdf.getDocumentProxy(data);
  const totalPages = pdf.numPages;
  const from = Math.max(1, Math.min(startPage, totalPages));
  const to = Math.min(totalPages, from + maxPages - 1);

  const pages: Array<{ page: number; text: string }> = [];
  for (let p = from; p <= to; p += 1) {
    try {
      const pageObj = await pdf.getPage(p);
      const content = await pageObj.getTextContent();
      const text = (content.items as Array<{ str?: string }>)
        .map((it) => (typeof it.str === 'string' ? it.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (text.length >= 40) {
        pages.push({ page: p, text });
      }
    } catch {
      // Skip unreadable page without breaking the entire document index.
    }
  }
  return pages;
}

function loadIndexFromDisk(): RagIndexState | null {
  try {
    if (!fs.existsSync(CACHE_PATH)) return null;
    const raw = JSON.parse(fs.readFileSync(CACHE_PATH, 'utf8')) as {
      chunks: RagChunk[];
      indexedDocs: number;
      normativeVersion: string;
      indexedAt: string;
      embeddingAvailable: boolean;
      warnings: string[];
    };
    if (!Array.isArray(raw.chunks) || raw.chunks.length === 0) return null;
    const { idf, avgDocLen } = computeIdf(raw.chunks);
    return {
      chunks: raw.chunks,
      idf,
      avgDocLen,
      indexedDocs: raw.indexedDocs,
      normativeVersion: raw.normativeVersion,
      indexedAt: raw.indexedAt,
      embeddingAvailable: Boolean(raw.embeddingAvailable),
      warnings: Array.isArray(raw.warnings) ? raw.warnings : [],
    };
  } catch {
    return null;
  }
}

function saveIndexToDisk(state: RagIndexState): void {
  try {
    fs.mkdirSync(path.dirname(CACHE_PATH), { recursive: true });
    fs.writeFileSync(
      CACHE_PATH,
      JSON.stringify({
        chunks: state.chunks,
        indexedDocs: state.indexedDocs,
        normativeVersion: state.normativeVersion,
        indexedAt: state.indexedAt,
        embeddingAvailable: state.embeddingAvailable,
        warnings: state.warnings,
      }),
      'utf8'
    );
  } catch {
    // Ephemeral containers may fail disk persistence; in-memory index remains active.
  }
}

async function tryEmbedTexts(texts: string[]): Promise<number[][] | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || texts.length === 0) return null;
  try {
    const ai = new GoogleGenAI({ apiKey });
    const result = await ai.models.embedContent({
      model: 'text-embedding-004',
      contents: texts,
    });
    const embeddings = (result as { embeddings?: Array<{ values?: number[] }>; embedding?: { values?: number[] } });
    if (Array.isArray(embeddings.embeddings) && embeddings.embeddings.length === texts.length) {
      return embeddings.embeddings.map((e) => e.values ?? []);
    }
    if (texts.length === 1 && embeddings.embedding?.values) {
      return [embeddings.embedding.values];
    }
    return null;
  } catch {
    return null;
  }
}

export async function indexNormativeCorpus(options?: {
  force?: boolean;
  normativeVersion?: string;
}): Promise<{
  indexedDocs: number;
  indexedChunks: number;
  normativeVersion: string;
  indexedAt: string;
  embeddingAvailable: boolean;
  warnings: string[];
}> {
  const force = Boolean(options?.force);
  const normativeVersion = options?.normativeVersion?.trim() || 'v2.0-2025.07';

  if (!force && cachedState) {
    return {
      indexedDocs: cachedState.indexedDocs,
      indexedChunks: cachedState.chunks.length,
      normativeVersion: cachedState.normativeVersion,
      indexedAt: cachedState.indexedAt,
      embeddingAvailable: cachedState.embeddingAvailable,
      warnings: cachedState.warnings,
    };
  }

  if (!force) {
    const disk = loadIndexFromDisk();
    if (disk) {
      cachedState = disk;
      return {
        indexedDocs: disk.indexedDocs,
        indexedChunks: disk.chunks.length,
        normativeVersion: disk.normativeVersion,
        indexedAt: disk.indexedAt,
        embeddingAvailable: disk.embeddingAvailable,
        warnings: disk.warnings,
      };
    }
  }

  if (indexingPromise && !force) {
    const st = await indexingPromise;
    return {
      indexedDocs: st.indexedDocs,
      indexedChunks: st.chunks.length,
      normativeVersion: st.normativeVersion,
      indexedAt: st.indexedAt,
      embeddingAvailable: st.embeddingAvailable,
      warnings: st.warnings,
    };
  }

  indexingPromise = (async () => {
    const chunks: RagChunk[] = [];
    const warnings: string[] = [];
    let indexedDocs = 0;

    // 1. Always index docs/reglas_sgr.md as highest-priority synthesized rule sheet
    if (fs.existsSync(RULES_PATH)) {
      const rulesText = fs.readFileSync(RULES_PATH, 'utf8');
      const sections = rulesText.split(/\n(?=##\s+)/);
      sections.forEach((sec, sIdx) => {
        const created = splitIntoChunks(
          sec,
          'Matriz Canónica SGR (docs/reglas_sgr.md)',
          'docs/reglas_sgr.md',
          sIdx + 1,
          normativeVersion,
          { pending2025: /PENDIENTE VERIFICACIÓN 2025/i.test(sec) }
        );
        chunks.push(...created);
      });
      indexedDocs += 1;
    }

    // 2. Index local PDF corpus (strictly skipping audio/paste attachments)
    for (const spec of DOC_SPECS) {
      const fullPath = path.join(CORPUS_DIR, spec.file);
      if (!fs.existsSync(fullPath)) {
        warnings.push(`No encontrado: ${spec.file}`);
        continue;
      }
      try {
        const pages = await extractPdfPages(fullPath, spec.startPage ?? 1, spec.maxPages);
        let docChunkCount = 0;
        for (const p of pages) {
          const created = splitIntoChunks(
            p.text,
            spec.doc,
            spec.file,
            p.page,
            normativeVersion,
            {
              isDraftWarning: spec.isDraftWarning,
              pending2025: spec.pending2025,
            }
          );
          // Cap per-document chunks to keep search fast & memory bounded
          const remaining = Math.max(0, 120 - docChunkCount);
          if (remaining === 0) break;
          const sliced = created.slice(0, remaining);
          chunks.push(...sliced);
          docChunkCount += sliced.length;
        }
        if (docChunkCount > 0) indexedDocs += 1;
        if (spec.isDraftWarning) {
          warnings.push(`${spec.doc}: marcado como BORRADOR (no vinculante).`);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        warnings.push(`Error indexando ${spec.file}: ${msg.slice(0, 120)}`);
      }
    }

    // 3. Optional lightweight embeddings only when GEMINI_API_KEY is present (bounded sample for speed)
    let embeddingAvailable = false;
    if (process.env.GEMINI_API_KEY && chunks.length > 0) {
      const batchLimit = Math.min(chunks.length, 40);
      const sampleTexts = chunks.slice(0, batchLimit).map((c) => c.text.slice(0, 700));
      const vectors = await tryEmbedTexts(sampleTexts);
      if (vectors && vectors.length === batchLimit) {
        for (let i = 0; i < batchLimit; i += 1) {
          if (vectors[i].length > 0) {
            chunks[i].embedding = vectors[i];
          }
        }
        embeddingAvailable = chunks.slice(0, batchLimit).some((c) => c.embedding && c.embedding.length > 0);
      }
    }

    const { idf, avgDocLen } = computeIdf(chunks);
    const state: RagIndexState = {
      chunks,
      idf,
      avgDocLen,
      indexedDocs,
      normativeVersion,
      indexedAt: new Date().toISOString(),
      embeddingAvailable,
      warnings,
    };
    cachedState = state;
    saveIndexToDisk(state);
    indexingPromise = null;
    return state;
  })();

  const finalState = await indexingPromise;
  return {
    indexedDocs: finalState.indexedDocs,
    indexedChunks: finalState.chunks.length,
    normativeVersion: finalState.normativeVersion,
    indexedAt: finalState.indexedAt,
    embeddingAvailable: finalState.embeddingAvailable,
    warnings: finalState.warnings,
  };
}

export async function searchRag(query: string, topK = 6): Promise<RagSearchResult> {
  if (!cachedState) {
    await indexNormativeCorpus({ force: false });
  }
  const state = cachedState!;
  const safeTopK = Math.max(1, Math.min(topK, 12));
  const queryTokens = tokenize(query);

  let queryEmbedding: number[] | null = null;
  let usedHybrid = false;
  if (state.embeddingAvailable && process.env.GEMINI_API_KEY) {
    const emb = await tryEmbedTexts([query.slice(0, 700)]);
    if (emb && emb[0] && emb[0].length > 0) {
      queryEmbedding = emb[0];
    }
  }

  const scored = state.chunks.map((chunk) => {
    const lexical = bm25Score(queryTokens, chunk, state.idf, state.avgDocLen);
    let semantic = 0;
    if (queryEmbedding && chunk.embedding && chunk.embedding.length === queryEmbedding.length) {
      semantic = Math.max(0, cosineSimilarity(queryEmbedding, chunk.embedding));
      usedHybrid = true;
    }
    const score = semantic > 0 ? lexical * 0.65 + semantic * 6.0 : lexical;
    return { chunk, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const top = scored
    .filter((entry) => entry.score > 0.05)
    .slice(0, safeTopK);

  const citations: RagCitation[] = top.map(({ chunk, score }) => ({
    chunkId: chunk.id,
    doc: chunk.doc,
    file: chunk.file,
    article: chunk.article,
    page: chunk.page,
    verbatim_quote: buildVerbatimQuote(chunk.text, queryTokens),
    score: Number(score.toFixed(3)),
    pending_2025: chunk.pending_2025,
    is_draft_warning: chunk.is_draft_warning,
  }));

  return {
    citations,
    retrievalMode: usedHybrid ? 'HYBRID_EMBEDDING' : 'LEXICAL_FALLBACK',
    indexedDocs: state.indexedDocs,
    indexedChunks: state.chunks.length,
    normativeVersion: state.normativeVersion,
    indexedAt: state.indexedAt,
    warnings: state.warnings,
  };
}

export function getRagStatus(): {
  ready: boolean;
  indexedDocs: number;
  indexedChunks: number;
  normativeVersion: string;
  indexedAt: string | null;
  embeddingAvailable: boolean;
  warnings: string[];
} {
  if (!cachedState) {
    const disk = loadIndexFromDisk();
    if (disk) cachedState = disk;
  }
  if (!cachedState) {
    return {
      ready: false,
      indexedDocs: 0,
      indexedChunks: 0,
      normativeVersion: 'v2.0-2025.07',
      indexedAt: null,
      embeddingAvailable: false,
      warnings: [],
    };
  }
  return {
    ready: true,
    indexedDocs: cachedState.indexedDocs,
    indexedChunks: cachedState.chunks.length,
    normativeVersion: cachedState.normativeVersion,
    indexedAt: cachedState.indexedAt,
    embeddingAvailable: cachedState.embeddingAvailable,
    warnings: cachedState.warnings,
  };
}
