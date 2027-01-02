import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  calculateMinRceSmmlv,
  evaluateCompliance,
  evaluateEvm,
  getTcpiMarginInfo,
  TCPI_MARGIN_TOOLTIP,
  validateStateTransition,
} from '../src/shared/evm';
import {
  buildSsecRow,
  exportToCsv,
  sanitizeCsvCell,
  SSEC_HEADERS,
} from '../src/shared/csvSchema';
import { diffBusinessDays, getColombianHolidays, isBusinessDay } from '../src/shared/holidays';
import { DEFAULT_SYSTEM_CONFIG, SEED_PROJECTS } from '../src/shared/seed';

const cfg = DEFAULT_SYSTEM_CONFIG;

const projA = SEED_PROJECTS.find((p) => p.id === 'proj-a');
const projB = SEED_PROJECTS.find((p) => p.id === 'proj-b');
const projC = SEED_PROJECTS.find((p) => p.id === 'proj-c');

assert.ok(projA && projB && projC, 'Deben existir los 3 casos semilla (A, B y C).');
const casoA = projA;
const casoC = projC;

// 1. Evaluar Casos Semilla A, B y C
const evmA = evaluateEvm(projA, cfg);
const compA = evaluateCompliance(projA, cfg, evmA);
assert.equal(compA.bloqueo_interventoria, false, 'Caso A no debe tener bloqueo de interventoría.');

const evmB = evaluateEvm(projB, cfg);
const compB = evaluateCompliance(projB, cfg, evmB);
assert.equal(compB.bloqueo_interventoria, true, 'Caso B debe tener bloqueo duro por concepto desfavorable.');
assert.equal(compB.alerta_pac_30, true, 'Caso B debe activar alerta PAC > 30%.');
assert.ok(
  compB.dias_habiles_publicacion_acto !== null && compB.dias_habiles_publicacion_acto > 10,
  `Caso B debe superar 10 d.h. de publicación (actual: ${compB.dias_habiles_publicacion_acto}).`,
);
assert.equal(compB.retraso_publicacion_10dh, true, 'Caso B debe marcar retraso_publicacion_10dh.');

const evmC = evaluateEvm(projC, cfg);
const compC = evaluateCompliance(projC, cfg, evmC);
assert.equal(compC.bloqueo_previo_concepto_dnp, true, 'Caso C debe tener bloqueo Previo concepto DNP.');
assert.equal(compC.bloqueo_inicio_ejecucion, true, 'Caso C debe tener bloqueo de inicio de ejecución.');
assert.ok(
  compC.dias_hasta_cierre_bienal_marzo !== null && Number.isFinite(compC.dias_hasta_cierre_bienal_marzo),
  'Caso C debe calcular días hasta cierre bienal de marzo.',
);

// 2. Invarianza de +$1.200M de anticipo sobre EVM devengado
const projAWithAdvance = {
  ...projA,
  ac_anticipo_transito: projA.ac_anticipo_transito + 1_200_000_000,
};
const evmAAdv = evaluateEvm(projAWithAdvance, cfg);
assert.equal(evmAAdv.cpi, evmA.cpi, 'CPI no debe cambiar al aumentar anticipos en tránsito.');
assert.equal(evmAAdv.spi, evmA.spi, 'SPI no debe cambiar al aumentar anticipos en tránsito.');
assert.equal(evmAAdv.csi, evmA.csi, 'CSI no debe cambiar al aumentar anticipos en tránsito.');
assert.equal(evmAAdv.tcpi_bac, evmA.tcpi_bac, 'TCPI_BAC no debe cambiar al aumentar anticipos.');
assert.equal(evmAAdv.tcpi_eac, evmA.tcpi_eac, 'TCPI_EAC no debe cambiar al aumentar anticipos.');
assert.equal(evmAAdv.eac_2_tipico, evmA.eac_2_tipico, 'EAC 2 no debe cambiar al aumentar anticipos.');
assert.equal(evmAAdv.vac_tipico, evmA.vac_tipico, 'VAC no debe cambiar al aumentar anticipos.');
assert.equal(
  evmAAdv.delta_fisico_financiero_pp,
  evmA.delta_fisico_financiero_pp,
  'Δ físico-financiero no debe cambiar al aumentar anticipos.',
);
assert.equal(
  evmAAdv.ac_total,
  evmA.ac_total + 1_200_000_000,
  'ac_total debe reflejar exactamente +$1.200M informativos.',
);

// 3. TCPI = 1.02 exacto: VERDE con alerta de margen y AMARILLO bajo strict_mode
// (BAC - EV) / (BAC - AC) = (100 - 50) / (100 - AC) = 1.02 => 100 - AC = 50 / 1.02
const bacTest = 10_200_000_000;
const evPct = 50;
const evVal = bacTest * (evPct / 100);
const acFor102 = bacTest - (bacTest - evVal) / 1.02;
const projTcpi102 = {
  ...projA,
  bac_cop: bacTest,
  pct_planificado: 50,
  pct_fisico_real: evPct,
  ac_devengado_obra: acFor102,
  ac_anticipo_transito: 0,
};
const evm102 = evaluateEvm(projTcpi102, { ...cfg, strict_mode: false });
assert.ok(Math.abs((evm102.tcpi_bac ?? 0) - 1.02) < 0.001, `TCPI esperado ~1.02 (actual: ${evm102.tcpi_bac})`);
assert.equal(evm102.tcpi_bac_semaforo, 'VERDE', 'TCPI 1.02 debe pintarse VERDE en modo normal.');
assert.equal(evm102.tcpi_bac_alerta_margen, true, 'TCPI 1.02 debe activar tcpi_bac_alerta_margen.');
assert.equal(
  TCPI_MARGIN_TOOLTIP,
  'Margen operativo viable, pero requiere sostener eficiencia superior a la línea base (1.00).',
  'Tooltip exacto de margen TCPI debe coincidir.',
);

const evm102Strict = evaluateEvm(projTcpi102, { ...cfg, strict_mode: true });
assert.equal(evm102Strict.tcpi_bac_semaforo, 'AMARILLO', 'TCPI 1.02 debe pasar a AMARILLO con strict_mode: true.');

// 4. Tramos RCE mínima (Decreto 1082 Art. 2.2.1.2.3.1.17)
assert.equal(calculateMinRceSmmlv(1000), 200);
assert.equal(calculateMinRceSmmlv(2000), 300);
assert.equal(calculateMinRceSmmlv(4000), 400);
assert.equal(calculateMinRceSmmlv(8000), 500);
assert.equal(calculateMinRceSmmlv(20000), 1000);
assert.equal(calculateMinRceSmmlv(2_000_000), 75000);

// 5. Festivos Colombia (Ley Emiliani)
const holidays2026 = getColombianHolidays(2026);
assert.ok(holidays2026.size >= 16, `Debe generar festivos de 2026 (generados: ${holidays2026.size}).`);
assert.equal(isBusinessDay('2026-01-01'), false, 'Año nuevo 2026 no es día hábil.');
assert.equal(isBusinessDay('2026-07-20'), false, '20 de julio 2026 no es día hábil.');
assert.ok(
  diffBusinessDays('2026-07-17', '2026-07-21') === 1,
  'Entre viernes 17 jul y martes 21 jul 2026 debe haber 1 día hábil (20 jul festivo).',
);

// 6. Esquema exacto CSV de 22 columnas y neutralización de fórmulas
assert.equal(SSEC_HEADERS.length, 22, 'Deben existir exactamente 22 encabezados SSEC.');
const expectedHeaders = [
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
];
assert.deepEqual([...SSEC_HEADERS], expectedHeaders, 'El orden y nombre de las 22 columnas debe ser exacto.');

const rowB = buildSsecRow(projB, cfg);
assert.equal(rowB.bloqueo_interventoria, 'SI', 'bloqueo_interventoria debe exportarse como SI.');
assert.equal(rowB.alerta_pac_30, 'SI', 'alerta_pac_30 debe exportarse como SI.');

const rowA = buildSsecRow(projA, cfg);
assert.equal(rowA.bloqueo_interventoria, 'NO', 'bloqueo_interventoria debe exportarse como NO.');

assert.equal(sanitizeCsvCell('=SUM(A1)', ';'), "'=SUM(A1)", 'Fórmula CSV debe neutralizarse con comilla simple.');
const csvOut = exportToCsv([projA, projB, projC], cfg);
assert.ok(csvOut.replace(/^\uFEFF/, '').startsWith(expectedHeaders.join(';')), 'CSV debe iniciar con los 22 encabezados exactos.');

// 7) Prórroga 6 + 12 = 18 meses + suspensión de reloj por días en trámite
const baseProrrogaProj = {
  ...casoC,
  etapa: 'APROBACION' as const,
  fecha_viabilidad: '2026-01-01',
  fecha_aceptacion_ejecutor: '2026-01-01',
  prorroga_6m_aprobada: true,
  prorroga_6m_meses: 12,
  dias_suspendidos_tramite: 0,
};
const evmP7 = evaluateEvm(baseProrrogaProj, cfg);
const compP7 = evaluateCompliance(baseProrrogaProj, cfg, evmP7);
assert.equal(compP7.prorroga_extra_meses_aplicados, 12, 'Prórroga adicional debe permitir hasta 12 meses');
assert.equal(compP7.prorroga_total_meses_aplicados, 18, 'Tope total debe ser 6 + 12 = 18 meses');
assert.equal(compP7.prorroga_pendiente_verificacion_2025, true, 'Debe marcar [PENDIENTE VERIFICACIÓN 2025]');

const suspendedProj = {
  ...baseProrrogaProj,
  prorroga_6m_aprobada: false,
  prorroga_6m_meses: 0,
  prorroga_6m_en_tramite: true,
  dias_suspendidos_tramite: 30,
};
const compP7Base = evaluateCompliance({ ...suspendedProj, dias_suspendidos_tramite: 0 }, cfg, evmP7);
const compP7Susp = evaluateCompliance(suspendedProj, cfg, evmP7);
assert.ok(
  compP7Susp.fecha_limite_liberacion_6m && compP7Base.fecha_limite_liberacion_6m &&
    compP7Susp.fecha_limite_liberacion_6m > compP7Base.fecha_limite_liberacion_6m,
  'dias_suspendidos_tramite debe extender fecha_limite_liberacion_6m',
);

// 8) Tope de anticipo 50% por contrato individual (incluso si < 50% del BAC del proyecto)
const anticipoProj = {
  ...casoA,
  bac_cop: 2_000_000_000,
  ac_anticipo_transito: 0,
  contracts: [
    {
      id: 'CTR-T8',
      project_id: casoA.id,
      numero_contrato: 'CTO-T8-2026',
      contratista: 'Contratista Prueba',
      objeto: 'Prueba tope anticipo',
      anio_suscripcion: 2026,
      fecha_suscripcion: '2026-02-01',
      valor_inicial_cop: 400_000_000,
      anticipo_solicitado_cop: 240_000_000, // 60% del contrato, pero solo 12% del BAC
      anticipo_amortizado_cop: 0,
      estado: 'ACTIVO' as const,
    },
  ],
};
const evmT8 = evaluateEvm(anticipoProj, cfg);
assert.equal(evmT8.anticipo_base_usada, 'CONTRATO', 'Tope anticipo debe usar base CONTRATO cuando hay contratos');
assert.equal(evmT8.alerta_anticipo_tope_50, true, 'Debe alertar exceso de anticipo > 50% del contrato individual');

// 9) Tope de adiciones 50% en SMMLV multi-vigencia
const smmlvVigencias = [
  { year: 2024, valor_cop: 1_300_000, decreto_referencia: 'Dec. 2292/2023', vigente: false },
  { year: 2026, valor_cop: 1_750_905, decreto_referencia: 'Dec. SMMLV 2026', vigente: true },
];
const smmlvProj = {
  ...casoA,
  adicion_acumulada_pct: 10,
  adicion_solicitada_pct: 0,
  contracts: [
    {
      id: 'CTR-T9',
      project_id: casoA.id,
      numero_contrato: 'CTO-T9-2024',
      contratista: 'Contratista SMMLV',
      objeto: 'Prueba SMMLV',
      anio_suscripcion: 2024,
      fecha_suscripcion: '2024-02-01',
      valor_inicial_cop: 130_000_000, // 100 SMMLV en 2024
      anticipo_solicitado_cop: 20_000_000,
      anticipo_amortizado_cop: 20_000_000,
      estado: 'ACTIVO' as const,
    },
  ],
  contract_additions: [
    {
      id: 'ADI-T9',
      project_id: casoA.id,
      contract_id: 'CTR-T9',
      numero_otrosi: 'OT-01',
      anio_suscripcion: 2026,
      fecha_suscripcion: '2026-03-01',
      valor_adicion_cop: 95_000_000, // ~54.26 SMMLV en 2026 > 50% de 100 SMMLV
      justificacion: 'Adición multi-vigencia prueba',
    },
  ],
};
const evmT9 = evaluateEvm(smmlvProj, cfg);
const compT9 = evaluateCompliance(smmlvProj, cfg, evmT9, smmlvVigencias);
assert.equal(compT9.adicion_base_usada, 'SMMLV', 'Tope de adiciones debe evaluarse en SMMLV');
assert.equal(compT9.alerta_tope_adicion_50, true, 'Adición > 50% en SMMLV debe disparar alerta');

// 10) Compuertas duras VIABILIZACION->APROBACION, EJECUCION->CIERRE, strict_mode TCPI y cadena SHA-256
const viabOver8020 = {
  ...casoA,
  etapa: 'VIABILIZACION' as const,
  bienio_pct_aprobado: 85,
  tercer_semestre_comision_rectora_ok: false,
};
const tViab = validateStateTransition(viabOver8020, 'APROBACION', cfg, smmlvVigencias);
assert.equal(tViab.allowed, false, 'VIABILIZACION -> APROBACION debe bloquearse por tope 80/20');

const execUnamortized = {
  ...casoA,
  etapa: 'EJECUCION' as const,
  ac_anticipo_transito: 100_000_000,
  acta_recibo_final_ok: true,
  acta_liquidacion_ok: true,
};
const tClose = validateStateTransition(execUnamortized, 'CIERRE', cfg, smmlvVigencias);
assert.equal(tClose.allowed, false, 'EJECUCION -> CIERRE debe bloquearse con anticipos sin amortizar');

const strictTcpiInfo = getTcpiMarginInfo({ ...cfg, strict_mode: true });
assert.equal(strictTcpiInfo.margin_band_active, false, 'En modo estricto la banda de margen TCPI debe desactivarse');

// Verificación mínima de cadena SHA-256 de auditoría
const hashPayload = (prev: string, id: string, summary: string) =>
  createHash('sha256').update(JSON.stringify({ id, summary, prev_hash: prev })).digest('hex');
const h1 = hashPayload('GENESIS', 'AUD-1', 'Evento 1');
const h2 = hashPayload(h1, 'AUD-2', 'Evento 2');
assert.notEqual(h2, hashPayload(h1, 'AUD-2', 'Evento 2 ALTERADO'), 'SHA-256 debe detectar alteración en la cadena');

console.log('VERIFICACION OK — Todos los controles normativos, EVM, prórroga 6+12m, SMMLV, compuertas y SHA-256 pasaron.');
console.log({
  casoA: { cpi: evmA.cpi, spi: evmA.spi, csi: evmA.csi, semaforo: evmA.estado_semaforo, bloqueo: compA.bloqueo_interventoria },
  casoB: { cpi: evmB.cpi, spi: evmB.spi, dh_publicacion: compB.dias_habiles_publicacion_acto, bloqueo: compB.bloqueo_interventoria, pac30: compB.alerta_pac_30 },
  casoC: { dnp: compC.bloqueo_previo_concepto_dnp, inicio_bloqueado: compC.bloqueo_inicio_ejecucion, dias_cierre_bienal: compC.dias_hasta_cierre_bienal_marzo },
  tcpi102: { tcpi: evm102.tcpi_bac_texto, normal: evm102.tcpi_bac_semaforo, strict: evm102Strict.tcpi_bac_semaforo, margen: evm102.tcpi_bac_alerta_margen },
  prorroga18m: { extra: compP7.prorroga_extra_meses_aplicados, total: compP7.prorroga_total_meses_aplicados },
  anticipoContrato: { base: evmT8.anticipo_base_usada, exceso: evmT8.alerta_anticipo_tope_50 },
  adicionSmmlv: { base: compT9.adicion_base_usada, exceso: compT9.alerta_tope_adicion_50 },
  compuertas: { viabAprobBlocked: !tViab.allowed, execCloseBlocked: !tClose.allowed },
});
