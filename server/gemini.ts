import { GoogleGenAI } from '@google/genai';
import { searchRag } from './rag.ts';
import type { RagCitation, Role } from '../src/shared/types.ts';

export const NORMATIVE_CUTOFF_DATE = '2025-07-15';
export const LOCAL_CORPUS_DISCLAIMER =
  'Corpus local (docs/reglas_sgr.md y PDFs adjuntos). Sin sincronización en vivo con Diario Oficial ni SUIN-Juriscol.';

export interface AssistantProjectSnapshot {
  codigo_bpin?: string;
  nombre_proyecto?: string;
  entidad_ejecutora?: string;
  etapa?: string;
  bac_cop?: number;
  ev_cop?: number;
  pv_cop?: number;
  ac_devengado_obra?: number;
  ac_anticipo_transito?: number;
  cpi?: number | null;
  spi?: number | null;
  csi?: number | null;
  tcpi_bac?: number | null;
  tcpi_eac?: number | null;
  vac_cop?: number | null;
  delta_fisico_financiero?: number;
  estado_semaforo?: string;
  bloqueo_interventoria?: boolean;
  alerta_pac_30?: boolean;
  causales_bloqueo?: string[];
  alertas_normativas?: string[];
  observacion?: string;
}

export interface AssistantResponsePayload {
  answer: string;
  citations: RagCitation[];
  retrievalMode: 'HYBRID_EMBEDDING' | 'LEXICAL_FALLBACK';
  disclaimer: string;
  normativeVersion: string;
  cutoffDate: string;
}

export async function runNormativeAssistant(input: {
  question: string;
  role: Role;
  projectSnapshot?: AssistantProjectSnapshot | null;
  strictMode?: boolean;
}): Promise<AssistantResponsePayload> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error('El servicio de asistente normativo no tiene GEMINI_API_KEY configurada.');
    (err as Error & { status?: number }).status = 503;
    throw err;
  }

  const ragResult = await searchRag(input.question, 6);
  const citations: RagCitation[] = ragResult.citations.map((c) => ({
    chunk_id: c.chunkId,
    doc: c.doc,
    article: c.article ?? 'Referencia general',
    page: c.page,
    verbatim_quote: c.verbatim_quote,
    score: c.score,
    version: ragResult.normativeVersion,
    cutoff_date: NORMATIVE_CUTOFF_DATE,
    pending_2025: c.pending_2025,
    is_draft_warning: c.is_draft_warning,
  }));

  const contextBlocks = citations
    .map((c, idx) => {
      const flags = [
        c.pending_2025 ? 'PENDIENTE VERIFICACIÓN 2025' : '',
        c.is_draft_warning ? 'ADVERTENCIA: BORRADOR PRELIMINAR (MGA julio 2015)' : '',
      ]
        .filter(Boolean)
        .join(' | ');
      return [
        `[FRAGMENTO ${idx + 1}]`,
        `Documento: ${c.doc}`,
        `Artículo/Sección: ${c.article}`,
        c.page != null ? `Página: ${c.page}` : '',
        flags ? `Etiquetas: ${flags}` : '',
        `Cita textual: "${c.verbatim_quote}"`,
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join('\n\n');

  const snapshotBlock = input.projectSnapshot
    ? JSON.stringify(input.projectSnapshot, null, 2)
    : 'No hay proyecto seleccionado en el contexto actual.';

  const systemInstruction = [
    'Eres el Asistente Técnico-Normativo de SGR-Control Pro (Gobernanza SGR/PGN y Valor Ganado EVM en Colombia).',
    'Responde en español claro, preciso y riguroso para uso institucional.',
    'REGLAS ESTRICTAS DE CITACIÓN Y VERACIDAD:',
    '1. Basa tus afirmaciones normativas EXCLUSIVAMENTE en los fragmentos recuperados del corpus local.',
    '2. NO cites como vigente el Decreto 1082/2015 Art. 2.2.4.1.1.6.1 (derogado por Dec. 1821/2020 Art. 3.1.1). La norma vigente para el término de 6 meses y prórroga es Dec. 1821/2020 Art. 1.2.1.2.22.',
    '3. Si un fragmento incluye la etiqueta "PENDIENTE VERIFICACIÓN 2025", debes repetir expresamente esa salvedad.',
    '4. Si un fragmento proviene del borrador MGA de julio de 2015, advierte que es un documento preliminar/borrador.',
    '5. Cuando cites una regla o artículo, menciona el documento, el artículo/sección y, si existe, la página y una cita textual breve.',
    '6. Si el corpus local no contiene evidencia suficiente para responder con certeza, dilo explícitamente sin inventar artículos.',
    '7. En cálculos EVM, recuerda que CV, CPI, CSI, TCPI, TCPI_EAC, EAC 1–3, VAC y ETC se calculan estrictamente sobre ac_devengado_obra (excluyendo ac_anticipo_transito).',
    `8. Rol autenticado del solicitante: ${input.role}. Modo estricto activo: ${input.strictMode ? 'SÍ' : 'NO'}.`,
  ].join('\n');

  const prompt = [
    `PREGUNTA DEL USUARIO:\n${input.question}`,
    `\nSNAPSHOT DEL PROYECTO ACTIVO:\n${snapshotBlock}`,
    `\nFRAGMENTOS RECUPERADOS DEL CORPUS LOCAL (modo ${ragResult.retrievalMode}, versión ${ragResult.normativeVersion}, corte ${NORMATIVE_CUTOFF_DATE}):\n${contextBlocks || 'Sin fragmentos coincidentes.'}`,
    '\nEstructura tu respuesta con: (1) Dictamen directo, (2) Fundamento normativo/EVM citando los fragmentos, y (3) Acción recomendada para el rol actual.',
  ].join('\n');

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: `${systemInstruction}\n\n${prompt}`,
  });

  const answer = extractTextFromInteraction(interaction);
  if (!answer.trim()) {
    throw new Error('El modelo no devolvió texto de respuesta.');
  }

  return {
    answer,
    citations,
    retrievalMode: ragResult.retrievalMode,
    disclaimer: LOCAL_CORPUS_DISCLAIMER,
    normativeVersion: ragResult.normativeVersion,
    cutoffDate: NORMATIVE_CUTOFF_DATE,
  };
}

function extractTextFromInteraction(interaction: unknown): string {
  if (!interaction || typeof interaction !== 'object') return '';
  const obj = interaction as {
    outputs?: Array<{ type?: string; text?: string }>;
    output_text?: string;
    text?: string;
  };
  if (typeof obj.output_text === 'string' && obj.output_text.trim()) {
    return obj.output_text;
  }
  if (Array.isArray(obj.outputs)) {
    const texts = obj.outputs
      .filter((o) => o && typeof o.text === 'string')
      .map((o) => o.text ?? '');
    if (texts.length > 0) return texts.join('\n').trim();
  }
  if (typeof obj.text === 'string') {
    return obj.text;
  }
  return '';
}
