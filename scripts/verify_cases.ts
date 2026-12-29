import assert from 'node:assert/strict';
import {
  calculateMinRceSmmlv,
  evaluateCompliance,
  evaluateEvm,
  TCPI_MARGIN_TOOLTIP,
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

console.log('VERIFICACION OK — Todos los controles normativos, EVM, festivos y CSV/22 columnas pasaron.');
console.log({
  casoA: { cpi: evmA.cpi, spi: evmA.spi, csi: evmA.csi, semaforo: evmA.estado_semaforo, bloqueo: compA.bloqueo_interventoria },
  casoB: { cpi: evmB.cpi, spi: evmB.spi, dh_publicacion: compB.dias_habiles_publicacion_acto, bloqueo: compB.bloqueo_interventoria, pac30: compB.alerta_pac_30 },
  casoC: { dnp: compC.bloqueo_previo_concepto_dnp, inicio_bloqueado: compC.bloqueo_inicio_ejecucion, dias_cierre_bienal: compC.dias_hasta_cierre_bienal_marzo },
  tcpi102: { tcpi: evm102.tcpi_bac_texto, normal: evm102.tcpi_bac_semaforo, strict: evm102Strict.tcpi_bac_semaforo, margen: evm102.tcpi_bac_alerta_margen },
});
