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
  SemaforoStatus,
  SystemConfig,
} from './types';

export const TCPI_MARGIN_TOOLTIP =
  'Margen operativo viable, pero requiere sostener eficiencia superior a la línea base (1.00).';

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
  // Sort deterministically by timestamp ascending, keeping the latest record
  const sorted = [...matching].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  return sorted[sorted.length - 1];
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

  // TCPI sin zonas muertas: strict_mode baja el techo Verde a 1.00
  const tcpiVerdeMax = config.strict_mode ? 1.0 : u.tcpi_verde_max;

  const tcpiBacSemaforo: SemaforoStatus =
    tcpiBac === null
      ? 'ROJO'
      : tcpiBac <= tcpiVerdeMax
        ? 'VERDE'
        : tcpiBac <= u.tcpi_amarillo_max
          ? 'AMARILLO'
          : 'ROJO';

  const tcpiBacAlertaMargen = tcpiBac !== null && tcpiBac > 1.0 && tcpiBac <= 1.05;

  const tcpiEacSemaforo: SemaforoStatus =
    tcpiEac === null
      ? 'AMARILLO'
      : tcpiEac <= tcpiVerdeMax
        ? 'VERDE'
        : tcpiEac <= u.tcpi_amarillo_max
          ? 'AMARILLO'
          : 'ROJO';

  const tcpiEacAlertaMargen = tcpiEac !== null && tcpiEac > 1.0 && tcpiEac <= 1.05;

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

  const anticipoPctSobreBac = bac > 0 ? (acAnticipo / bac) * 100 : 0;
  const alertaAnticipoTope50 = anticipoPctSobreBac > config.topes.anticipo_max_pct;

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
 * Evaluador normativo de plazos fatales, bloqueos duros, topes fiscales y alertas ambientales.
 */
export function evaluateCompliance(
  project: Project,
  config: SystemConfig,
  evm?: EvmMetrics,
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
      detalle: `Supera el umbral de ${config.topes.pac_alerta_pct}% no comprometido; evalúe ajuste o liberación parcial en PIIP/SSEC.`,
      cita_legal: 'Dec. 1821/2020 Art. 1.2.10.6.2.2; Ley 2056/2020 Arts. 174, 176 y 178',
    });
  }

  // 3. Reloj de liberación automática (6 meses desde publicación del acto, prórroga máx. 12 meses totales)
  let fechaLimite6m: string | null = null;
  let diasHasta6m: number | null = null;
  let reloj6mVencido = false;

  if (project.fecha_publicacion_acto) {
    const extraMeses =
      project.prorroga_6m_aprobada && project.prorroga_6m_meses
        ? Math.min(6, Math.max(0, project.prorroga_6m_meses))
        : 0;
    const totalMeses = Math.min(12, config.topes.meses_liberacion_automatica + extraMeses);
    fechaLimite6m = addCalendarMonths(project.fecha_publicacion_acto, totalMeses);
    diasHasta6m = diffCalendarDays(refIso, fechaLimite6m);
    reloj6mVencido = !project.apertura_secop_acreditada && diasHasta6m < 0;

    if (!project.apertura_secop_acreditada) {
      if (reloj6mVencido) {
        alerts.push({
          codigo: 'LIB_6M_VENCIDO',
          severidad: 'ROJO',
          titulo: 'Plazo fatal de liberación automática vencido',
          detalle: `Venció el ${fechaLimite6m} sin apertura acreditada en SECOP II.`,
          cita_legal:
            'Ley 2056/2020 Art. 37; Dec. 1821/2020 Art. 1.2.1.2.22; Acuerdo Único CR Arts. 4.5.2.1–4.5.2.8',
        });
      } else if (diasHasta6m <= 30) {
        alerts.push({
          codigo: 'LIB_6M_CRITICO',
          severidad: 'ROJO',
          titulo: `Liberación automática en ${diasHasta6m} días calendario`,
          detalle: `Fecha límite: ${fechaLimite6m}. Prevalece la apertura del proceso de selección en SECOP II.`,
          cita_legal:
            'Ley 2056/2020 Art. 37; Dec. 1821/2020 Art. 1.2.1.2.22; Acuerdo Único CR Arts. 4.5.2.1–4.5.2.8',
        });
      } else if (diasHasta6m <= 60) {
        alerts.push({
          codigo: 'LIB_6M_ALERTA',
          severidad: 'AMARILLO',
          titulo: `Liberación automática próxima (${diasHasta6m} días)`,
          detalle: `Fecha límite: ${fechaLimite6m}. Acredite apertura en SECOP II o trámite de prórroga.`,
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

  const adicionTotalPct = project.adicion_acumulada_pct + project.adicion_solicitada_pct;
  const alertaTopeAdicion50 = adicionTotalPct > config.topes.adicion_sgr_max_pct;
  if (alertaTopeAdicion50) {
    const msg = `La adición acumulada (${adicionTotalPct.toFixed(1)}%) supera el tope legal del ${config.topes.adicion_sgr_max_pct}% en SMMLV.`;
    razonesOtrosi.push(msg);
    alerts.push({
      codigo: 'TOPE_ADIC_50',
      severidad: 'ROJO',
      titulo: 'Tope máximo de adición superado (>50%)',
      detalle: msg,
      cita_legal: 'Ley 80/1993 Art. 40 Par.',
    });
  }

  const alertaBienio8020 =
    project.bienio_pct_aprobado > config.topes.bienal_techo_inicial_pct &&
    !project.tercer_semestre_comision_rectora_ok;
  if (alertaBienio8020) {
    alerts.push({
      codigo: 'BIENIO_80_20',
      severidad: 'AMARILLO',
      titulo: 'Exceso regla 80/20 sin aval de Comisión Rectora',
      detalle: `Aprobado ${project.bienio_pct_aprobado}% > ${config.topes.bienal_techo_inicial_pct}% inicial sin determinación favorable de tercer semestre.`,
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
    alerts.push({
      codigo: 'ANT_TOPE_50',
      severidad: 'ROJO',
      titulo: `Anticipo excede el ${config.topes.anticipo_max_pct}%`,
      detalle: `Anticipo en tránsito representa ${computedEvm.anticipo_pct_sobre_bac.toFixed(1)}% del BAC.`,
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
  };
}
