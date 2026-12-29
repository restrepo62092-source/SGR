import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';

const RULES_PATH = path.resolve(process.cwd(), 'docs', 'reglas_sgr.md');

let cachedRules: string | null = null;

function loadRulesDocument(): string {
  if (cachedRules !== null) {
    return cachedRules;
  }
  try {
    const content = fs.readFileSync(RULES_PATH, 'utf8');
    cachedRules = content;
    return content;
  } catch {
    return '';
  }
}

export interface AssistantQueryInput {
  question: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  projectContext?: {
    codigo_bpin: string;
    nombre_proyecto: string;
    etapa: string;
    estado_semaforo: string;
    cpi: string;
    spi: string;
    csi: string;
    tcpi_bac: string;
    tcpi_eac: string;
    bloqueo_interventoria: boolean;
    alerta_pac_30: boolean;
    alertas_resumen: string[];
  };
}

export interface AssistantQueryResult {
  ok: true;
  answer: string;
}

export interface AssistantQueryError {
  ok: false;
  status: number;
  message: string;
}

function buildSystemInstruction(rulesDoc: string): string {
  return [
    'Eres el Asistente Normativo de SGR-Control Pro, especializado en gobernanza, cumplimiento normativo y gestión por Valor Ganado (EVM) para proyectos de inversión pública del Sistema General de Regalías (SGR) y Presupuesto General de la Nación (PGN) en Colombia, con énfasis en proyectos ambientales y forestales.',
    'REGLAS OBLIGATORIAS DE RESPUESTA:',
    '1. Responde siempre en español ejecutivo, claro, preciso y estructurado (listas cortas o párrafos concisos), sin HTML ni código innecesario.',
    '2. Tu ÚNICA fuente de verdad legal y de negocio es el documento /docs/reglas_sgr.md (v2.0) incluido abajo. No inventes artículos, decretos ni plazos que no estén en ese documento.',
    '3. Cita exactamente los artículos vigentes que aparecen en /docs/reglas_sgr.md (p. ej. Decreto 1082/2015 Art. 2.2.4.1.1.6.1, Art. 2.2.4.2.1.4, Art. 2.2.1.2.3.1.17, Art. 2.2.1.2.4.2.7.4 Par. 3 Dec. 0287/2026, Art. 2.2.6.7.4, Ley 1150/2007 Arts. 13, 19 y 23, Ley 80/1993 Arts. 16 y 40, Ley 2056/2020).',
    '4. NUNCA cites el borrador del Manual Conceptual MGA (julio 2015) como fuente legal para plazos, requisitos ni sanciones; advierte explícitamente que es solo un documento borrador conceptual.',
    '5. Cuando menciones los artículos 4.2.3, 4.2.4 o 4.4.3 del Acuerdo Único de la Comisión Rectora del SGR (2025), márcalos SIEMPRE con la etiqueta literal [PENDIENTE VERIFICACIÓN 2025].',
    '6. Cuando cites el EVM (CPI, SPI, CSI, EAC, ETC, VAC, TCPI), aclara que la Guía del PMBOK 6.ª edición (Secc. 7.4.2.2) es referencia técnica internacional y NO norma legal colombiana.',
    '7. Recuerda siempre las 4 decisiones cerradas: (a) TCPI <= 1.05 Verde (alerta preventiva de margen en (1.00, 1.05]), 1.05 < TCPI <= 1.15 Amarillo, > 1.15 Rojo; (b) CV, CPI, CSI, TCPI, EAC 1-3, ETC, VAC y Δ físico-financiero se calculan estrictamente sobre ac_devengado_obra (excluyendo ac_anticipo_transito); (c) Corte mensual SSEC/GESPROY de 15 días en modo CALENDARIO por defecto (parametrizable a HABIL); (d) Plantilla fija de 22 columnas con booleanos SI/NO.',
    '8. Si la pregunta no está cubierta por /docs/reglas_sgr.md, dilo con honestidad y evita especular.',
    '',
    '=== INICIO DE /docs/reglas_sgr.md (v2.0) ===',
    rulesDoc || 'ADVERTENCIA: No se encontró el archivo /docs/reglas_sgr.md en disco.',
    '=== FIN DE /docs/reglas_sgr.md ===',
  ].join('\n');
}

export async function queryNormativeAssistant(
  input: AssistantQueryInput,
): Promise<AssistantQueryResult | AssistantQueryError> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      message:
        'El servicio del Asistente Normativo no está disponible en este entorno porque la credencial del servidor (GEMINI_API_KEY) no está configurada.',
    };
  }

  const question = input.question.trim();
  if (!question) {
    return {
      ok: false,
      status: 400,
      message: 'Escribe una consulta normativa antes de enviar.',
    };
  }
  if (question.length > 2000) {
    return {
      ok: false,
      status: 400,
      message: 'La consulta excede el límite máximo de 2.000 caracteres.',
    };
  }

  const rulesDoc = loadRulesDocument();
  const systemInstruction = buildSystemInstruction(rulesDoc);

  const contextBlock = input.projectContext
    ? [
        'CONTEXTO DEL PROYECTO ACTIVO:',
        `- BPIN: ${input.projectContext.codigo_bpin}`,
        `- Proyecto: ${input.projectContext.nombre_proyecto}`,
        `- Etapa: ${input.projectContext.etapa}`,
        `- Semáforo EVM: ${input.projectContext.estado_semaforo}`,
        `- CPI: ${input.projectContext.cpi} | SPI: ${input.projectContext.spi} | CSI: ${input.projectContext.csi}`,
        `- TCPI_BAC: ${input.projectContext.tcpi_bac} | TCPI_EAC: ${input.projectContext.tcpi_eac}`,
        `- Bloqueo interventoría: ${input.projectContext.bloqueo_interventoria ? 'SI' : 'NO'}`,
        `- Alerta PAC >30%: ${input.projectContext.alerta_pac_30 ? 'SI' : 'NO'}`,
        input.projectContext.alertas_resumen.length > 0
          ? `- Alertas activas:\n  * ${input.projectContext.alertas_resumen.slice(0, 8).join('\n  * ')}`
          : '- Alertas activas: Ninguna',
        '',
      ].join('\n')
    : '';

  const recentHistory = (input.history ?? [])
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'Usuario' : 'Asistente'}: ${m.content.slice(0, 800)}`)
    .join('\n');

  const promptText = [
    contextBlock,
    recentHistory ? `CONVERSACIÓN RECIENTE:\n${recentHistory}\n` : '',
    `CONSULTA ACTUAL:\n${question}`,
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
      },
    });

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: promptText,
      store: false,
    });

    const answer = interaction.output_text?.trim();
    if (!answer) {
      return {
        ok: false,
        status: 502,
        message: 'El asistente no devolvió contenido legible. Intenta reformular la consulta.',
      };
    }

    return { ok: true, answer };
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Error desconocido al consultar el modelo.';
    return {
      ok: false,
      status: 502,
      message: `No fue posible obtener respuesta del asistente normativo en este momento (${detail}).`,
    };
  }
}
