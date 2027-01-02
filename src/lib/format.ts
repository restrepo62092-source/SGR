import type { ProjectStage, Role, SectorProyecto, SemaforoStatus } from '../shared/types.ts';

const copFormatter = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat('es-CO', {
  maximumFractionDigits: 1,
});

export function formatCop(value: number): string {
  if (!Number.isFinite(value)) return 'N/A';
  return copFormatter.format(Math.round(value));
}

export function formatCopCompact(value: number): string {
  if (!Number.isFinite(value)) return 'N/A';
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) {
    return `${sign}$${(abs / 1_000_000).toLocaleString('es-CO', { maximumFractionDigits: 0 })}M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}$${(abs / 1_000_000).toLocaleString('es-CO', { maximumFractionDigits: 1 })}M`;
  }
  return formatCop(value);
}

export function formatCopMillions(value: number): string {
  if (!Number.isFinite(value)) return 'N/A';
  const sign = value < 0 ? '-' : '';
  const millions = Math.abs(value) / 1_000_000;
  return `${sign}$${millions.toLocaleString('es-CO', { maximumFractionDigits: 0 })}M`;
}

export function formatPct(value: number, decimals = 1): string {
  if (!Number.isFinite(value)) return 'N/A';
  return `${value.toLocaleString('es-CO', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}%`;
}

export function formatPp(value: number): string {
  if (!Number.isFinite(value)) return 'N/A';
  const sign = value > 0 ? '+' : '';
  return `${sign}${numberFormatter.format(value)} pp`;
}

export function formatDateEs(isoDate?: string): string {
  if (!isoDate) return 'Sin fecha';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts;
  const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const monthIdx = Number(m) - 1;
  return `${d} ${months[monthIdx] ?? m} ${y}`;
}

export function formatTimestampEs(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('es-CO', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const ROLE_LABELS: Record<Role, string> = {
  ORDENADOR_GASTO: 'Ordenador del Gasto',
  INTERVENTOR: 'Interventor Externo',
  SUPERVISOR: 'Supervisor Entidad',
  APOYO_SUPERVISION: 'Apoyo a la Supervisión',
  AUDITOR_EXTERNO: 'Auditor Externo',
};

export const ROLE_SHORT_DESC: Record<Role, string> = {
  ORDENADOR_GASTO: 'Autoriza pagos, otrosíes, transiciones y config. No emite conceptos técnicos.',
  INTERVENTOR: 'Emite conceptos vinculantes que bloquean pagos y otrosíes.',
  SUPERVISOR: 'Emite conceptos de supervisión, edita datos técnicos y formaliza órdenes.',
  APOYO_SUPERVISION: 'Solo consulta y registra notas en observaciones. Sin firma ni bloqueos.',
  AUDITOR_EXTERNO: 'Solo lectura de portafolio, reportes y cadena de auditoría. Sin edición.',
};

export const STAGE_LABELS: Record<ProjectStage, string> = {
  FORMULACION: 'Formulación',
  VIABILIZACION: 'Viabilización',
  APROBACION: 'Aprobación',
  EJECUCION: 'Ejecución',
  CIERRE: 'Cierre',
  LIBERADO_PARCIAL: 'Liberado Parcial',
  LIBERADO_TOTAL: 'Liberado Total',
  CERRADO_SIN_TERMINACION: 'Cerrado sin Terminación',
};

export const SECTOR_LABELS: Record<SectorProyecto, string> = {
  AMBIENTAL_FORESTAL: 'Ambiental / Forestal',
  INFRAESTRUCTURA: 'Infraestructura',
  AGUA_SANEAMIENTO: 'Agua y Saneamiento',
  CTEI: 'CTeI',
};

export function semaforoTextClass(status: SemaforoStatus | 'NEUTRO'): string {
  if (status === 'NEUTRO') return 'text-slate-500 dark:text-slate-400';
  if (status === 'VERDE') return 'text-[#16A34A] dark:text-emerald-400';
  if (status === 'AMARILLO') return 'text-[#D97706] dark:text-amber-400';
  return 'text-[#DC2626] dark:text-red-400';
}

export function semaforoSurfaceClass(status: SemaforoStatus | 'NEUTRO'): string {
  if (status === 'NEUTRO') {
    return 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300';
  }
  if (status === 'VERDE') {
    return 'border-emerald-200 bg-emerald-50/80 text-[#15803D] dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300';
  }
  if (status === 'AMARILLO') {
    return 'border-amber-200 bg-amber-50/80 text-[#B45309] dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300';
  }
  return 'border-red-200 bg-red-50/80 text-[#B91C1C] dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300';
}

export function semaforoDotClass(status: SemaforoStatus | 'NEUTRO'): string {
  if (status === 'NEUTRO') return 'bg-slate-400';
  if (status === 'VERDE') return 'bg-[#16A34A]';
  if (status === 'AMARILLO') return 'bg-[#D97706]';
  return 'bg-[#DC2626]';
}

export function semaforoLabel(status: SemaforoStatus | 'NEUTRO'): string {
  if (status === 'NEUTRO') return 'N/A';
  if (status === 'VERDE') return 'VERDE';
  if (status === 'AMARILLO') return 'AMARILLO';
  return 'ROJO';
}
