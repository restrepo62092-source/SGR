export type Role =
  | 'SUPERVISOR'
  | 'INTERVENTOR'
  | 'APOYO_SUPERVISION'
  | 'ORDENADOR_GASTO'
  | 'AUDITOR_EXTERNO';

export type ProjectStage =
  | 'FORMULACION'
  | 'VIABILIZACION'
  | 'APROBACION'
  | 'EJECUCION'
  | 'CIERRE'
  | 'LIBERADO_PARCIAL'
  | 'LIBERADO_TOTAL'
  | 'CERRADO_SIN_TERMINACION';

export type ConceptoDecision = 'FAVORABLE' | 'DESFAVORABLE' | 'PENDIENTE';

export type SectorProyecto = 'AMBIENTAL_FORESTAL' | 'INFRAESTRUCTURA' | 'AGUA_SANEAMIENTO' | 'CTEI';

export type SemaforoStatus = 'VERDE' | 'AMARILLO' | 'ROJO';

export type TipoDiaCorteMensual = 'CALENDARIO' | 'HABIL';

export interface MonthlyPoint {
  mes: string; // e.g. "2026-07"
  pv_acumulado: number;
  ev_acumulado: number;
  ac_devengado_acumulado: number;
  ac_anticipo_acumulado: number;
  pct_planificado: number;
  pct_fisico_real: number;
}

export interface ConceptoRecord {
  id: string;
  timestamp: string;
  autor_rol: 'INTERVENTOR' | 'SUPERVISOR';
  autor_nombre: string;
  decision: 'FAVORABLE' | 'DESFAVORABLE';
  motivo: string;
  soporte_ref: string;
}

export interface OrdenVerbalRecord {
  id: string;
  timestamp: string;
  fecha_instruccion: string;
  emitida_por: string;
  descripcion: string;
  justificacion_excepcion: string;
  formalizada_por: string;
}

export interface FifoPayment {
  id: string;
  radicado: string;
  fecha_radicacion: string;
  contratista: string;
  concepto: string;
  tipo_egreso: 'DEVENGADO_OBRA' | 'ANTICIPO_TRANSITO';
  valor_cop: number;
  estado: 'EN_COLA' | 'PAGADO' | 'BLOQUEADO';
  orden_turno: number;
  seguridad_social_ok: boolean;
  discapacidad_ok: boolean;
  garantia_anticipo_100_ok: boolean;
  fiducia_mercantil_ok: boolean;
  motivo_bloqueo?: string;
}

export interface EnvironmentalChecklist {
  aplica_sector_ambiental: boolean;
  cruce_runap_omec_verificado: boolean;
  alineacion_pomca_verificada: boolean;
  restriccion_ley_2_1959_despejada: boolean;
  permisos_car_anla_mads_vigentes: boolean;
  evidencia_prendimiento_supervivencia: boolean;
  sin_contabilizar_vivero_como_ev: boolean;
  observacion_ambiental: string;
}

export interface PaymentChecks {
  seguridad_social_arl_parafiscales: boolean;
  permanencia_discapacidad_dec0287: boolean;
  fiducia_mercantil_anticipo: boolean;
  garantia_anticipo_100: boolean;
  poliza_rce_vigente: boolean;
}

export interface ContractRecord {
  id: string;
  project_id: string;
  numero_contrato: string;
  contratista: string;
  objeto: string;
  anio_suscripcion: number;
  fecha_suscripcion: string;
  valor_inicial_cop: number;
  valor_inicial_smmlv?: number;
  anticipo_solicitado_cop: number;
  anticipo_amortizado_cop?: number;
  estado: 'ACTIVO' | 'SUSPENDIDO' | 'TERMINADO' | 'LIQUIDADO';
  secop_url_ref?: string;
}

export interface ContractAdditionRecord {
  id: string;
  project_id: string;
  contract_id: string;
  numero_otrosi: string;
  anio_suscripcion: number;
  fecha_suscripcion: string;
  valor_adicion_cop: number;
  valor_adicion_smmlv?: number;
  justificacion: string;
  decreto_incorporacion_ref?: string;
}

export interface SmmlvVigencia {
  year: number;
  valor_cop: number;
  decreto_referencia: string;
  vigente: boolean;
}

export interface NormativeVersion {
  id: string;
  version: string;
  titulo: string;
  fecha_corte: string;
  fuente_resumen: string;
  estado: 'VIGENTE' | 'HISTORICA';
  chunks_count: number;
  indexado_en: string;
  notas?: string;
}

export interface NormativeChunk {
  id: string;
  doc: string;
  article: string;
  page?: number;
  text: string;
  version: string;
  cutoff_date: string;
  pending_2025: boolean;
  is_draft_warning?: boolean;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: Role;
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface Project {
  id: string;
  caso_semilla?: 'A' | 'B' | 'C';
  codigo_bpin: string;
  nombre_proyecto: string;
  entidad_ejecutora: string;
  fuente_financiacion: 'SGR' | 'PGN' | 'SGR + PGN';
  sector: SectorProyecto;
  etapa: ProjectStage;
  mes_corte: string; // YYYY-MM
  fecha_corte: string; // YYYY-MM-DD

  // Presupuesto y EVM (COP)
  bac_cop: number;
  pct_planificado: number; // 0..100
  pct_fisico_real: number; // 0..100
  ac_devengado_obra: number; // Base estricta EVM
  ac_anticipo_transito: number; // Informativo / fiduciario

  // Plazos y compuertas SGR
  fecha_firma_acto?: string;
  fecha_publicacion_acto?: string;
  fecha_viabilidad?: string;
  fecha_viabilidad_piip?: string;
  fecha_aceptacion_ejecutor?: string;
  fecha_terminacion_contrato?: string;
  fecha_radicacion_prorroga?: string;
  dias_suspendidos_tramite?: number;
  acta_recibo_final_ok?: boolean;
  acta_liquidacion_ok?: boolean;
  leyenda_previo_concepto_dnp: boolean;
  apertura_secop_acreditada: boolean;
  prorroga_6m_en_tramite: boolean;
  prorroga_6m_aprobada: boolean;
  prorroga_6m_meses?: number;
  recurso_incorporado_decreto: boolean;
  pac_comprometido_pct: number; // % comprometido; (100 - pac_comprometido_pct) > 30% activa alerta_pac_30
  bienio_pct_aprobado: number; // Tope 80% / 20%
  tercer_semestre_comision_rectora_ok: boolean;
  adicion_solicitada_pct: number; // Conflictos >20% unilateral y tope 50%
  adicion_acumulada_pct: number; // Tope 50% SGR y contractual (fallback nominal)
  prorroga_solicitada_meses: number;
  vigencias_futuras_bienalidades: number; // Máx 4
  vigencias_futuras_plan_pct: number; // Máx 50%
  capitulo_independiente_sgr: boolean;

  // Contratos individuales y adiciones (Ley 80/1993 Art. 40 Par.)
  contracts?: ContractRecord[];
  contract_additions?: ContractAdditionRecord[];

  // Controles de pago / jurídicos
  valor_contrato_smmlv: number;
  rce_contratada_smmlv: number;
  estabilidad_obra_anios: number;
  tiene_justificacion_estabilidad: boolean;
  es_entidad_territorial: boolean;
  pagos_checks: PaymentChecks;
  environmental: EnvironmentalChecklist;

  // Registros append-only
  conceptos: ConceptoRecord[];
  ordenes_verbales: OrdenVerbalRecord[];
  pagos_fifo: FifoPayment[];
  serie_mensual: MonthlyPoint[];

  observacion: string;
}

export interface EvmThresholds {
  spi_verde_min: number; // default 1.00
  spi_amarillo_min: number; // default 0.90
  cpi_verde_min: number; // default 1.00
  cpi_amarillo_min: number; // default 0.90
  csi_verde_min: number; // default 0.90 (strict >)
  csi_amarillo_min: number; // default 0.80 (>=)
  tcpi_verde_max: number; // default 1.05 (<=); strict_mode baja a 1.00
  tcpi_amarillo_max: number; // default 1.15 (<=)
  delta_verde_min_pp: number; // default -2.0 (>=)
  delta_amarillo_min_pp: number; // default -5.0 (>=)
}

export interface FiscalCaps {
  pac_alerta_pct: number; // default 30
  bienal_techo_inicial_pct: number; // default 80
  adicion_sgr_max_pct: number; // default 50
  anticipo_max_pct: number; // default 50
  modificacion_unilateral_pct: number; // default 20
  vigencias_futuras_max_bienios: number; // default 4
  vigencias_futuras_plan_max_pct: number; // default 50
  dias_corte_mensual: number; // default 15
  meses_liberacion_automatica: number; // default 6
  prorroga_liberacion_max_meses?: number; // default 12 (6 + 12 = 18)
  dias_habiles_publicacion_acto: number; // default 10
  meses_cierre_proyecto_sgr: number; // default 6
  meses_liquidacion_bilateral: number; // default 4
  meses_liquidacion_unilateral: number; // default 2
}

export interface SystemConfig {
  version: string;
  fecha_corte_normativo: string;
  fecha_referencia_sistema: string; // e.g. "2026-12-28"
  tipo_dia_corte_mensual: TipoDiaCorteMensual; // default 'CALENDARIO'
  strict_mode: boolean; // default false; true lowers tcpi_verde_max to 1.00
  csv_delimitador: ';' | ','; // default ';'
  smmlv_cop: number;
  umbrales: EvmThresholds;
  topes: FiscalCaps;
}

export interface TcpiMarginInfo {
  strict_mode: boolean;
  verde_max: number;
  amarillo_max: number;
  margin_band_active: boolean;
  tooltip: string;
}

export interface MetricEvaluation<T = number | string | null> {
  valor: T;
  semaforo: SemaforoStatus | 'NEUTRO';
  etiqueta: string;
  nota?: string;
}

export interface EvmMetrics {
  bac: number;
  pv: number;
  ev: number;
  ac_devengado: number;
  ac_anticipo: number;
  ac_total: number;
  pct_planificado: number;
  pct_fisico_real: number;
  pct_financiero_devengado: number;
  pct_financiero_total: number;
  sv: number;
  cv: number;
  spi: number | null;
  spi_texto: string;
  spi_semaforo: SemaforoStatus | 'NEUTRO';
  cpi: number | null;
  cpi_texto: string;
  cpi_semaforo: SemaforoStatus | 'NEUTRO';
  csi: number | null;
  csi_texto: string;
  csi_semaforo: SemaforoStatus | 'NEUTRO';
  eac_1_plan: number;
  eac_2_tipico: number | null;
  eac_2_texto: string;
  eac_3_compuesto: number | null;
  eac_3_texto: string;
  etc_tipico: number | null;
  vac_tipico: number | null;
  tcpi_bac: number | null;
  tcpi_bac_texto: string;
  tcpi_bac_semaforo: SemaforoStatus | 'NEUTRO';
  tcpi_bac_alerta_margen: boolean;
  tcpi_eac: number | null;
  tcpi_eac_texto: string;
  tcpi_eac_semaforo: SemaforoStatus | 'NEUTRO';
  tcpi_eac_alerta_margen: boolean;
  delta_fisico_financiero_pp: number;
  delta_semaforo: SemaforoStatus;
  delta_total_con_anticipo_pp: number;
  estado_semaforo: SemaforoStatus;
  anticipo_pct_sobre_bac: number;
  anticipo_max_pct_contrato?: number;
  contratos_con_exceso_anticipo?: string[];
  anticipo_base_usada?: 'CONTRATO' | 'BAC_FALLBACK';
  alerta_anticipo_tope_50: boolean;
}

export interface AlertItem {
  codigo: string;
  severidad: 'ROJO' | 'AMARILLO' | 'INFO';
  titulo: string;
  detalle: string;
  cita_legal: string;
}

export interface ComplianceFlags {
  concepto_interventoria_vigente: ConceptoDecision;
  concepto_supervisor_vigente: ConceptoDecision;
  bloqueo_interventoria: boolean;
  conflicto_supervision_interventoria: boolean;
  alerta_pac_30: boolean;
  dias_hasta_liberacion_6m: number | null;
  fecha_limite_liberacion_6m: string | null;
  reloj_6m_vencido: boolean;
  dias_habiles_publicacion_acto: number | null;
  retraso_publicacion_10dh: boolean;
  dias_hasta_cierre_bienal_marzo: number;
  fecha_cierre_bienal_marzo: string;
  riesgo_cierre_bienal: boolean;
  fecha_limite_corte_mensual: string;
  dias_hasta_corte_mensual: number;
  alerta_modificacion_unilateral_20: boolean;
  alerta_tope_adicion_50: boolean;
  alerta_bienio_80_20: boolean;
  alerta_vigencias_futuras: boolean;
  rce_minima_smmlv: number;
  rce_insuficiente: boolean;
  alerta_ambiental_incompleta: boolean;
  bloqueo_previo_concepto_dnp: boolean;
  bloqueo_inicio_ejecucion: boolean;
  razones_bloqueo_ejecucion: string[];
  razones_bloqueo_pago: string[];
  razones_bloqueo_otrosi: string[];
  alertas: AlertItem[];
  semaforo_normativo: SemaforoStatus;
  // Campos de trazabilidad institucional v2.1
  adicion_total_smmlv?: number;
  valor_inicial_smmlv?: number;
  adicion_smmlv_pct?: number;
  anticipo_base_usada?: 'CONTRATO' | 'BAC_FALLBACK';
  adicion_base_usada?: 'SMMLV' | 'NOMINAL_FALLBACK';
  prorroga_pendiente_verificacion_2025?: boolean;
  dias_suspendidos_tramite?: number;
  prorroga_extra_meses_aplicados?: number;
  prorroga_total_meses_aplicados?: number;
}

export interface TransitionValidationResult {
  allowed: boolean;
  from: ProjectStage;
  to: ProjectStage;
  reasons: string[];
  citations: string[];
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  rol: Role;
  usuario: string;
  actorUid?: string;
  actorEmail?: string;
  proyecto_id?: string;
  codigo_bpin?: string;
  accion: string;
  resultado: 'PERMITIDO' | 'BLOQUEADO';
  detalle: string;
  cita_legal?: string;
  prev_hash?: string;
  entry_hash?: string;
}

export interface SsecExportRow {
  codigo_bpin: string;
  nombre_proyecto: string;
  entidad_ejecutora: string;
  mes_corte: string;
  bac_cop: number;
  pct_planificado: number;
  pct_fisico_real: number;
  ev_cop: number;
  ac_devengado_cop: number;
  ac_anticipo_cop: number;
  cpi: string;
  spi: string;
  csi: string;
  tcpi_bac: string;
  tcpi_eac: string;
  eac_2_tipico: number | 'N/A';
  vac_cop: number | 'N/A';
  delta_fisico_financiero: number;
  estado_semaforo: SemaforoStatus;
  bloqueo_interventoria: 'SI' | 'NO';
  alerta_pac_30: 'SI' | 'NO';
  observacion: string;
}

export interface SsecImportFieldDiff {
  field: string;
  before: string | number | boolean | null;
  after: string | number | boolean | null;
}

export interface SsecImportRowDiscrepancy {
  column: string;
  declared: string | number | null;
  computed: string | number | null;
  note: string;
}

export interface SsecImportRowResult {
  codigo_bpin: string;
  action: 'CREATE' | 'UPDATE' | 'UNCHANGED';
  diffs: SsecImportFieldDiff[];
  discrepancies: SsecImportRowDiscrepancy[];
}

export interface SsecImportReport {
  createdCount: number;
  updatedCount: number;
  unchangedCount: number;
  discrepancyCount: number;
  unmatched: string[];
  warnings: string[];
  errors: string[];
  rows: SsecImportRowResult[];
}

export interface RagCitation {
  chunk_id: string;
  doc: string;
  article: string;
  page?: number;
  verbatim_quote: string;
  score: number;
  version: string;
  cutoff_date: string;
  pending_2025: boolean;
  is_draft_warning?: boolean;
}

export interface RagSearchResult {
  mode: 'HYBRID_EMBEDDING' | 'LEXICAL_FALLBACK';
  query: string;
  version: string;
  cutoff_date: string;
  total_chunks: number;
  citations: RagCitation[];
  disclaimer: string;
}

export interface AppState {
  config: SystemConfig;
  projects: Project[];
  auditLog: AuditLogEntry[];
  smmlvVigencias?: SmmlvVigencia[];
  normativeVersions?: NormativeVersion[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  isError?: boolean;
  citations?: RagCitation[];
  retrievalMode?: 'HYBRID_EMBEDDING' | 'LEXICAL_FALLBACK';
}
