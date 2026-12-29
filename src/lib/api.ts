import type {
  AuditLogEntry,
  ChatMessage,
  ComplianceFlags,
  EvmMetrics,
  Project,
  ProjectStage,
  Role,
  SystemConfig,
} from '../shared/types.ts';
import { ROLE_LABELS } from './format.ts';

export interface ProjectEvaluation {
  project: Project;
  evm: EvmMetrics;
  compliance: ComplianceFlags;
}

export interface StateResponse {
  config: SystemConfig;
  projects: Project[];
  auditLog: AuditLogEntry[];
  evaluations: Record<string, ProjectEvaluation>;
}

export class ApiError extends Error {
  status: number;
  reasons?: string[];
  auditLog?: AuditLogEntry[];

  constructor(message: string, status: number, reasons?: string[], auditLog?: AuditLogEntry[]) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.reasons = reasons;
    this.auditLog = auditLog;
  }
}

function buildHeaders(role: Role, extra?: Record<string, string>): Record<string, string> {
  return {
    'x-sgr-role': role,
    'x-sgr-user': ROLE_LABELS[role],
    ...(extra ?? {}),
  };
}

async function requestJson<T>(
  url: string,
  role: Role,
  options?: RequestInit,
): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: buildHeaders(
      role,
      options?.body ? { 'Content-Type': 'application/json', ...(options.headers as Record<string, string>) } : (options?.headers as Record<string, string>),
    ),
  });

  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    reasons?: string[];
    auditLog?: AuditLogEntry[];
  };

  if (!res.ok) {
    throw new ApiError(
      data.error || `Error HTTP ${res.status} al comunicarse con el servidor.`,
      res.status,
      data.reasons,
      data.auditLog,
    );
  }

  return data as T;
}

export function fetchState(role: Role): Promise<StateResponse> {
  return requestJson<StateResponse>('/api/state', role);
}

export function patchProject(
  projectId: string,
  role: Role,
  patch: Record<string, unknown>,
): Promise<ProjectEvaluation & { auditLog: AuditLogEntry[] }> {
  return requestJson(`/api/projects/${encodeURIComponent(projectId)}`, role, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export function submitConcepto(
  projectId: string,
  role: Role,
  payload: { decision: 'FAVORABLE' | 'DESFAVORABLE'; motivo: string; soporte_ref: string },
): Promise<ProjectEvaluation & { auditLog: AuditLogEntry[] }> {
  return requestJson(`/api/projects/${encodeURIComponent(projectId)}/concepto`, role, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function submitOrdenVerbal(
  projectId: string,
  role: Role,
  payload: { fecha_instruccion: string; descripcion: string; justificacion_excepcion: string },
): Promise<ProjectEvaluation & { auditLog: AuditLogEntry[] }> {
  return requestJson(`/api/projects/${encodeURIComponent(projectId)}/orden-verbal`, role, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function runProjectAction(
  projectId: string,
  role: Role,
  payload: { action: 'APROBAR_PAGO' | 'SUSCRIBIR_OTROSI' | 'PAGAR_FIFO'; paymentId?: string },
): Promise<ProjectEvaluation & { message: string; auditLog: AuditLogEntry[] }> {
  return requestJson(`/api/projects/${encodeURIComponent(projectId)}/action`, role, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function transitionProjectStage(
  projectId: string,
  role: Role,
  nextStage: ProjectStage,
): Promise<ProjectEvaluation & { auditLog: AuditLogEntry[] }> {
  return requestJson(`/api/projects/${encodeURIComponent(projectId)}/transition`, role, {
    method: 'POST',
    body: JSON.stringify({ nextStage }),
  });
}

export function patchConfig(
  role: Role,
  patch: Partial<SystemConfig>,
): Promise<{
  config: SystemConfig;
  evaluations: Record<string, ProjectEvaluation>;
  auditLog: AuditLogEntry[];
}> {
  return requestJson('/api/config', role, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export function testAuditDelete(role: Role): Promise<unknown> {
  return requestJson('/api/audit', role, {
    method: 'DELETE',
  });
}

export function resetSeedData(role: Role): Promise<StateResponse> {
  return requestJson<StateResponse>('/api/reset', role, {
    method: 'POST',
  });
}

export function importSsecFile(
  role: Role,
  payload: { format: 'csv'; text: string } | { format: 'xlsx'; base64: string },
): Promise<{
  updatedCount: number;
  unmatched: string[];
  warnings: string[];
  projects: Project[];
  evaluations: Record<string, ProjectEvaluation>;
  auditLog: AuditLogEntry[];
}> {
  return requestJson('/api/import', role, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function downloadSsecExport(
  role: Role,
  format: 'csv' | 'xlsx',
): Promise<string> {
  const res = await fetch(`/api/export?format=${format}`, {
    headers: buildHeaders(role),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new ApiError(err.error || `Error HTTP ${res.status} al exportar.`, res.status);
  }
  const disposition = res.headers.get('content-disposition') ?? '';
  const match = disposition.match(/filename="([^"]+)"/);
  const filename = match?.[1] ?? `corte_mensual_ssec.${format}`;
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  return filename;
}

export function askAssistant(
  role: Role,
  payload: {
    question: string;
    projectId?: string;
    history: Array<Pick<ChatMessage, 'role' | 'content'>>;
  },
): Promise<{ answer: string }> {
  return requestJson<{ answer: string }>('/api/assistant', role, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
