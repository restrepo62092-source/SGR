import * as XLSX from 'xlsx';
import { evaluateCompliance, evaluateEvm } from './evm';
import type {
  Project,
  SmmlvVigencia,
  SsecExportRow,
  SsecImportFieldDiff,
  SsecImportReport,
  SsecImportRowDiscrepancy,
  SsecImportRowResult,
  SystemConfig,
} from './types';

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
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export const MAX_IMPORT_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_IMPORT_ROWS = 500;
export const MAX_IMPORT_COLS = 32;

/**
 * Neutraliza fórmulas maliciosas (CSV Formula Injection) al exportar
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

export function buildSsecRow(
  project: Project,
  config: SystemConfig,
  smmlvVigencias?: SmmlvVigencia[],
): SsecExportRow {
  const evm = evaluateEvm(project, config);
  const comp = evaluateCompliance(project, config, evm, smmlvVigencias);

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

export function exportToCsv(
  projects: Project[],
  config: SystemConfig,
  smmlvVigencias?: SmmlvVigencia[],
): string {
  const delimiter = config.csv_delimitador;
  const headerLine = SSEC_HEADERS.join(delimiter);
  const rows = projects.map((p) => {
    const row = buildSsecRow(p, config, smmlvVigencias);
    return SSEC_HEADERS.map((col) => sanitizeCsvCell(row[col], delimiter)).join(delimiter);
  });
  return `\uFEFF${[headerLine, ...rows].join('\r\n')}`;
}

export function exportToXlsxBuffer(
  projects: Project[],
  config: SystemConfig,
  smmlvVigencias?: SmmlvVigencia[],
): Buffer {
  const data = projects.map((p) => {
    const row = buildSsecRow(p, config, smmlvVigencias);
    const ordered: Record<string, string | number> = Object.create(null);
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

export interface DeclaredSsecMetrics {
  ev_cop?: number;
  cpi?: string;
  spi?: string;
  csi?: string;
  tcpi_bac?: string;
  tcpi_eac?: string;
  eac_2_tipico?: number | 'N/A';
  vac_cop?: number | 'N/A';
  delta_fisico_financiero?: number;
  estado_semaforo?: string;
  bloqueo_interventoria?: string;
  alerta_pac_30?: string;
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
  declared_metrics?: DeclaredSsecMetrics;
}

export interface ParseImportResult {
  rows: ImportedProjectPatch[];
  errors: string[];
  warnings: string[];
  missingHeaders: string[];
}

function stripFormulaPrefix(val: unknown): string {
  return String(val ?? '').replace(/^'/, '').trim();
}

function parseLocaleNumber(raw: unknown): number | undefined {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.replace(/^'/, '').trim();
  if (!trimmed || trimmed.toUpperCase() === 'N/A' || trimmed.toUpperCase().startsWith('EXCEDIDO')) {
    return undefined;
  }
  let normalized = trimmed.replace(/\s+/g, '');
  if (normalized.includes(',') && normalized.includes('.')) {
    normalized = normalized.replace(/\./g, '').replace(',', '.');
  } else if (normalized.includes(',') && !normalized.includes('.')) {
    normalized = normalized.replace(',', '.');
  }
  const n = Number(normalized);
  return Number.isFinite(n) ? n : undefined;
}

function normalizeBoolSiNo(raw: unknown): 'SI' | 'NO' | undefined {
  const s = stripFormulaPrefix(raw).toUpperCase();
  if (!s) return undefined;
  if (s === 'SI' || s === 'SÍ' || s === 'TRUE' || s === '1') return 'SI';
  if (s === 'NO' || s === 'FALSE' || s === '0') return 'NO';
  return undefined;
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

function safeAssignRow(target: Record<string, unknown>, key: string, value: unknown): void {
  const norm = key.trim().toLowerCase();
  if (!norm || DANGEROUS_KEYS.has(norm)) return;
  target[norm] = value;
}

export function parseImportCsvOrXlsx(
  input: { format: 'csv'; text: string } | { format: 'xlsx'; base64: string },
): ParseImportResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  let detectedHeaders: string[] = [];
  let rawObjects: Record<string, unknown>[] = [];

  if (input.format === 'csv') {
    const byteSize = new TextEncoder().encode(input.text).byteLength;
    if (byteSize > MAX_IMPORT_BYTES) {
      return {
        rows: [],
        errors: [`El archivo CSV excede el límite institucional de 2 MB (${byteSize} bytes).`],
        warnings: [],
        missingHeaders: [],
      };
    }

    const cleanText = input.text.replace(/^\uFEFF/, '');
    const lines = cleanText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length < 2) {
      return {
        rows: [],
        errors: ['El archivo CSV no contiene filas de datos.'],
        warnings: [],
        missingHeaders: [],
      };
    }
    if (lines.length - 1 > MAX_IMPORT_ROWS) {
      return {
        rows: [],
        errors: [`El archivo CSV supera el máximo permitido de ${MAX_IMPORT_ROWS} filas.`],
        warnings: [],
        missingHeaders: [],
      };
    }

    const headerLine = lines[0];
    const delimiter: ';' | ',' =
      (headerLine.match(/;/g)?.length ?? 0) >= (headerLine.match(/,/g)?.length ?? 0)
        ? ';'
        : ',';
    const rawHeaders = splitCsvLine(headerLine, delimiter).map((h) => h.trim().toLowerCase());
    if (rawHeaders.length > MAX_IMPORT_COLS) {
      return {
        rows: [],
        errors: [`El archivo CSV supera el máximo permitido de ${MAX_IMPORT_COLS} columnas.`],
        warnings: [],
        missingHeaders: [],
      };
    }
    detectedHeaders = rawHeaders.filter((h) => h && !DANGEROUS_KEYS.has(h));
    if (!detectedHeaders.includes('codigo_bpin')) {
      return {
        rows: [],
        errors: ['Falta la columna obligatoria "codigo_bpin" en el encabezado del CSV.'],
        warnings: [],
        missingHeaders: SSEC_HEADERS.filter((h) => !detectedHeaders.includes(h)),
      };
    }

    for (let r = 1; r < lines.length; r++) {
      const cells = splitCsvLine(lines[r], delimiter);
      const obj: Record<string, unknown> = Object.create(null);
      rawHeaders.forEach((h, idx) => {
        safeAssignRow(obj, h, cells[idx] ?? '');
      });
      rawObjects.push(obj);
    }
  } else {
    const buf = Buffer.from(input.base64, 'base64');
    if (buf.byteLength > MAX_IMPORT_BYTES) {
      return {
        rows: [],
        errors: [`El libro XLSX excede el límite institucional de 2 MB (${buf.byteLength} bytes).`],
        warnings: [],
        missingHeaders: [],
      };
    }

    const wb = XLSX.read(buf, { type: 'buffer', cellFormula: false, cellHTML: false });
    const firstSheetName = wb.SheetNames[0];
    if (!firstSheetName) {
      return {
        rows: [],
        errors: ['El libro Excel no contiene hojas.'],
        warnings: [],
        missingHeaders: [],
      };
    }
    const sheet = wb.Sheets[firstSheetName];
    const ref = sheet['!ref'];
    if (ref) {
      const range = XLSX.utils.decode_range(ref);
      const totalRows = range.e.r - range.s.r;
      const totalCols = range.e.c - range.s.c + 1;
      if (totalRows > MAX_IMPORT_ROWS) {
        return {
          rows: [],
          errors: [`El libro XLSX supera el máximo permitido de ${MAX_IMPORT_ROWS} filas.`],
          warnings: [],
          missingHeaders: [],
        };
      }
      if (totalCols > MAX_IMPORT_COLS) {
        return {
          rows: [],
          errors: [`El libro XLSX supera el máximo permitido de ${MAX_IMPORT_COLS} columnas.`],
          warnings: [],
          missingHeaders: [],
        };
      }
    }

    const parsed = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
    const headerSet = new Set<string>();
    rawObjects = parsed.map((row) => {
      const normalized: Record<string, unknown> = Object.create(null);
      for (const [k, v] of Object.entries(row)) {
        const cleanKey = k.trim().toLowerCase();
        if (!cleanKey || DANGEROUS_KEYS.has(cleanKey)) continue;
        headerSet.add(cleanKey);
        normalized[cleanKey] = v;
      }
      return normalized;
    });
    detectedHeaders = Array.from(headerSet);
    if (!detectedHeaders.includes('codigo_bpin')) {
      return {
        rows: [],
        errors: ['Falta la columna obligatoria "codigo_bpin" en el encabezado del XLSX.'],
        warnings: [],
        missingHeaders: SSEC_HEADERS.filter((h) => !detectedHeaders.includes(h)),
      };
    }
  }

  const missingHeaders = SSEC_HEADERS.filter((h) => !detectedHeaders.includes(h));
  if (missingHeaders.length > 0) {
    warnings.push(
      `Columnas de la plantilla fija (22) ausentes: ${missingHeaders.join(', ')}. Los indicadores derivados se recalcularán con el motor EVM.`,
    );
  }

  const rows: ImportedProjectPatch[] = [];
  rawObjects.forEach((obj, idx) => {
    const lineNum = idx + 2;
    const rawBpin = stripFormulaPrefix(obj['codigo_bpin']);
    if (!rawBpin || rawBpin.length < 5 || rawBpin.length > 32) {
      errors.push(`Fila ${lineNum}: codigo_bpin inválido o vacío.`);
      return;
    }

    const patch: ImportedProjectPatch = { codigo_bpin: rawBpin };

    if (obj['nombre_proyecto'] !== undefined && stripFormulaPrefix(obj['nombre_proyecto'])) {
      patch.nombre_proyecto = stripFormulaPrefix(obj['nombre_proyecto']).slice(0, 240);
    }
    if (obj['entidad_ejecutora'] !== undefined && stripFormulaPrefix(obj['entidad_ejecutora'])) {
      patch.entidad_ejecutora = stripFormulaPrefix(obj['entidad_ejecutora']).slice(0, 180);
    }
    if (obj['mes_corte'] !== undefined && stripFormulaPrefix(obj['mes_corte'])) {
      patch.mes_corte = stripFormulaPrefix(obj['mes_corte']).slice(0, 20);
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
      patch.observacion = stripFormulaPrefix(obj['observacion']).slice(0, 1000);
    }

    // Capturar las 12 columnas derivadas declaradas para conciliación contra el motor
    const declared: DeclaredSsecMetrics = {};
    const ev = parseLocaleNumber(obj['ev_cop']);
    if (ev !== undefined) declared.ev_cop = ev;
    if (obj['cpi'] !== undefined && stripFormulaPrefix(obj['cpi'])) {
      declared.cpi = stripFormulaPrefix(obj['cpi']);
    }
    if (obj['spi'] !== undefined && stripFormulaPrefix(obj['spi'])) {
      declared.spi = stripFormulaPrefix(obj['spi']);
    }
    if (obj['csi'] !== undefined && stripFormulaPrefix(obj['csi'])) {
      declared.csi = stripFormulaPrefix(obj['csi']);
    }
    if (obj['tcpi_bac'] !== undefined && stripFormulaPrefix(obj['tcpi_bac'])) {
      declared.tcpi_bac = stripFormulaPrefix(obj['tcpi_bac']);
    }
    if (obj['tcpi_eac'] !== undefined && stripFormulaPrefix(obj['tcpi_eac'])) {
      declared.tcpi_eac = stripFormulaPrefix(obj['tcpi_eac']);
    }
    if (obj['eac_2_tipico'] !== undefined && stripFormulaPrefix(obj['eac_2_tipico'])) {
      const eac2 = parseLocaleNumber(obj['eac_2_tipico']);
      declared.eac_2_tipico = eac2 !== undefined ? eac2 : 'N/A';
    }
    if (obj['vac_cop'] !== undefined && stripFormulaPrefix(obj['vac_cop'])) {
      const vac = parseLocaleNumber(obj['vac_cop']);
      declared.vac_cop = vac !== undefined ? vac : 'N/A';
    }
    const delta = parseLocaleNumber(obj['delta_fisico_financiero']);
    if (delta !== undefined) declared.delta_fisico_financiero = delta;
    if (obj['estado_semaforo'] !== undefined && stripFormulaPrefix(obj['estado_semaforo'])) {
      declared.estado_semaforo = stripFormulaPrefix(obj['estado_semaforo']).toUpperCase();
    }
    const bloqInt = normalizeBoolSiNo(obj['bloqueo_interventoria']);
    if (bloqInt) declared.bloqueo_interventoria = bloqInt;
    const pac30 = normalizeBoolSiNo(obj['alerta_pac_30']);
    if (pac30) declared.alerta_pac_30 = pac30;

    if (Object.keys(declared).length > 0) {
      patch.declared_metrics = declared;
    }

    rows.push(patch);
  });

  return { rows, errors, warnings, missingHeaders };
}

function buildNewProjectFromImportRow(row: ImportedProjectPatch, config: SystemConfig): Project {
  const safeId = `proj-imp-${row.codigo_bpin.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const mes = row.mes_corte || config.fecha_referencia_sistema.slice(0, 7);
  const bac = row.bac_cop ?? 0;
  const pctPlan = row.pct_planificado ?? 0;
  const pctReal = row.pct_fisico_real ?? 0;
  const acDev = row.ac_devengado_obra ?? 0;
  const acAnt = row.ac_anticipo_transito ?? 0;

  return {
    id: safeId,
    codigo_bpin: row.codigo_bpin,
    nombre_proyecto: row.nombre_proyecto || `Proyecto BPIN ${row.codigo_bpin}`,
    entidad_ejecutora: row.entidad_ejecutora || 'Entidad ejecutora por definir',
    fuente_financiacion: 'SGR',
    sector: 'AMBIENTAL_FORESTAL',
    etapa: 'FORMULACION',
    mes_corte: mes,
    fecha_corte: config.fecha_referencia_sistema,
    bac_cop: bac,
    pct_planificado: pctPlan,
    pct_fisico_real: pctReal,
    ac_devengado_obra: acDev,
    ac_anticipo_transito: acAnt,
    leyenda_previo_concepto_dnp: false,
    apertura_secop_acreditada: false,
    prorroga_6m_en_tramite: false,
    prorroga_6m_aprobada: false,
    recurso_incorporado_decreto: false,
    pac_comprometido_pct: 100,
    bienio_pct_aprobado: 0,
    tercer_semestre_comision_rectora_ok: false,
    adicion_solicitada_pct: 0,
    adicion_acumulada_pct: 0,
    prorroga_solicitada_meses: 0,
    vigencias_futuras_bienalidades: 0,
    vigencias_futuras_plan_pct: 0,
    capitulo_independiente_sgr: false,
    valor_contrato_smmlv: config.smmlv_cop > 0 ? Math.round(bac / config.smmlv_cop) : 0,
    rce_contratada_smmlv: 0,
    estabilidad_obra_anios: 5,
    tiene_justificacion_estabilidad: true,
    es_entidad_territorial: true,
    pagos_checks: {
      seguridad_social_arl_parafiscales: false,
      permanencia_discapacidad_dec0287: false,
      fiducia_mercantil_anticipo: false,
      garantia_anticipo_100: false,
      poliza_rce_vigente: false,
    },
    environmental: {
      aplica_sector_ambiental: true,
      cruce_runap_omec_verificado: false,
      alineacion_pomca_verificada: false,
      restriccion_ley_2_1959_despejada: false,
      permisos_car_anla_mads_vigentes: false,
      evidencia_prendimiento_supervivencia: false,
      sin_contabilizar_vivero_como_ev: true,
      observacion_ambiental: 'Creado vía importación masiva SSEC/GESPROY; pendiente validación ambiental.',
    },
    contracts: [],
    contract_additions: [],
    conceptos: [],
    ordenes_verbales: [],
    pagos_fifo: [],
    serie_mensual: [
      {
        mes,
        pv_acumulado: Math.round((pctPlan / 100) * bac),
        ev_acumulado: Math.round((pctReal / 100) * bac),
        ac_devengado_acumulado: Math.round(acDev),
        ac_anticipo_acumulado: Math.round(acAnt),
        pct_planificado: pctPlan,
        pct_fisico_real: pctReal,
      },
    ],
    observacion: row.observacion || 'Proyecto creado desde plantilla SSEC/GESPROY 22 columnas.',
  };
}

function compareDerivedMetrics(
  project: Project,
  declared: DeclaredSsecMetrics | undefined,
  config: SystemConfig,
  smmlvVigencias?: SmmlvVigencia[],
): SsecImportRowDiscrepancy[] {
  if (!declared) return [];
  const discrepancies: SsecImportRowDiscrepancy[] = [];
  const computedRow = buildSsecRow(project, config, smmlvVigencias);

  const checkNum = (
    col: keyof DeclaredSsecMetrics,
    decVal: number | 'N/A' | undefined,
    compVal: number | 'N/A',
    tolerance: number,
  ) => {
    if (decVal === undefined || decVal === 'N/A' || compVal === 'N/A') return;
    if (Math.abs(decVal - compVal) > tolerance) {
      discrepancies.push({
        column: col,
        declared: decVal,
        computed: compVal,
        note: `Diferencia de ${Math.round(decVal - compVal).toLocaleString('es-CO')} frente al motor EVM.`,
      });
    }
  };

  const checkRatio = (col: keyof DeclaredSsecMetrics, decStr: string | undefined, compStr: string) => {
    if (!decStr) return;
    const decN = parseLocaleNumber(decStr);
    const compN = parseLocaleNumber(compStr);
    if (decN !== undefined && compN !== undefined && Math.abs(decN - compN) > 0.01) {
      discrepancies.push({
        column: col,
        declared: decStr,
        computed: compStr,
        note: `Índice declarado (${decStr}) difiere del calculado (${compStr}).`,
      });
    }
  };

  checkNum('ev_cop', declared.ev_cop, computedRow.ev_cop, 100);
  checkRatio('cpi', declared.cpi, computedRow.cpi);
  checkRatio('spi', declared.spi, computedRow.spi);
  checkRatio('csi', declared.csi, computedRow.csi);
  checkRatio('tcpi_bac', declared.tcpi_bac, computedRow.tcpi_bac);
  checkRatio('tcpi_eac', declared.tcpi_eac, computedRow.tcpi_eac);
  checkNum('eac_2_tipico', declared.eac_2_tipico, computedRow.eac_2_tipico, 1000);
  checkNum('vac_cop', declared.vac_cop, computedRow.vac_cop, 1000);
  checkNum(
    'delta_fisico_financiero',
    declared.delta_fisico_financiero,
    computedRow.delta_fisico_financiero,
    0.2,
  );

  if (declared.estado_semaforo && declared.estado_semaforo !== computedRow.estado_semaforo) {
    discrepancies.push({
      column: 'estado_semaforo',
      declared: declared.estado_semaforo,
      computed: computedRow.estado_semaforo,
      note: 'Semáforo declarado no coincide con la evaluación normativa/EVM.',
    });
  }
  if (
    declared.bloqueo_interventoria &&
    declared.bloqueo_interventoria !== computedRow.bloqueo_interventoria
  ) {
    discrepancies.push({
      column: 'bloqueo_interventoria',
      declared: declared.bloqueo_interventoria,
      computed: computedRow.bloqueo_interventoria,
      note: 'El bloqueo de interventoría se rige exclusivamente por el último concepto de interventoría en el sistema.',
    });
  }
  if (declared.alerta_pac_30 && declared.alerta_pac_30 !== computedRow.alerta_pac_30) {
    discrepancies.push({
      column: 'alerta_pac_30',
      declared: declared.alerta_pac_30,
      computed: computedRow.alerta_pac_30,
      note: 'La alerta PAC se calcula desde pac_comprometido_pct en el motor normativo.',
    });
  }

  return discrepancies;
}

/**
 * Conciliación completa UPSERT de las 22 columnas SSEC/GESPROY:
 * crea proyectos nuevos para BPINs inéditos, actualiza los existentes con diffs por campo,
 * y reporta discrepancias entre los valores derivados declarados y el recálculo del motor EVM.
 */
export function reconcileImportRows(
  rows: ImportedProjectPatch[],
  existingProjects: Project[],
  config: SystemConfig,
  smmlvVigencias?: SmmlvVigencia[],
): { projects: Project[]; report: SsecImportReport } {
  const byBpin = new Map(existingProjects.map((p) => [p.codigo_bpin, { ...p }]));
  const rowResults: SsecImportRowResult[] = [];
  const warnings: string[] = [];
  let createdCount = 0;
  let updatedCount = 0;
  let unchangedCount = 0;
  let discrepancyCount = 0;

  for (const row of rows) {
    const existing = byBpin.get(row.codigo_bpin);
    if (!existing) {
      const created = buildNewProjectFromImportRow(row, config);
      const discrepancies = compareDerivedMetrics(
        created,
        row.declared_metrics,
        config,
        smmlvVigencias,
      );
      discrepancyCount += discrepancies.length;
      byBpin.set(created.codigo_bpin, created);
      createdCount++;
      rowResults.push({
        codigo_bpin: created.codigo_bpin,
        action: 'CREATE',
        diffs: [
          { field: 'codigo_bpin', before: null, after: created.codigo_bpin },
          { field: 'bac_cop', before: null, after: created.bac_cop },
          { field: 'pct_fisico_real', before: null, after: created.pct_fisico_real },
          { field: 'ac_devengado_obra', before: null, after: created.ac_devengado_obra },
        ],
        discrepancies,
      });
      continue;
    }

    const diffs: SsecImportFieldDiff[] = [];
    const applyField = <K extends keyof Project>(field: K, nextVal: Project[K] | undefined) => {
      if (nextVal === undefined) return;
      if (existing[field] !== nextVal) {
        diffs.push({
          field: String(field),
          before: (existing[field] as string | number | boolean | null) ?? null,
          after: (nextVal as string | number | boolean | null) ?? null,
        });
        existing[field] = nextVal;
      }
    };

    applyField('nombre_proyecto', row.nombre_proyecto);
    applyField('entidad_ejecutora', row.entidad_ejecutora);
    applyField('mes_corte', row.mes_corte);
    applyField('bac_cop', row.bac_cop);
    applyField('pct_planificado', row.pct_planificado);
    applyField('pct_fisico_real', row.pct_fisico_real);
    applyField('ac_devengado_obra', row.ac_devengado_obra);
    applyField('ac_anticipo_transito', row.ac_anticipo_transito);
    applyField('observacion', row.observacion);

    const discrepancies = compareDerivedMetrics(
      existing,
      row.declared_metrics,
      config,
      smmlvVigencias,
    );
    discrepancyCount += discrepancies.length;

    if (diffs.length > 0) {
      updatedCount++;
      byBpin.set(existing.codigo_bpin, existing);
      rowResults.push({
        codigo_bpin: existing.codigo_bpin,
        action: 'UPDATE',
        diffs,
        discrepancies,
      });
    } else {
      unchangedCount++;
      rowResults.push({
        codigo_bpin: existing.codigo_bpin,
        action: 'UNCHANGED',
        diffs: [],
        discrepancies,
      });
    }
  }

  if (discrepancyCount > 0) {
    warnings.push(
      `Se detectaron ${discrepancyCount} discrepancia(s) entre valores derivados declarados en el archivo y el recálculo oficial del motor EVM/normativo.`,
    );
  }

  return {
    projects: Array.from(byBpin.values()),
    report: {
      createdCount,
      updatedCount,
      unchangedCount,
      discrepancyCount,
      unmatched: [],
      warnings,
      errors: [],
      rows: rowResults,
    },
  };
}
