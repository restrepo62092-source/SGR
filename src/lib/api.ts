import { getCurrentIdToken } from './firebase';
import type {
  Project,
  ProjectStage,
  RagCitation,
  RagSearchResult,
  SmmlvVigencia,
  SsecImportReport,
  SystemConfig,
  TransitionValidationResult,
} from '../shared/types';

async function authHeaders(extra?: Record<string, string>): Promise<Record<string, string>> {
  const token = await getCurrentIdToken();
  if (!token) {
    throw new Error('No hay sesión autenticada activa.');
  }
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

async function handleJsonResponse<T>(resp: Response): Promise<T> {
  const text = await resp.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!resp.ok) {
    const errMsg =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Error HTTP ${resp.status}`;
    throw new Error(errMsg);
  }
  return data as T;
}

export interface RagStatusPayload {
  ready: boolean;
  indexedDocs: number;
  indexedChunks: number;
  normativeVersion: string;
  indexedAt: string | null;
  embeddingAvailable: boolean;
  warnings: string[];
  cutoff_date: string;
  disclaimer: string;
}

export async function fetchRagStatus(): Promise<RagStatusPayload> {
  const headers = await authHeaders();
  const resp = await fetch('/api/rag/status', { headers });
  return handleJsonResponse<RagStatusPayload>(resp);
}

export async function triggerRagReindex(input?: {
  force?: boolean;
  normativeVersion?: string;
}): Promise<RagStatusPayload> {
  const headers = await authHeaders();
  const resp = await fetch('/api/rag/reindex', {
    method: 'POST',
    headers,
    body: JSON.stringify(input ?? { force: true }),
  });
  return handleJsonResponse<RagStatusPayload>(resp);
}

export async function searchNormativeRag(query: string, topK = 6): Promise<RagSearchResult> {
  const headers = await authHeaders();
  const resp = await fetch('/api/rag/search', {
    method: 'POST',
    headers,
    body: JSON.stringify({ query, topK }),
  });
  return handleJsonResponse<RagSearchResult>(resp);
}

export interface AssistantApiResult {
  answer: string;
  citations: RagCitation[];
  retrievalMode: 'HYBRID_EMBEDDING' | 'LEXICAL_FALLBACK';
  disclaimer: string;
  normativeVersion: string;
  cutoffDate: string;
}

export async function askNormativeAssistant(input: {
  question: string;
  projectSnapshot?: Record<string, unknown> | null;
  strictMode?: boolean;
}): Promise<AssistantApiResult> {
  const headers = await authHeaders();
  const resp = await fetch('/api/assistant', {
    method: 'POST',
    headers,
    body: JSON.stringify(input),
  });
  return handleJsonResponse<AssistantApiResult>(resp);
}

export async function validateTransitionServer(input: {
  project: Project;
  targetStage: ProjectStage;
  config: SystemConfig;
  smmlvVigencias: SmmlvVigencia[];
}): Promise<TransitionValidationResult & { validatedByRole: string; validatedAt: string }> {
  const headers = await authHeaders();
  const resp = await fetch('/api/transitions/validate', {
    method: 'POST',
    headers,
    body: JSON.stringify(input),
  });
  return handleJsonResponse<TransitionValidationResult & { validatedByRole: string; validatedAt: string }>(
    resp,
  );
}

export async function downloadSsecExport(input: {
  format: 'csv' | 'xlsx';
  projects: Project[];
  config: SystemConfig;
  smmlvVigencias: SmmlvVigencia[];
}): Promise<{ blob: Blob; filename: string }> {
  const headers = await authHeaders();
  const resp = await fetch('/api/export/ssec', {
    method: 'POST',
    headers,
    body: JSON.stringify(input),
  });
  if (!resp.ok) {
    await handleJsonResponse(resp);
  }
  const blob = await resp.blob();
  const filename =
    input.format === 'xlsx'
      ? 'corte_mensual_ssec_gesproy.xlsx'
      : 'corte_mensual_ssec_gesproy.csv';
  return { blob, filename };
}

export async function uploadSsecImport(input: {
  format: 'csv' | 'xlsx';
  text?: string;
  base64?: string;
  existingProjects: Project[];
  config: SystemConfig;
  smmlvVigencias: SmmlvVigencia[];
}): Promise<{ projects: Project[]; report: SsecImportReport }> {
  const headers = await authHeaders();
  const resp = await fetch('/api/import/ssec', {
    method: 'POST',
    headers,
    body: JSON.stringify(input),
  });
  return handleJsonResponse<{ projects: Project[]; report: SsecImportReport }>(resp);
}
