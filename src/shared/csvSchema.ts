import * as XLSX from 'xlsx';
import { evaluateCompliance, evaluateEvm } from './evm';
import type { Project, SsecExportRow, SystemConfig } from './types';

/**
 * 22 columnas fijas obligatorias para "Exportar Corte Mensual SSEC/GESPROY"
 * según decisión cerrada del usuario y /docs/reglas_sgr.md (v2.0).
 */
export const SSEC_HEADERS: readonly (keyof SsecExportRow)[] = [
  'codigo_bpin',
  'nombre_proyecto',
  'entidad_ejecutora',
  'mes_corte',
  'bac_cop',
  'pct_planificado',
  'pct_fisico_real',
  'ev_cop',
  'ac_devengado_cop',
  'ac_anticipo_cop',
  'cpi',
  'spi',
  'csi',
  'tcpi_bac',
  'tcpi_eac',
  'eac_2_tipico',
  'vac_cop',
  'delta_fisico_financiero',
  'estado_semaforo',
  'bloqueo_interventoria',
  'alerta_pac_30',
  'observacion',
] as const;

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

/**
 * Neutraliza fórmulas maliciosas (CSV Formula Injection / CWE-1236) al exportar
 * a CSV o XLSX y aplica escape RFC 4180 cuando corresponde.
 */
export function sanitizeCellText(value: string): string {
  const raw = String(value ?? '');
  if (FORMULA_PREFIX_RE.test(raw)) {
    return `'${raw}`;
  }
  return raw;
}

export function sanitizeCsvCell(value: unknown, delimiter: ';' | ',' = ';'): string {
  const str =
    typeof value === 'number'
      ? Number.isFinite(value)
        ? String(value)
        : 'N/A'
      : sanitizeCellText(String(value ?? ''));

  const needsQuoting =
    str.includes(delimiter) || str.includes('"') || str.includes('\n') || str.includes('\r');
  if (!needsQuoting) return str;
  return `"${str.replace(/"/g, '""')}"`;
}

export function buildSsecRow(project: Project, config: SystemConfig): SsecExportRow {
  const evm = evaluateEvm(project, config);
  const comp = evaluateCompliance(project, config, evm);

  return {
    codigo_bpin: sanitizeCellText(project.codigo_bpin),
    nombre_proyecto: sanitizeCellText(project.nombre_proyecto),
    entidad_ejecutora: sanitizeCellText(project.entidad_ejecutora),
    mes_corte: sanitizeCellText(project.mes_corte),
    bac_cop: Math.round(evm.bac),
    pct_planificado: Number(evm.pct_planificado.toFixed(2)),
    pct_fisico_real: Number(evm.pct_fisico_real.toFixed(2)),
    ev_cop: Math.round(evm.ev),
    ac_devengado_cop: Math.round(evm.ac_devengado),
    ac_anticipo_cop: Math.round(evm.ac_anticipo),
    cpi: evm.cpi_texto,
    spi: evm.spi_texto,
    csi: evm.csi_texto,
    tcpi_bac: evm.tcpi_bac_texto,
    tcpi_eac: evm.tcpi_eac_texto,
    eac_2_tipico: evm.eac_2_tipico !== null ? Math.round(evm.eac_2_tipico) : 'N/A',
    vac_cop: evm.vac_tipico !== null ? Math.round(evm.vac_tipico) : 'N/A',
    delta_fisico_financiero: Number(evm.delta_fisico_financiero_pp.toFixed(2)),
    estado_semaforo: evm.estado_semaforo,
    bloqueo_interventoria: comp.bloqueo_interventoria ? 'SI' : 'NO',
    alerta_pac_30: comp.alerta_pac_30 ? 'SI' : 'NO',
    observacion: sanitizeCellText(project.observacion || ''),
  };
}

export function exportToCsv(projects: Project[], config: SystemConfig): string {
  const delimiter = config.csv_delimitador;
  const headerLine = SSEC_HEADERS.join(delimiter);
  const rows = projects.map((p) => {
    const row = buildSsecRow(p, config);
    return SSEC_HEADERS.map((col) => sanitizeCsvCell(row[col], delimiter)).join(delimiter);
  });
  // UTF-8 BOM para apertura correcta de tildes y ñ en Excel
  return `\uFEFF${[headerLine, ...rows].join('\r\n')}`;
}

export function exportToXlsxBuffer(projects: Project[], config: SystemConfig): Buffer {
  const data = projects.map((p) => {
    const row = buildSsecRow(p, config);
    const ordered: Record<string, string | number> = {};
    for (const col of SSEC_HEADERS) {
      const val = row[col];
      ordered[col] = typeof val === 'string' ? sanitizeCellText(val) : val;
    }
    return ordered;
  });

  const worksheet = XLSX.utils.json_to_sheet(data, { header: [...SSEC_HEADERS] });
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Corte_SSEC_GESPROY');
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

export interface ImportedProjectPatch {
  codigo_bpin: string;
  nombre_proyecto?: string;
  entidad_ejecutora?: string;
  mes_corte?: string;
  bac_cop?: number;
  pct_planificado?: number;
  pct_fisico_real?: number;
  ac_devengado_obra?: number;
  ac_anticipo_transito?: number;
  observacion?: string;
}

export interface ParseImportResult {
  rows: ImportedProjectPatch[];
  errors: string[];
}

function parseLocaleNumber(raw: unknown): number | undefined {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.toUpperCase() === 'N/A') return undefined;
  // Normalizar separadores si viene con formato colombiano o estándar
  let normalized = trimmed.replace(/\s+/g, '');
  if (normalized.includes(',') && normalized.includes('.')) {
    normalized = normalized.replace(/\./g, '').replace(',', '.');
  } else if (normalized.includes(',') && !normalized.includes('.')) {
    normalized = normalized.replace(',', '.');
  }
  const n = Number(normalized);
  return Number.isFinite(n) ? n : undefined;
}

function splitCsvLine(line: string, delimiter: ';' | ','): string[] {
  const out: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      out.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  out.push(current);
  return out;
}

export function parseImportCsvOrXlsx(
  input: { format: 'csv'; text: string } | { format: 'xlsx'; base64: string },
): ParseImportResult {
  const errors: string[] = [];
  let rawObjects: Record<string, unknown>[] = [];

  if (input.format === 'csv') {
    const cleanText = input.text.replace(/^\uFEFF/, '');
    const lines = cleanText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length < 2) {
      return { rows: [], errors: ['El archivo CSV no contiene filas de datos.'] };
    }
    const headerLine = lines[0];
    const delimiter: ';' | ',' =
      (headerLine.match(/;/g)?.length ?? 0) >= (headerLine.match(/,/g)?.length ?? 0)
        ? ';'
        : ',';
    const headers = splitCsvLine(headerLine, delimiter).map((h) => h.trim().toLowerCase());
    if (!headers.includes('codigo_bpin')) {
      return {
        rows: [],
        errors: ['Falta la columna obligatoria "codigo_bpin" en el encabezado del CSV.'],
      };
    }
    for (let r = 1; r < lines.length; r++) {
      const cells = splitCsvLine(lines[r], delimiter);
      const obj: Record<string, unknown> = {};
      headers.forEach((h, idx) => {
        obj[h] = cells[idx] ?? '';
      });
      rawObjects.push(obj);
    }
  } else {
    const buf = Buffer.from(input.base64, 'base64');
    const wb = XLSX.read(buf, { type: 'buffer' });
    const firstSheetName = wb.SheetNames[0];
    if (!firstSheetName) {
      return { rows: [], errors: ['El libro Excel no contiene hojas.'] };
    }
    const sheet = wb.Sheets[firstSheetName];
    const parsed = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
    rawObjects = parsed.map((row) => {
      const normalized: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(row)) {
        normalized[k.trim().toLowerCase()] = v;
      }
      return normalized;
    });
  }

  const rows: ImportedProjectPatch[] = [];
  rawObjects.forEach((obj, idx) => {
    const lineNum = idx + 2;
    const rawBpin = String(obj['codigo_bpin'] ?? '').replace(/^'/, '').trim();
    if (!rawBpin) {
      errors.push(`Fila ${lineNum}: codigo_bpin vacío.`);
      return;
    }

    const patch: ImportedProjectPatch = { codigo_bpin: rawBpin };

    if (obj['nombre_proyecto']) {
      patch.nombre_proyecto = String(obj['nombre_proyecto']).replace(/^'/, '').trim();
    }
    if (obj['entidad_ejecutora']) {
      patch.entidad_ejecutora = String(obj['entidad_ejecutora']).replace(/^'/, '').trim();
    }
    if (obj['mes_corte']) {
      patch.mes_corte = String(obj['mes_corte']).replace(/^'/, '').trim();
    }
    const bac = parseLocaleNumber(obj['bac_cop']);
    if (bac !== undefined) {
      if (bac < 0) errors.push(`Fila ${lineNum}: bac_cop no puede ser negativo.`);
      else patch.bac_cop = bac;
    }
    const pctPlan = parseLocaleNumber(obj['pct_planificado']);
    if (pctPlan !== undefined) patch.pct_planificado = Math.min(100, Math.max(0, pctPlan));
    const pctReal = parseLocaleNumber(obj['pct_fisico_real']);
    if (pctReal !== undefined) patch.pct_fisico_real = Math.min(100, Math.max(0, pctReal));
    const acDev = parseLocaleNumber(obj['ac_devengado_cop']);
    if (acDev !== undefined) {
      if (acDev < 0) errors.push(`Fila ${lineNum}: ac_devengado_cop no puede ser negativo.`);
      else patch.ac_devengado_obra = acDev;
    }
    const acAnt = parseLocaleNumber(obj['ac_anticipo_cop']);
    if (acAnt !== undefined) {
      if (acAnt < 0) errors.push(`Fila ${lineNum}: ac_anticipo_cop no puede ser negativo.`);
      else patch.ac_anticipo_transito = acAnt;
    }
    if (obj['observacion'] !== undefined) {
      patch.observacion = String(obj['observacion']).replace(/^'/, '').trim();
    }

    rows.push(patch);
  });

  return { rows, errors };
}
