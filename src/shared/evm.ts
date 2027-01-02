import {
  addCalendarMonths,
  diffBusinessDays,
  diffCalendarDays,
  getNextMonthlyCutoff,
  parseIsoDate,
} from './holidays';
import type {
  AlertItem,
  ComplianceFlags,
  ConceptoDecision,
  ConceptoRecord,
  EvmMetrics,
  Project,
  ProjectStage,
  SemaforoStatus,
  SmmlvVigencia,
  SystemConfig,
  TcpiMarginInfo,
  TransitionValidationResult,
} from './types';

export const TCPI_MARGIN_TOOLTIP =
  'Margen operativo viable, pero requiere sostener eficiencia superior a la línea base (1.00).';

export function getTcpiMarginInfo(config: SystemConfig): TcpiMarginInfo {
  const verdeMax = config.strict_mode ? 1.0 : config.umbrales.tcpi_verde_max;
  const amarilloMax = config.umbrales.tcpi_amarillo_max;
  const marginBandActive = !config.strict_mode && verdeMax > 1.0;

  return {
    strict_mode: config.strict_mode,
    verde_max: verdeMax,
    amarillo_max: amarilloMax,
    margin_band_active: marginBandActive,
    tooltip: config.strict_mode
      ? `Modo estricto activo: Verde requiere TCPI ≤ 1.00; valores en (1.00, ${amarilloMax.toFixed(2)}] se clasifican en Amarillo y > ${amarilloMax.toFixed(2)} en Rojo.`
      : `Margen operativo viable en (1.00, ${verdeMax.toFixed(2)}], pero requiere sostener eficiencia superior a la línea base (1.00). Amarillo en (${verdeMax.toFixed(2)}, ${amarilloMax.toFixed(2)}]; Rojo > ${amarilloMax.toFixed(2)}.`,
  };
}

export const ALLOWED_TRANSITIONS: Record<ProjectStage, readonly ProjectStage[]> = {
  FORMULACION: ['VIABILIZACION', 'LIBERADO_TOTAL', 'CERRADO_SIN_TERMINACION'],
  VIABILIZACION: ['APROBACION', 'FORMULACION', 'LIBERADO_TOTAL', 'CERRADO_SIN_TERMINACION'],
  APROBACION: ['EJECUCION', 'LIBERADO_PARCIAL', 'LIBERADO_TOTAL', 'CERRADO_SIN_TERMINACION'],
  EJECUCION: ['CIERRE', 'LIBERADO_PARCIAL', 'CERRADO_SIN_TERMINACION'],
  LIBERADO_PARCIAL: ['EJECUCION', 'CIERRE', 'LIBERADO_TOTAL', 'CERRADO_SIN_TERMINACION'],
  CIERRE: [],
  LIBERADO_TOTAL: [],
  CERRADO_SIN_TERMINACION: [],
};

const TERMINAL_STAGES: ReadonlySet<ProjectStage> = new Set<ProjectStage>([
  'CIERRE',
  'LIBERADO_TOTAL',
  'CERRADO_SIN_TERMINACION',
]);

function severityRank(status: SemaforoStatus): number {
  if (status === 'ROJO') return 3;
  if (status === 'AMARILLO') return 2;
  return 1;
}

function worstSemaforo(statuses: SemaforoStatus[]): SemaforoStatus {
  let worst: SemaforoStatus = 'VERDE';
  for (const s of statuses) {
    if (severityRank(s) > severityRank(worst)) {
      worst = s;
    }
  }
  return worst;
}

function getLatestConcepto(
  conceptos: ConceptoRecord[],
  rol: 'INTERVENTOR' | 'SUPERVISOR',
): ConceptoRecord | null {
  const matching = conceptos.filter((c) => c.autor_rol === rol);
  if (matching.length === 0) return null;
  const sorted = [...matching].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  return sorted[sorted.length - 1];
}

function addCalendarDaysIso(isoDate: string, days: number): string {
  const dt = parseIsoDate(isoDate);
  dt.setUTCDate(dt.getUTCDate() + Math.round(days));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function lookupSmmlvForYear(
  year: number,
  smmlvVigencias?: SmmlvVigencia[],
): number | null {
  if (!smmlvVigencias || smmlvVigencias.length === 0) return null;
  const exact = smmlvVigencias.find((v) => v.year === year);
  if (exact && exact.valor_cop > 0) return exact.valor_cop;
  return null;
}

export function calculateMinRceSmmlv(valorContratoSmmlv: number): number {
  const v = Math.max(0, valorContratoSmmlv);
  if (v <= 1500) return 200;
  if (v <= 2500) return 300;
  if (v <= 5000) return 400;
  if (v <= 10000) return 500;
  return Math.min(0.05 * v, 75000);
}

/**
 * Motor de Valor Ganado (EVM) conforme a /docs/reglas_sgr.md (v2.0).
 * Base obligatoria de cálculo para CV, CPI, CSI, TCPI_BAC, TCPI_EAC, EAC 1–3, VAC, ETC y Δ:
 * estrictamente `ac_devengado_obra`. Los anticipos en tránsito se reportan por separado.
 * El tope de anticipo (50%) se calcula por contrato individual (Ley 80/1993 Art. 40 Par.)
 * cuando existen contratos registrados; en ausencia de estos se reporta `BAC_FALLBACK`.
 */
export function evaluateEvm(project: Project, config: SystemConfig): EvmMetrics {
  const u = config.umbrales;
  const bac = Math.max(0, Number(project.bac_cop) || 0);
  const pctPlan = Math.max(0, Number(project.pct_planificado) || 0);
  const pctReal = Math.max(0, Number(project.pct_fisico_real) || 0);

  const pv = (pctPlan / 100) * bac;
  const evRaw = (pctReal / 100) * bac;
  const ev = Math.min(bac, Math.max(0, evRaw));

  const acDevengado = Math.max(0, Number(project.ac_devengado_obra) || 0);
  const acAnticipo = Math.max(0, Number(project.ac_anticipo_transito) || 0);
  const acTotal = acDevengado + acAnticipo;

  const pctFinancieroDevengado = bac > 0 ? (acDevengado / bac) * 100 : 0;
  const pctFinancieroTotal = bac > 0 ? (acTotal / bac) * 100 : 0;

  const sv = ev - pv;
  const cv = ev - acDevengado;

  const spi = pv > 0 ? ev / pv : null;
  const cpi = acDevengado > 0 ? ev / acDevengado : null;
  const csi = cpi !== null && spi !== null ? cpi * spi : null;

  const eac1 = acDevengado + (bac - ev);
  const eac2 = cpi !== null && cpi > 0 ? bac / cpi : null;
  const eac3 = csi !== null && csi > 0 ? acDevengado + (bac - ev) / csi : null;

  const etcTipico = eac2 !== null ? eac2 - acDevengado : null;
  const vacTipico = eac2 !== null ? bac - eac2 : null;

  const remainingFundsBac = bac - acDevengado;
  const tcpiBac = remainingFundsBac > 0 ? (bac - ev) / remainingFundsBac : null;

  const remainingFundsEac = eac2 !== null ? eac2 - acDevengado : null;
  const tcpiEac =
    remainingFundsEac !== null && remainingFundsEac > 0
      ? (bac - ev) / remainingFundsEac
      : null;

  const deltaPp = pctReal - pctFinancieroDevengado;
  const deltaTotalConAnticipoPp = pctReal - pctFinancieroTotal;

  const spiSemaforo: SemaforoStatus =
    spi === null
      ? 'AMARILLO'
      : spi >= u.spi_verde_min
        ? 'VERDE'
        : spi >= u.spi_amarillo_min
          ? 'AMARILLO'
          : 'ROJO';

  const cpiSemaforo: SemaforoStatus =
    cpi === null
      ? 'AMARILLO'
      : cpi >= u.cpi_verde_min
        ? 'VERDE'
        : cpi >= u.cpi_amarillo_min
          ? 'AMARILLO'
          : 'ROJO';

  // CSI: estrictamente > 0.90 Verde, [0.80, 0.90] Amarillo, < 0.80 Rojo
  const csiSemaforo: SemaforoStatus =
    csi === null
      ? 'AMARILLO'
      : csi > u.csi_verde_min
        ? 'VERDE'
        : csi >= u.csi_amarillo_min
          ? 'AMARILLO'
          : 'ROJO';

  // TCPI sin zonas muertas: strict_mode baja el techo Verde a 1.00 y recalibra alerta de margen
  const tcpiVerdeMax = config.strict_mode ? 1.0 : u.tcpi_verde_max;

  const tcpiBacSemaforo: SemaforoStatus =
    tcpiBac === null
      ? 'ROJO'
      : tcpiBac <= tcpiVerdeMax
        ? 'VERDE'
        : tcpiBac <= u.tcpi_amarillo_max
          ? 'AMARILLO'
          : 'ROJO';

  const tcpiBacAlertaMargen =
    !config.strict_mode && tcpiBac !== null && tcpiBac > 1.0 && tcpiBac <= tcpiVerdeMax;

  const tcpiEacSemaforo: SemaforoStatus =
    tcpiEac === null
      ? 'AMARILLO'
      : tcpiEac <= tcpiVerdeMax
        ? 'VERDE'
        : tcpiEac <= u.tcpi_amarillo_max
          ? 'AMARILLO'
          : 'ROJO';

  const tcpiEacAlertaMargen =
    !config.strict_mode && tcpiEac !== null && tcpiEac > 1.0 && tcpiEac <= tcpiVerdeMax;

  const deltaSemaforo: SemaforoStatus =
    deltaPp >= u.delta_verde_min_pp
      ? 'VERDE'
      : deltaPp >= u.delta_amarillo_min_pp
        ? 'AMARILLO'
        : 'ROJO';

  const estadoSemaforo = worstSemaforo([
    cpiSemaforo,
    spiSemaforo,
    csiSemaforo,
    tcpiBacSemaforo,
    deltaSemaforo,
  ]);

  // Tope de anticipo (50%): estrictamente sobre el valor de cada contrato individual
  // (Ley 80 de 1993 Art. 40 Par.). Si no hay contratos registrados, usa fallback sobre BAC.
  const anticipoPctSobreBac = bac > 0 ? (acAnticipo / bac) * 100 : 0;
  const contracts = project.contracts ?? [];
  let anticipoBaseUsada: 'CONTRATO' | 'BAC_FALLBACK' = 'BAC_FALLBACK';
  let anticipoMaxPctContrato: number | undefined;
  const contratosConExcesoAnticipo: string[] = [];
  let alertaAnticipoTope50 = anticipoPctSobreBac > config.topes.anticipo_max_pct;

  if (contracts.length > 0) {
    anticipoBaseUsada = 'CONTRATO';
    let maxPct = 0;
    for (const c of contracts) {
      const valContrato = Math.max(0, Number(c.valor_inicial_cop) || 0);
      const antContrato = Math.max(0, Number(c.anticipo_solicitado_cop) || 0);
      if (valContrato > 0) {
        const pct = (antContrato / valContrato) * 100;
        if (pct > maxPct) maxPct = pct;
        if (pct > config.topes.anticipo_max_pct) {
          contratosConExcesoAnticipo.push(
            `${c.numero_contrato} (${pct.toFixed(1)}% sobre ${Math.round(valContrato).toLocaleString('es-CO')} COP)`,
          );
        }
      } else if (antContrato > 0) {
        contratosConExcesoAnticipo.push(`${c.numero_contrato} (valor inicial 0 con anticipo > 0)`);
      }
    }
    anticipoMaxPctContrato = maxPct;
    alertaAnticipoTope50 = contratosConExcesoAnticipo.length > 0;
  }

  return {
    bac,
    pv,
    ev,
    ac_devengado: acDevengado,
    ac_anticipo: acAnticipo,
    ac_total: acTotal,
    pct_planificado: pctPlan,
    pct_fisico_real: pctReal,
    pct_financiero_devengado: pctFinancieroDevengado,
    pct_financiero_total: pctFinancieroTotal,
    sv,
    cv,
    spi,
    spi_texto: spi !== null ? spi.toFixed(3) : 'N/A',
    spi_semaforo: spiSemaforo,
    cpi,
    cpi_texto: cpi !== null ? cpi.toFixed(3) : 'N/A',
    cpi_semaforo: cpiSemaforo,
    csi,
    csi_texto: csi !== null ? csi.toFixed(3) : 'N/A',
    csi_semaforo: csiSemaforo,
    eac_1_plan: eac1,
    eac_2_tipico: eac2,
    eac_2_texto: eac2 !== null ? Math.round(eac2).toLocaleString('es-CO') : 'N/A',
    eac_3_compuesto: eac3,
    eac_3_texto: eac3 !== null ? Math.round(eac3).toLocaleString('es-CO') : 'N/A',
    etc_tipico: etcTipico,
    vac_tipico: vacTipico,
    tcpi_bac: tcpiBac,
    tcpi_bac_texto: tcpiBac !== null ? tcpiBac.toFixed(3) : 'EXCEDIDO / N/A',
    tcpi_bac_semaforo: tcpiBacSemaforo,
    tcpi_bac_alerta_margen: tcpiBacAlertaMargen,
    tcpi_eac: tcpiEac,
    tcpi_eac_texto: tcpiEac !== null ? tcpiEac.toFixed(3) : 'N/A',
    tcpi_eac_semaforo: tcpiEacSemaforo,
    tcpi_eac_alerta_margen: tcpiEacAlertaMargen,
    delta_fisico_financiero_pp: deltaPp,
    delta_semaforo: deltaSemaforo,
    delta_total_con_anticipo_pp: deltaTotalConAnticipoPp,
    estado_semaforo: estadoSemaforo,
    anticipo_pct_sobre_bac: anticipoPctSobreBac,
    anticipo_max_pct_contrato: anticipoMaxPctContrato,
    contratos_con_exceso_anticipo:
      contratosConExcesoAnticipo.length > 0 ? contratosConExcesoAnticipo : undefined,
    anticipo_base_usada: anticipoBaseUsada,
    alerta_anticipo_tope_50: alertaAnticipoTope50,
  };
}

function getNextBiennialMarchClose(refIso: string): string {
  const ref = parseIsoDate(refIso);
  const year = ref.getUTCFullYear();
  const march31ThisYear = `${year}-03-31`;
  if (diffCalendarDays(refIso, march31ThisYear) >= 0) {
    return march31ThisYear;
  }
  return `${year + 1}-03-31`;
}

/**
 * Evaluador normativo de plazos fatales, bloqueos duros, topes fiscales (SMMLV multi-año
 * y anticipo por contrato) y alertas ambientales.
 */
export function evaluateCompliance(
  project: Project,
  config: SystemConfig,
  evm?: EvmMetrics,
  smmlvVigencias?: SmmlvVigencia[],
): ComplianceFlags {
  const refIso = project.fecha_corte || config.fecha_referencia_sistema;
  const computedEvm = evm ?? evaluateEvm(project, config);
  const alerts: AlertItem[] = [];
  const razonesEjecucion: string[] = [];
  const razonesPago: string[] = [];
  const razonesOtrosi: string[] = [];

  // 1. Conceptos vigentes (INTERVENTOR y SUPERVISOR)
  const latestInt = getLatestConcepto(project.conceptos, 'INTERVENTOR');
  const latestSup = getLatestConcepto(project.conceptos, 'SUPERVISOR');

  const conceptoInt: ConceptoDecision = latestInt ? latestInt.decision : 'PENDIENTE';
  const conceptoSup: ConceptoDecision = latestSup ? latestSup.decision : 'PENDIENTE';

  const bloqueoInterventoria = conceptoInt === 'DESFAVORABLE';
  const conflictoSupInt =
    conceptoInt !== 'PENDIENTE' &&
    conceptoSup !== 'PENDIENTE' &&
    conceptoInt !== conceptoSup;

  if (bloqueoInterventoria) {
    const msg =
      'Concepto desfavorable vigente de interventoría externa: bloquea pagos SPGR y modificaciones contractuales.';
    razonesPago.push(msg);
    razonesOtrosi.push(msg);
    alerts.push({
      codigo: 'BLOQ_INT',
      severidad: 'ROJO',
      titulo: 'Bloqueo vinculante por interventoría',
      detalle: msg,
      cita_legal: 'Ley 80/1993 Art. 53; Ley 1474/2011 Arts. 82–84; CCE-GCO-MA-03 Num. 2.4',
    });
  }

  if (conflictoSupInt) {
    alerts.push({
      codigo: 'CONFLICTO_SUP_INT',
      severidad: 'AMARILLO',
      titulo: 'Discrepancia supervisión vs. interventoría',
      detalle: `El interventor emitió concepto ${conceptoInt} mientras el supervisor registró ${conceptoSup}. Revise alcance técnico antes de suscribir el otrosí.`,
      cita_legal: 'Ley 1474/2011 Art. 83; CCE-GCO-MA-03 Num. 1.6',
    });
  }

  // 2. Disparador PAC > 30% no comprometido
  const pacNoComprometidoPct = Math.max(0, 100 - (Number(project.pac_comprometido_pct) || 0));
  const alertaPac30 = pacNoComprometidoPct > config.topes.pac_alerta_pct;
  if (alertaPac30) {
    alerts.push({
      codigo: 'PAC_30',
      severidad: 'ROJO',
      titulo: `Alerta PAC: ${pacNoComprometidoPct.toFixed(1)}% sin comprometer`,
      detalle: `Supera el umbral de ${config.topes.pac_alerta_pct}% no comprometido; evalúe ajuste o liberación parcial en PIIP/SSEC. [PENDIENTE VERIFICACIÓN 2025]`,
      cita_legal: 'Dec. 1821/2020 Art. 1.2.10.6.2.2; Ley 2056/2020 Arts. 174, 176 y 178',
    });
  }

  // 3. Reloj de liberación automática (6 meses base + hasta 12 meses de prórroga = 18 meses máximo)
  let fechaLimite6m: string | null = null;
  let diasHasta6m: number | null = null;
  let reloj6mVencido = false;
  let prorrogaExtraMesesAplicados = 0;
  let prorrogaTotalMesesAplicados = config.topes.meses_liberacion_automatica;
  const maxExtraMeses = config.topes.prorroga_liberacion_max_meses ?? 12;
  const diasSuspendidosTramite = Math.max(0, Math.round(Number(project.dias_suspendidos_tramite) || 0));
  const prorrogaExtraSolicitados =
    project.prorroga_6m_aprobada && project.prorroga_6m_meses
      ? Math.min(maxExtraMeses, Math.max(0, project.prorroga_6m_meses))
      : 0;
  const prorrogaPendienteVerificacion = Boolean(
    project.prorroga_6m_en_tramite || diasSuspendidosTramite > 0 || prorrogaExtraSolicitados > 0,
  );

  if (project.fecha_publicacion_acto) {
    prorrogaExtraMesesAplicados = prorrogaExtraSolicitados;
    const maxTotalMeses = config.topes.meses_liberacion_automatica + maxExtraMeses; // 6 + 12 = 18
    prorrogaTotalMesesAplicados = Math.min(
      maxTotalMeses,
      config.topes.meses_liberacion_automatica + prorrogaExtraMesesAplicados,
    );
    const fechaBase = addCalendarMonths(project.fecha_publicacion_acto, prorrogaTotalMesesAplicados);
    fechaLimite6m =
      diasSuspendidosTramite > 0 ? addCalendarDaysIso(fechaBase, diasSuspendidosTramite) : fechaBase;
    diasHasta6m = diffCalendarDays(refIso, fechaLimite6m);
    reloj6mVencido = !project.apertura_secop_acreditada && diasHasta6m < 0;

    if (prorrogaPendienteVerificacion) {
      alerts.push({
        codigo: 'PRORROGA_TRAMITE_2025',
        severidad: 'INFO',
        titulo: 'Prórroga / días suspendidos [PENDIENTE VERIFICACIÓN 2025]',
        detalle: `Prórroga aprobada: +${prorrogaExtraMesesAplicados} mes(es); solicitud ${project.prorroga_6m_en_tramite ? 'en trámite' : 'no activa'}${project.fecha_radicacion_prorroga ? ` (radicada ${project.fecha_radicacion_prorroga})` : ''}; días de suspensión registrados: ${diasSuspendidosTramite}. El tope 6+12=18 meses y la suspensión automática del reloj se mantienen sujetos a cotejo literal del Acuerdo Único CR 2025-07-15 Art. 4.5.2.7.`,
        cita_legal: 'Acuerdo Único CR (act. 15-Jul-2025) Art. 4.5.2.7 [PENDIENTE VERIFICACIÓN 2025]',
      });
    }

    if (!project.apertura_secop_acreditada) {
      if (reloj6mVencido) {
        alerts.push({
          codigo: 'LIB_6M_VENCIDO',
          severidad: 'ROJO',
          titulo: 'Plazo fatal de liberación automática vencido',
          detalle: `Venció el ${fechaLimite6m} (plazo aplicado: ${prorrogaTotalMesesAplicados} meses${diasSuspendidosTramite > 0 ? ` + ${diasSuspendidosTramite} días suspendidos` : ''}) sin apertura acreditada en SECOP II.`,
          cita_legal:
            'Ley 2056/2020 Art. 37; Dec. 1821/2020 Art. 1.2.1.2.22; Acuerdo Único CR Arts. 4.5.2.1–4.5.2.8',
        });
      } else if (diasHasta6m <= 30) {
        alerts.push({
          codigo: 'LIB_6M_CRITICO',
          severidad: 'ROJO',
          titulo: `Liberación automática en ${diasHasta6m} días calendario`,
          detalle: `Fecha límite: ${fechaLimite6m} (${prorrogaTotalMesesAplicados} meses${diasSuspendidosTramite > 0 ? ` + ${diasSuspendidosTramite} d. susp.` : ''}). Prevalece la apertura del proceso de selección en SECOP II.`,
          cita_legal:
            'Ley 2056/2020 Art. 37; Dec. 1821/2020 Art. 1.2.1.2.22; Acuerdo Único CR Arts. 4.5.2.1–4.5.2.8',
        });
      } else if (diasHasta6m <= 60) {
        alerts.push({
          codigo: 'LIB_6M_ALERTA',
          severidad: 'AMARILLO',
          titulo: `Liberación automática próxima (${diasHasta6m} días)`,
          detalle: `Fecha límite: ${fechaLimite6m}. Acredite apertura en SECOP II o trámite de prórroga (máx. +${maxExtraMeses} meses, total ${maxTotalMeses}).`,
          cita_legal: 'Ley 2056/2020 Art. 37; Dec. 1821/2020 Art. 1.2.1.2.22',
        });
      }
    }
  }

  // 4. Anti-retraso publicación acto (10 d.h. desde firma)
  let diasHabilesPublicacion: number | null = null;
  let retrasoPublicacion10dh = false;
  if (project.fecha_firma_acto && project.fecha_publicacion_acto) {
    diasHabilesPublicacion = diffBusinessDays(
      project.fecha_firma_acto,
      project.fecha_publicacion_acto,
    );
    retrasoPublicacion10dh =
      diasHabilesPublicacion > config.topes.dias_habiles_publicacion_acto;
    if (retrasoPublicacion10dh) {
      alerts.push({
        codigo: 'RET_PUB_10DH',
        severidad: 'AMARILLO',
        titulo: `Retraso publicación acto (${diasHabilesPublicacion} d.h.)`,
        detalle: `Excedió el término de ${config.topes.dias_habiles_publicacion_acto} días hábiles entre firma (${project.fecha_firma_acto}) y publicación (${project.fecha_publicacion_acto}).`,
        cita_legal: 'Dec. 1821/2020 Art. 1.2.1.2.30',
      });
    }
  }

  // 5. Cierre bienal territoriales (31 de marzo)
  const fechaCierreBienal = getNextBiennialMarchClose(refIso);
  const diasHastaCierreBienal = diffCalendarDays(refIso, fechaCierreBienal);
  const riesgoCierreBienal =
    project.es_entidad_territorial &&
    !project.recurso_incorporado_decreto &&
    diasHastaCierreBienal <= 45;

  if (riesgoCierreBienal) {
    alerts.push({
      codigo: 'CIERRE_BIENAL',
      severidad: 'ROJO',
      titulo: `Cierre bienal en ${diasHastaCierreBienal} días (${fechaCierreBienal})`,
      detalle:
        'Recurso sin incorporación por decreto al capítulo presupuestal independiente SGR antes del 31 de marzo.',
      cita_legal: 'Dec. 1821/2020 Arts. 2.1.1.7.3 y 2.1.1.8.5',
    });
  }

  // 6. Corte mensual SSEC/GESPROY (primeros 15 días calendario o hábiles)
  const nextCutoff = getNextMonthlyCutoff(
    refIso,
    config.tipo_dia_corte_mensual,
    config.topes.dias_corte_mensual,
  );

  // 7. Topes contractuales y presupuestales
  const alertaModificacionUnilateral20 =
    project.adicion_solicitada_pct >= config.topes.modificacion_unilateral_pct;
  if (alertaModificacionUnilateral20) {
    alerts.push({
      codigo: 'MOD_UNI_20',
      severidad: 'AMARILLO',
      titulo: `Adición ≥ ${config.topes.modificacion_unilateral_pct}%: facultad de renuncia`,
      detalle: `La modificación solicitada (${project.adicion_solicitada_pct}%) habilita al contratista a renunciar a continuar si es unilateral.`,
      cita_legal: 'Ley 80/1993 Art. 16',
    });
  }

  // Tope de adiciones (50%): convertir valor inicial y cada adición a SMMLV de su vigencia
  // (Ley 80/1993 Art. 40 Par.). Fallback nominal explícito si no hay contratos o tabla SMMLV.
  const contracts = project.contracts ?? [];
  const additions = project.contract_additions ?? [];
  let adicionBaseUsada: 'SMMLV' | 'NOMINAL_FALLBACK' = 'NOMINAL_FALLBACK';
  let valorInicialSmmlv: number | undefined;
  let adicionTotalSmmlv: number | undefined;
  let adicionSmmlvPct: number | undefined;
  let alertaTopeAdicion50 = false;

  if (contracts.length > 0 && smmlvVigencias && smmlvVigencias.length > 0) {
    let allYearsFound = true;
    let sumInitSmmlv = 0;
    let sumAddSmmlv = 0;
    let perContractExceeded = false;
    const exceededContracts: string[] = [];

    for (const c of contracts) {
      const smmlvYear = lookupSmmlvForYear(c.anio_suscripcion, smmlvVigencias);
      const initSmmlv =
        c.valor_inicial_smmlv && c.valor_inicial_smmlv > 0
          ? c.valor_inicial_smmlv
          : smmlvYear
            ? c.valor_inicial_cop / smmlvYear
            : null;
      if (initSmmlv === null || initSmmlv <= 0) {
        allYearsFound = false;
        break;
      }
      sumInitSmmlv += initSmmlv;

      let cAddSmmlv = 0;
      for (const add of additions.filter((a) => a.contract_id === c.id)) {
        const addSmmlvYear = lookupSmmlvForYear(add.anio_suscripcion, smmlvVigencias);
        const addVal =
          add.valor_adicion_smmlv && add.valor_adicion_smmlv > 0
            ? add.valor_adicion_smmlv
            : addSmmlvYear
              ? add.valor_adicion_cop / addSmmlvYear
              : null;
        if (addVal === null) {
          allYearsFound = false;
          break;
        }
        cAddSmmlv += addVal;
      }
      if (!allYearsFound) break;

      // Incorporar adición solicitada si existe sobre valor inicial SMMLV (prorrateada)
      const requestedSmmlv =
        project.adicion_solicitada_pct > 0 && additions.length === 0
          ? (project.adicion_solicitada_pct / 100) * initSmmlv
          : 0;
      const totalCAdd = cAddSmmlv + requestedSmmlv;
      sumAddSmmlv += totalCAdd;

      const cPct = (totalCAdd / initSmmlv) * 100;
      if (cPct > config.topes.adicion_sgr_max_pct) {
        perContractExceeded = true;
        exceededContracts.push(`${c.numero_contrato} (${cPct.toFixed(1)}% en SMMLV)`);
      }
    }

    if (allYearsFound && sumInitSmmlv > 0) {
      adicionBaseUsada = 'SMMLV';
      valorInicialSmmlv = Number(sumInitSmmlv.toFixed(2));
      adicionTotalSmmlv = Number(sumAddSmmlv.toFixed(2));
      adicionSmmlvPct = Number(((sumAddSmmlv / sumInitSmmlv) * 100).toFixed(2));
      alertaTopeAdicion50 =
        perContractExceeded || adicionSmmlvPct > config.topes.adicion_sgr_max_pct;

      if (alertaTopeAdicion50) {
        const msg = `Adición acumulada en SMMLV (${adicionTotalSmmlv} / ${valorInicialSmmlv} SMMLV = ${adicionSmmlvPct}%) supera el tope legal del ${config.topes.adicion_sgr_max_pct}%${exceededContracts.length > 0 ? `: ${exceededContracts.join(', ')}` : ''}.`;
        razonesOtrosi.push(msg);
        alerts.push({
          codigo: 'TOPE_ADIC_50',
          severidad: 'ROJO',
          titulo: 'Tope máximo de adición superado (>50% en SMMLV)',
          detalle: msg,
          cita_legal: 'Ley 80/1993 Art. 40 Par.',
        });
      }
    }
  }

  if (adicionBaseUsada === 'NOMINAL_FALLBACK') {
    const adicionTotalPct = project.adicion_acumulada_pct + project.adicion_solicitada_pct;
    alertaTopeAdicion50 = adicionTotalPct > config.topes.adicion_sgr_max_pct;
    if (alertaTopeAdicion50) {
      const msg = `La adición acumulada nominal (${adicionTotalPct.toFixed(1)}%) supera el tope del ${config.topes.adicion_sgr_max_pct}% (sin desglose contractual/SMMLV multi-vigencia; valide manualmente en SMMLV de cada año).`;
      razonesOtrosi.push(msg);
      alerts.push({
        codigo: 'TOPE_ADIC_50',
        severidad: 'ROJO',
        titulo: 'Tope máximo de adición superado (>50% nominal fallback)',
        detalle: msg,
        cita_legal: 'Ley 80/1993 Art. 40 Par.',
      });
    } else if (project.adicion_acumulada_pct > 0 || project.adicion_solicitada_pct > 0) {
      alerts.push({
        codigo: 'ADIC_NOMINAL_FALLBACK',
        severidad: 'INFO',
        titulo: 'Adición evaluada en modo nominal (sin tabla SMMLV/contratos)',
        detalle:
          'Registre contratos y adiciones con año de suscripción para convertir automáticamente a SMMLV históricos según Ley 80/1993 Art. 40 Par.',
        cita_legal: 'Ley 80/1993 Art. 40 Par.',
      });
    }
  }

  const alertaBienio8020 =
    project.bienio_pct_aprobado > config.topes.bienal_techo_inicial_pct &&
    !project.tercer_semestre_comision_rectora_ok;
  if (alertaBienio8020) {
    alerts.push({
      codigo: 'BIENIO_80_20',
      severidad: 'AMARILLO',
      titulo: 'Exceso regla 80/20 sin aval de Comisión Rectora',
      detalle: `Aprobado ${project.bienio_pct_aprobado}% > ${config.topes.bienal_techo_inicial_pct}% inicial sin determinación favorable de tercer semestre. [PENDIENTE VERIFICACIÓN 2025]`,
      cita_legal: 'Dec. 1821/2020 Art. 2.1.1.5.2',
    });
  }

  const alertaVigenciasFuturas =
    project.vigencias_futuras_bienalidades > config.topes.vigencias_futuras_max_bienios ||
    project.vigencias_futuras_plan_pct > config.topes.vigencias_futuras_plan_max_pct;
  if (alertaVigenciasFuturas) {
    alerts.push({
      codigo: 'VIG_FUTURAS',
      severidad: 'ROJO',
      titulo: 'Tope de vigencias futuras excedido',
      detalle: `Bienalidades: ${project.vigencias_futuras_bienalidades}/${config.topes.vigencias_futuras_max_bienios}; % Plan de Recursos: ${project.vigencias_futuras_plan_pct}%/${config.topes.vigencias_futuras_plan_max_pct}%.`,
      cita_legal: 'Ley 2056/2020; Dec. 1821/2020 (Vigencias Futuras SGR)',
    });
  }

  if (computedEvm.alerta_anticipo_tope_50) {
    const detalleAnticipo =
      computedEvm.anticipo_base_usada === 'CONTRATO' &&
      computedEvm.contratos_con_exceso_anticipo?.length
        ? `Contratos que exceden el ${config.topes.anticipo_max_pct}% del valor individual del contrato: ${computedEvm.contratos_con_exceso_anticipo.join('; ')}.`
        : `Anticipo en tránsito representa ${computedEvm.anticipo_pct_sobre_bac.toFixed(1)}% del BAC (fallback sin contratos registrados).`;
    alerts.push({
      codigo: 'ANT_TOPE_50',
      severidad: 'ROJO',
      titulo: `Anticipo excede el ${config.topes.anticipo_max_pct}%`,
      detalle: detalleAnticipo,
      cita_legal: 'Ley 80/1993 Art. 40 Par.',
    });
  }

  // 8. Garantía RCE mínima en SMMLV
  const rceMinimaSmmlv = calculateMinRceSmmlv(project.valor_contrato_smmlv);
  const rceInsuficiente = project.rce_contratada_smmlv < rceMinimaSmmlv;
  if (rceInsuficiente) {
    const msg = `RCE contratada (${project.rce_contratada_smmlv} SMMLV) inferior al mínimo legal (${rceMinimaSmmlv} SMMLV).`;
    razonesEjecucion.push(msg);
    alerts.push({
      codigo: 'RCE_INSUF',
      severidad: 'ROJO',
      titulo: 'Cobertura RCE insuficiente',
      detalle: msg,
      cita_legal: 'Dec. 1082/2015 Art. 2.2.1.2.3.1.17',
    });
  }

  // 9. Checklist ambiental / forestal
  const env = project.environmental;
  const alertaAmbientalIncompleta =
    env.aplica_sector_ambiental &&
    (!env.cruce_runap_omec_verificado ||
      !env.alineacion_pomca_verificada ||
      !env.restriccion_ley_2_1959_despejada ||
      !env.permisos_car_anla_mads_vigentes ||
      !env.evidencia_prendimiento_supervivencia ||
      !env.sin_contabilizar_vivero_como_ev);

  if (alertaAmbientalIncompleta) {
    const faltantes: string[] = [];
    if (!env.cruce_runap_omec_verificado) faltantes.push('cruce RUNAP/OMEC');
    if (!env.alineacion_pomca_verificada) faltantes.push('alineación POMCA');
    if (!env.restriccion_ley_2_1959_despejada) faltantes.push('restricción Ley 2ª de 1959');
    if (!env.permisos_car_anla_mads_vigentes) faltantes.push('permisos CAR/ANLA/MADS');
    if (!env.evidencia_prendimiento_supervivencia)
      faltantes.push('evidencia de prendimiento/supervivencia');
    if (!env.sin_contabilizar_vivero_como_ev)
      faltantes.push('depuración de material en vivero fuera de EV');

    const msg = `Requisitos ambientales pendientes: ${faltantes.join(', ')}.`;
    if (!env.permisos_car_anla_mads_vigentes || !env.restriccion_ley_2_1959_despejada) {
      razonesEjecucion.push(msg);
    }
    alerts.push({
      codigo: 'AMB_PENDIENTE',
      severidad:
        !env.permisos_car_anla_mads_vigentes || !env.restriccion_ley_2_1959_despejada
          ? 'ROJO'
          : 'AMARILLO',
      titulo: 'Validación ambiental / forestal incompleta',
      detalle: msg,
      cita_legal: 'Acuerdo Único CR Arts. 6.1.1–6.1.5; Ley 2ª de 1959',
    });
  }

  // 10. Bloqueo duro por leyenda "Previo concepto DNP"
  const bloqueoDnp = project.leyenda_previo_concepto_dnp;
  if (bloqueoDnp) {
    const msg = 'Proyecto bloqueado por leyenda "Previo concepto DNP" (Dec. 1082/2015).';
    razonesEjecucion.push(msg);
    razonesPago.push(msg);
    alerts.push({
      codigo: 'PREVIO_DNP',
      severidad: 'ROJO',
      titulo: 'Bloqueo "Previo concepto DNP"',
      detalle: msg,
      cita_legal: 'Dec. 1082/2015 Art. 2.2.6.7.4 / Art. 2.2.6.3.7',
    });
  }

  // 11. Verificaciones obligatorias para pagos recurrentes
  const pc = project.pagos_checks;
  if (!pc.seguridad_social_arl_parafiscales) {
    razonesPago.push('Falta acreditar pagos al día de Seguridad Social, ARL y parafiscales.');
  }
  if (!pc.permanencia_discapacidad_dec0287) {
    razonesPago.push('Falta verificación de permanencia de inclusión laboral (Dec. 0287/2026).');
  }
  if (project.ac_anticipo_transito > 0) {
    if (!pc.fiducia_mercantil_anticipo) {
      razonesPago.push('Anticipo requiere fiducia mercantil / patrimonio autónomo constituido.');
    }
    if (!pc.garantia_anticipo_100) {
      razonesPago.push('Anticipo requiere garantía de buen manejo por el 100% de su valor.');
    }
  }
  if (!pc.poliza_rce_vigente) {
    razonesEjecucion.push('Póliza RCE sin acreditar vigencia.');
  }

  // 12. Decreto de incorporación para otrosíes con adición
  if (!project.recurso_incorporado_decreto && project.adicion_solicitada_pct > 0) {
    razonesOtrosi.push(
      'Falta decreto de incorporación al capítulo presupuestal independiente SGR.',
    );
  }

  const semaforoNormativo: SemaforoStatus = alerts.some((a) => a.severidad === 'ROJO')
    ? 'ROJO'
    : alerts.some((a) => a.severidad === 'AMARILLO')
      ? 'AMARILLO'
      : 'VERDE';

  return {
    concepto_interventoria_vigente: conceptoInt,
    concepto_supervisor_vigente: conceptoSup,
    bloqueo_interventoria: bloqueoInterventoria,
    conflicto_supervision_interventoria: conflictoSupInt,
    alerta_pac_30: alertaPac30,
    dias_hasta_liberacion_6m: diasHasta6m,
    fecha_limite_liberacion_6m: fechaLimite6m,
    reloj_6m_vencido: reloj6mVencido,
    dias_habiles_publicacion_acto: diasHabilesPublicacion,
    retraso_publicacion_10dh: retrasoPublicacion10dh,
    dias_hasta_cierre_bienal_marzo: diasHastaCierreBienal,
    fecha_cierre_bienal_marzo: fechaCierreBienal,
    riesgo_cierre_bienal: riesgoCierreBienal,
    fecha_limite_corte_mensual: nextCutoff.fecha,
    dias_hasta_corte_mensual: nextCutoff.diasRestantes,
    alerta_modificacion_unilateral_20: alertaModificacionUnilateral20,
    alerta_tope_adicion_50: alertaTopeAdicion50,
    alerta_bienio_80_20: alertaBienio8020,
    alerta_vigencias_futuras: alertaVigenciasFuturas,
    rce_minima_smmlv: rceMinimaSmmlv,
    rce_insuficiente: rceInsuficiente,
    alerta_ambiental_incompleta: alertaAmbientalIncompleta,
    bloqueo_previo_concepto_dnp: bloqueoDnp,
    bloqueo_inicio_ejecucion: razonesEjecucion.length > 0,
    razones_bloqueo_ejecucion: razonesEjecucion,
    razones_bloqueo_pago: razonesPago,
    razones_bloqueo_otrosi: razonesOtrosi,
    alertas: alerts,
    semaforo_normativo: semaforoNormativo,
    adicion_total_smmlv: adicionTotalSmmlv,
    valor_inicial_smmlv: valorInicialSmmlv,
    adicion_smmlv_pct: adicionSmmlvPct,
    anticipo_base_usada: computedEvm.anticipo_base_usada,
    adicion_base_usada: adicionBaseUsada,
    prorroga_pendiente_verificacion_2025: prorrogaPendienteVerificacion,
    dias_suspendidos_tramite: diasSuspendidosTramite,
    prorroga_extra_meses_aplicados: prorrogaExtraMesesAplicados,
    prorroga_total_meses_aplicados: prorrogaTotalMesesAplicados,
  };
}

/**
 * Compuertas duras compartidas entre frontend y backend para todas las transiciones
 * de la máquina de estados SGR.
 */
export function validateStateTransition(
  project: Project,
  targetStage: ProjectStage,
  config: SystemConfig,
  smmlvVigencias?: SmmlvVigencia[],
): TransitionValidationResult {
  const from = project.etapa;
  const reasons: string[] = [];
  const citations: string[] = [];

  if (from === targetStage) {
    return { allowed: true, from, to: targetStage, reasons: [], citations: [] };
  }

  if (TERMINAL_STAGES.has(from)) {
    return {
      allowed: false,
      from,
      to: targetStage,
      reasons: [`La etapa "${from}" es un estado terminal inmutable y no admite transiciones.`],
      citations: ['Dec. 1082/2015 Art. 2.2.4.2.6.1; Acuerdo Único CR 2025'],
    };
  }

  const allowedTargets = ALLOWED_TRANSITIONS[from] ?? [];
  if (!allowedTargets.includes(targetStage)) {
    return {
      allowed: false,
      from,
      to: targetStage,
      reasons: [
        `Transición no permitida desde ${from} hacia ${targetStage}. Permitidas: ${allowedTargets.join(', ') || 'ninguna'}.`,
      ],
      citations: ['Dec. 1821/2020 Art. 1.2.1.2.22; Acuerdo Único CR 2025'],
    };
  }

  const evm = evaluateEvm(project, config);
  const comp = evaluateCompliance(project, config, evm, smmlvVigencias);

  if (from === 'FORMULACION' && targetStage === 'VIABILIZACION') {
    if (!project.fecha_viabilidad && !project.fecha_viabilidad_piip) {
      reasons.push('Debe registrar fecha de radicación/viabilidad en PIIP.');
      citations.push('Dec. 1082/2015 Art. 2.2.6.1.8 (PIIP); Dec. 1607/2024');
    }
    if (project.environmental.aplica_sector_ambiental) {
      if (!project.environmental.cruce_runap_omec_verificado) {
        reasons.push('Falta cruce ambiental RUNAP/OMEC verificado.');
        citations.push('Acuerdo Único CR Arts. 6.1.1–6.1.5');
      }
      if (!project.environmental.alineacion_pomca_verificada) {
        reasons.push('Falta alineación POMCA verificada.');
        citations.push('Acuerdo Único CR Arts. 6.1.1–6.1.5');
      }
    }
  }

  if (from === 'VIABILIZACION' && targetStage === 'APROBACION') {
    if (!project.fecha_viabilidad && !project.fecha_viabilidad_piip) {
      reasons.push('No existe fecha de viabilidad favorable registrada en PIIP.');
      citations.push('Dec. 1082/2015 Art. 2.2.6.2.5; Dec. 1607/2024');
    }
    if (comp.alerta_bienio_80_20) {
      reasons.push(
        `Exceso de regla bienal ${config.topes.bienal_techo_inicial_pct}/20 (${project.bienio_pct_aprobado}%) sin aval de tercer semestre de Comisión Rectora. [PENDIENTE VERIFICACIÓN 2025]`,
      );
      citations.push('Dec. 1821/2020 Art. 2.1.1.5.2');
    }
    if (comp.reloj_6m_vencido) {
      reasons.push(
        `Plazo de 6 meses (+ prórroga aprobada) vencido el ${comp.fecha_limite_liberacion_6m} sin apertura en SECOP II.`,
      );
      citations.push('Ley 2056/2020 Art. 37; Dec. 1821/2020 Art. 1.2.1.2.22');
    }
    if (comp.alerta_vigencias_futuras) {
      reasons.push('Vigencias futuras exceden topes legales de bienalidades o Plan de Recursos.');
      citations.push('Ley 2056/2020; Dec. 1821/2020');
    }
  }

  if (targetStage === 'EJECUCION') {
    if (comp.bloqueo_interventoria) {
      reasons.push('Concepto desfavorable vigente de interventoría externa.');
      citations.push('Ley 1474/2011 Arts. 82–84; CCE-GCO-MA-03 Num. 2.4');
    }
    if (comp.bloqueo_previo_concepto_dnp) {
      reasons.push('Leyenda activa "Previo concepto DNP".');
      citations.push('Dec. 1082/2015 Art. 2.2.6.7.4');
    }
    if (comp.reloj_6m_vencido) {
      reasons.push(
        `Plazo fatal de liberación automática vencido el ${comp.fecha_limite_liberacion_6m}.`,
      );
      citations.push('Ley 2056/2020 Art. 37; Dec. 1821/2020 Art. 1.2.1.2.22');
    }
    if (!project.apertura_secop_acreditada) {
      reasons.push('Falta acreditar apertura del proceso de selección en SECOP II.');
      citations.push('Dec. 1821/2020 Art. 1.2.1.2.22; Ley 1150/2007 Art. 3');
    }
    if (project.es_entidad_territorial && !project.recurso_incorporado_decreto) {
      reasons.push(
        'Falta decreto de incorporación al capítulo presupuestal independiente SGR (entidad territorial).',
      );
      citations.push('Dec. 1821/2020 Arts. 2.1.1.7.3 y 2.1.1.8.5');
    }
    if (!project.capitulo_independiente_sgr) {
      reasons.push('Falta creación/registro en el capítulo presupuestal independiente SGR.');
      citations.push('Dec. 1821/2020 Art. 2.1.1.7.1');
    }
    if (comp.rce_insuficiente || !project.pagos_checks.poliza_rce_vigente) {
      reasons.push(
        `Garantía RCE insuficiente o no vigente (mínimo ${comp.rce_minima_smmlv} SMMLV).`,
      );
      citations.push('Dec. 1082/2015 Art. 2.2.1.2.3.1.17');
    }
    if (evm.alerta_anticipo_tope_50) {
      reasons.push('Anticipo supera el tope legal del 50% del respectivo contrato.');
      citations.push('Ley 80/1993 Art. 40 Par.');
    }
    if (project.environmental.aplica_sector_ambiental) {
      if (
        !project.environmental.permisos_car_anla_mads_vigentes ||
        !project.environmental.restriccion_ley_2_1959_despejada
      ) {
        reasons.push('Permisos CAR/ANLA/MADS o restricción Ley 2ª de 1959 pendientes.');
        citations.push('Ley 2ª de 1959; Acuerdo Único CR Arts. 6.1.1–6.1.5');
      }
    }
  }

  if (from === 'EJECUCION' && targetStage === 'CIERRE') {
    if (project.ac_anticipo_transito > 0) {
      reasons.push(
        `Existen anticipos en tránsito sin amortizar (${Math.round(project.ac_anticipo_transito).toLocaleString('es-CO')} COP). Amortice o reintegre antes del cierre.`,
      );
      citations.push('Dec. 1082/2015 Arts. 2.2.1.1.2.4.1 y 2.2.4.2.6.1');
    }
    if (project.contracts && project.contracts.length > 0) {
      const sinAmortizar = project.contracts.filter(
        (c) => (c.anticipo_solicitado_cop || 0) > (c.anticipo_amortizado_cop || 0),
      );
      if (sinAmortizar.length > 0) {
        reasons.push(
          `Contratos con anticipo pendiente de amortizar: ${sinAmortizar.map((c) => c.numero_contrato).join(', ')}.`,
        );
        citations.push('Dec. 1082/2015 Art. 2.2.1.1.2.4.1');
      }
    }
    if (comp.bloqueo_interventoria) {
      reasons.push('No se puede cerrar con concepto desfavorable vigente de interventoría.');
      citations.push('Ley 1474/2011 Arts. 82–84; CCE-GCO-MA-03 Cap. VII');
    }
    if (project.acta_recibo_final_ok === false) {
      reasons.push('Falta suscribir el acta de recibo final a satisfacción.');
      citations.push('CCE-GCO-MA-03 Num. 3.1.3 y Cap. VII');
    }
    if (project.acta_liquidacion_ok === false) {
      reasons.push('Falta suscribir y publicar el acta de liquidación contractual en SECOP II.');
      citations.push('Ley 1150/2007 Art. 11; CCE-GCO-MA-03 Cap. VII');
    }
  }

  return {
    allowed: reasons.length === 0,
    from,
    to: targetStage,
    reasons,
    citations: Array.from(new Set(citations)),
  };
}
