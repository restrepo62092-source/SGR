import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  CheckCircle2,
  ClipboardCheck,
  FileWarning,
  Lock,
  MessageSquarePlus,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  AuditLogEntry,
  ComplianceFlags,
  EnvironmentalChecklist,
  EvmMetrics,
  PaymentChecks,
  Project,
  ProjectStage,
  Role,
  SystemConfig,
} from '../shared/types';
import { calculateMinRceSmmlv } from '../shared/evm';
import {
  formatCop,
  formatDateEs,
  formatTimestampEs,
  ROLE_LABELS,
  ROLE_SHORT_DESC,
  STAGE_LABELS,
  semaforoDotClass,
  semaforoSurfaceClass,
  semaforoTextClass,
} from '../lib/format';

interface GovernanceViewProps {
  project: Project;
  evm: EvmMetrics;
  compliance: ComplianceFlags;
  config: SystemConfig;
  role: Role;
  auditLog: AuditLogEntry[];
  onPatchProject: (patch: Partial<Project>) => Promise<void>;
  onSubmitConcepto: (payload: {
    decision: 'FAVORABLE' | 'DESFAVORABLE';
    motivo: string;
    soporte_ref: string;
  }) => Promise<void>;
  onSubmitOrdenVerbal: (payload: {
    fecha_instruccion: string;
    descripcion: string;
    justificacion_excepcion: string;
  }) => Promise<void>;
  onRunAction: (payload: {
    action: 'APROBAR_PAGO' | 'SUSCRIBIR_OTROSI' | 'PAGAR_FIFO';
    paymentId?: string;
  }) => Promise<void>;
  onTransition: (nextStage: ProjectStage) => Promise<void>;
  onTestAuditDelete: () => Promise<void>;
}

const ALLOWED_TRANSITIONS: Record<ProjectStage, ProjectStage[]> = {
  FORMULACION: ['VIABILIZACION'],
  VIABILIZACION: ['APROBACION', 'FORMULACION'],
  APROBACION: ['EJECUCION', 'LIBERADO_PARCIAL', 'LIBERADO_TOTAL'],
  EJECUCION: ['CIERRE', 'LIBERADO_PARCIAL', 'CERRADO_SIN_TERMINACION'],
  LIBERADO_PARCIAL: ['EJECUCION', 'CIERRE', 'CERRADO_SIN_TERMINACION'],
  CIERRE: [],
  LIBERADO_TOTAL: [],
  CERRADO_SIN_TERMINACION: [],
};

export default function GovernanceView({
  project,
  compliance,
  config,
  role,
  auditLog,
  onPatchProject,
  onSubmitConcepto,
  onSubmitOrdenVerbal,
  onRunAction,
  onTransition,
  onTestAuditDelete,
}: GovernanceViewProps) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [decision, setDecision] = useState<'FAVORABLE' | 'DESFAVORABLE'>('FAVORABLE');
  const [motivo, setMotivo] = useState('');
  const [soporteRef, setSoporteRef] = useState('');
  const [ordenFecha, setOrdenFecha] = useState(config.fecha_referencia_sistema);
  const [ordenDesc, setOrdenDesc] = useState('');
  const [ordenJust, setOrdenJust] = useState('');
  const [observacionDraft, setObservacionDraft] = useState(project.observacion);
  const [lastProjectId, setLastProjectId] = useState(project.id);
  const [filterOnlyProject, setFilterOnlyProject] = useState(false);

  if (project.id !== lastProjectId) {
    setLastProjectId(project.id);
    setObservacionDraft(project.observacion);
  }

  const runBusy = async (key: string, fn: () => Promise<void>) => {
    setBusyKey(key);
    try {
      await fn();
    } finally {
      setBusyKey(null);
    }
  };

  const handleConceptoSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!motivo.trim()) return;
    await runBusy('concepto', async () => {
      await onSubmitConcepto({
        decision,
        motivo: motivo.trim(),
        soporte_ref: soporteRef.trim() || `ACTA-INT-${Date.now().toString().slice(-4)}`,
      });
      setMotivo('');
      setSoporteRef('');
    });
  };

  const handleOrdenSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ordenDesc.trim() || !ordenJust.trim()) return;
    await runBusy('orden', async () => {
      await onSubmitOrdenVerbal({
        fecha_instruccion: ordenFecha,
        descripcion: ordenDesc.trim(),
        justificacion_excepcion: ordenJust.trim(),
      });
      setOrdenDesc('');
      setOrdenJust('');
    });
  };

  const handleTogglePaymentCheck = async (key: keyof PaymentChecks, checked: boolean) => {
    await runBusy(`pcheck-${key}`, () =>
      onPatchProject({
        pagos_checks: {
          ...project.pagos_checks,
          [key]: checked,
        },
      }),
    );
  };

  const handleToggleEnvCheck = async (key: keyof EnvironmentalChecklist, checked: boolean) => {
    await runBusy(`echeck-${key}`, () =>
      onPatchProject({
        environmental: {
          ...project.environmental,
          [key]: checked,
        },
      }),
    );
  };

  const minRceSmmlv = calculateMinRceSmmlv(project.valor_contrato_smmlv);
  const nextStages = ALLOWED_TRANSITIONS[project.etapa] ?? [];
  const filteredAudit = filterOnlyProject
    ? auditLog.filter((item) => item.proyecto_id === project.id || !item.proyecto_id)
    : auditLog;
  const fifoSorted = [...project.pagos_fifo].sort((a, b) => a.orden_turno - b.orden_turno);

  const hasHardBlock =
    compliance.bloqueo_interventoria ||
    compliance.conflicto_supervision_interventoria ||
    compliance.bloqueo_previo_concepto_dnp ||
    compliance.bloqueo_inicio_ejecucion;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-semibold text-slate-500 dark:text-slate-400">
              BPIN {project.codigo_bpin}
            </span>
            <span className="text-slate-300 dark:text-slate-600">|</span>
            <span className="text-xs font-medium text-blue-900 dark:text-blue-300">
              {STAGE_LABELS[project.etapa]}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-xs font-semibold ${semaforoSurfaceClass(compliance.semaforo_normativo)}`}
            >
              <span className={`h-2 w-2 rounded-full ${semaforoDotClass(compliance.semaforo_normativo)}`} />
              Cumplimiento {compliance.semaforo_normativo}
            </span>
          </div>
          <h2 className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">
            {project.nombre_proyecto}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Rol activo: <strong className="text-slate-800 dark:text-slate-200">{ROLE_LABELS[role]}</strong> — {ROLE_SHORT_DESC[role]}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busyKey !== null}
            onClick={() => runBusy('pago', () => onRunAction({ action: 'APROBAR_PAGO' }))}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-md bg-blue-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-700 dark:hover:bg-blue-600"
          >
            <Wallet className="h-3.5 w-3.5" />
            Aprobar pago / giro
          </button>
          <button
            type="button"
            disabled={busyKey !== null}
            onClick={() => runBusy('otrosi', () => onRunAction({ action: 'SUSCRIBIR_OTROSI' }))}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <Scale className="h-3.5 w-3.5" />
            Suscribir otrosí / adición
          </button>
        </div>
      </div>

      <p className="text-xs text-slate-500 dark:text-slate-400">
        Nota de auditoría: los botones de gobernanza permanecen habilitados en todos los roles para demostrar el bloqueo real del servidor (HTTP 403/409/422) y dejar evidencia en la bitácora inmutable.
      </p>

      {hasHardBlock && (
        <div className="grid gap-3 md:grid-cols-2">
          {compliance.bloqueo_interventoria && (
            <div className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 dark:border-red-900/70 dark:bg-red-950/40">
              <Ban className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
              <div className="text-xs">
                <p className="font-semibold text-red-800 dark:text-red-200">
                  Bloqueo duro por concepto desfavorable de interventoría
                </p>
                <p className="mt-1 text-red-700 dark:text-red-300">
                  Pagos y otrosíes bloqueados (HTTP 422) hasta un nuevo concepto FAVORABLE de interventoría. Solo un fallo motivado y trazable de interventoría levanta este bloqueo.
                </p>
              </div>
            </div>
          )}

          {compliance.conflicto_supervision_interventoria && (
            <div className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 dark:border-red-900/70 dark:bg-red-950/40">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
              <div className="text-xs">
                <p className="font-semibold text-red-800 dark:text-red-200">
                  Conflicto entre Supervisión e Interventoría
                </p>
                <p className="mt-1 text-red-700 dark:text-red-300">
                  La concurrencia de conceptos contradictorios exige escalamiento formal y revisión documental antes de autorizar giros o modificaciones (Ley 1474 de 2011 Art. 83; Manual CCE Sec. 1.6).
                </p>
              </div>
            </div>
          )}

          {compliance.bloqueo_previo_concepto_dnp && (
            <div className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 dark:border-red-900/70 dark:bg-red-950/40">
              <Lock className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
              <div className="text-xs">
                <p className="font-semibold text-red-800 dark:text-red-200">
                  Leyenda activa: &ldquo;Previo concepto DNP&rdquo;
                </p>
                <p className="mt-1 text-red-700 dark:text-red-300">
                  El proyecto no puede iniciar ejecución ni comprometer recursos hasta que el DNP levante el condicionamiento (Decreto 1082 de 2015 Art. 2.2.6.7.4).
                </p>
              </div>
            </div>
          )}

          {compliance.bloqueo_inicio_ejecucion && (
            <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 dark:border-amber-900/70 dark:bg-amber-950/40">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
              <div className="text-xs">
                <p className="font-semibold text-amber-900 dark:text-amber-200">
                  Requisitos previos al inicio de ejecución pendientes
                </p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-amber-800 dark:text-amber-300">
                  {compliance.razones_bloqueo_ejecucion.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      )}

      {compliance.alertas.length > 0 && (
        <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Alertas normativas y plazos fatales activos ({compliance.alertas.length})
          </h3>
          <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
            {compliance.alertas.map((a) => (
              <div key={a.codigo} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-start gap-2.5">
                  <span
                    className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                      a.severidad === 'ROJO'
                        ? 'bg-red-600'
                        : a.severidad === 'AMARILLO'
                          ? 'bg-amber-500'
                          : 'bg-blue-600'
                    }`}
                  />
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">{a.titulo}</p>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{a.detalle}</p>
                  </div>
                </div>
                <span className="shrink-0 font-mono text-[11px] text-slate-500 dark:text-slate-400 sm:text-right">
                  {a.cita_legal}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Máquina de Estados */}
        <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Máquina de estados del proyecto
            </h3>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
              {project.etapa}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Transiciones estrictas validadas en servidor (Ley 2056 de 2020 y Decreto 1821 de 2020).
          </p>

          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-800/60">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Liberación 6m</p>
              <p className={`mt-0.5 font-mono text-xs font-semibold tabular-nums ${compliance.reloj_6m_vencido ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-slate-100'}`}>
                {compliance.dias_hasta_liberacion_6m === null
                  ? 'N/A'
                  : `${compliance.dias_hasta_liberacion_6m} d`}
              </p>
            </div>
            <div className="rounded border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-800/60">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Publicación acto</p>
              <p className={`mt-0.5 font-mono text-xs font-semibold tabular-nums ${compliance.retraso_publicacion_10dh ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-slate-100'}`}>
                {compliance.dias_habiles_publicacion_acto === null
                  ? 'N/A'
                  : `${compliance.dias_habiles_publicacion_acto} d.h.`}
              </p>
            </div>
            <div className="rounded border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-800/60">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Corte SSEC</p>
              <p className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {formatDateEs(compliance.fecha_limite_corte_mensual)}
              </p>
            </div>
            <div className="rounded border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-800/60">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Cierre bienal</p>
              <p className={`mt-0.5 font-mono text-xs font-semibold tabular-nums ${compliance.riesgo_cierre_bienal ? 'text-amber-600 dark:text-amber-400' : 'text-slate-900 dark:text-slate-100'}`}>
                {compliance.dias_hasta_cierre_bienal_marzo} d
              </p>
            </div>
          </div>

          <div className="mt-4">
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Transiciones disponibles desde {STAGE_LABELS[project.etapa]}:
            </p>
            {nextStages.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                Estado terminal. No existen transiciones posteriores permitidas.
              </p>
            ) : (
              <div className="mt-2 flex flex-wrap gap-2">
                {nextStages.map((stage) => (
                  <button
                    key={stage}
                    type="button"
                    disabled={busyKey !== null}
                    onClick={() => runBusy(`stage-${stage}`, () => onTransition(stage))}
                    className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-900 transition hover:bg-blue-100 disabled:opacity-50 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-200 dark:hover:bg-blue-900/60"
                  >
                    <ArrowRight className="h-3.5 w-3.5" />
                    {STAGE_LABELS[stage]}
                  </button>
                ))}
              </div>
            )}
          </div>

          {(compliance.razones_bloqueo_pago.length > 0 || compliance.razones_bloqueo_otrosi.length > 0) && (
            <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 text-xs dark:border-slate-800 sm:grid-cols-2">
              {compliance.razones_bloqueo_pago.length > 0 && (
                <div>
                  <p className="font-semibold text-red-700 dark:text-red-400">Bloqueos de pago</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-600 dark:text-slate-400">
                    {compliance.razones_bloqueo_pago.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
              )}
              {compliance.razones_bloqueo_otrosi.length > 0 && (
                <div>
                  <p className="font-semibold text-amber-700 dark:text-amber-400">Bloqueos de otrosí</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-600 dark:text-slate-400">
                    {compliance.razones_bloqueo_otrosi.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Concepto Técnico (Interventoría / Supervisión) */}
        <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Conceptos técnicos de vigilancia
            </h3>
            <div className="flex items-center gap-3 text-[11px]">
              <span className={semaforoTextClass(compliance.concepto_interventoria_vigente === 'FAVORABLE' ? 'VERDE' : compliance.concepto_interventoria_vigente === 'DESFAVORABLE' ? 'ROJO' : 'AMARILLO')}>
                Int: <strong>{compliance.concepto_interventoria_vigente}</strong>
              </span>
              <span className={semaforoTextClass(compliance.concepto_supervisor_vigente === 'FAVORABLE' ? 'VERDE' : compliance.concepto_supervisor_vigente === 'DESFAVORABLE' ? 'ROJO' : 'AMARILLO')}>
                Sup: <strong>{compliance.concepto_supervisor_vigente}</strong>
              </span>
            </div>
          </div>

          <form onSubmit={handleConceptoSubmit} className="mt-3 space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">Decisión</span>
                <select
                  value={decision}
                  onChange={(e) => setDecision(e.target.value as 'FAVORABLE' | 'DESFAVORABLE')}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="FAVORABLE">FAVORABLE</option>
                  <option value="DESFAVORABLE">DESFAVORABLE (Bloqueo duro)</option>
                </select>
              </label>
              <label className="block text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">Soporte / Acta</span>
                <input
                  type="text"
                  value={soporteRef}
                  onChange={(e) => setSoporteRef(e.target.value)}
                  placeholder="Ej: ACTA-INT-2026-09"
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </label>
            </div>
            <label className="block text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">Motivación técnica</span>
              <textarea
                rows={2}
                required
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder="Sustento técnico y evidencia de campo..."
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </label>
            <button
              type="submit"
              disabled={busyKey !== null}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              Registrar concepto ({ROLE_LABELS[role]})
            </button>
          </form>

          <div className="mt-4 max-h-44 overflow-y-auto border-t border-slate-100 pt-3 dark:border-slate-800">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-[11px] text-slate-500 dark:text-slate-400">
                  <th className="pb-1.5 font-medium">Rol</th>
                  <th className="pb-1.5 font-medium">Decisión</th>
                  <th className="pb-1.5 font-medium">Motivo / Soporte</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {project.conceptos.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2 pr-2 align-top font-medium text-slate-700 dark:text-slate-300">
                      {c.autor_rol}
                      <div className="text-[10px] font-normal text-slate-400">
                        {formatTimestampEs(c.timestamp)}
                      </div>
                    </td>
                    <td className="py-2 pr-2 align-top">
                      <span className={`font-semibold ${c.decision === 'FAVORABLE' ? 'text-green-700 dark:text-green-400' : 'text-red-700 dark:text-red-400'}`}>
                        {c.decision}
                      </span>
                    </td>
                    <td className="py-2 align-top text-slate-600 dark:text-slate-400">
                      <p>{c.motivo}</p>
                      <p className="mt-0.5 font-mono text-[10px] text-slate-400">{c.soporte_ref}</p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Checklist de Pagos / Garantías y Checklist Ambiental */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Requisitos previos de pago y garantías
            </h3>
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              Decreto 1082 de 2015
            </span>
          </div>

          <div className="mt-3 space-y-2.5 text-xs">
            {(
              [
                ['seguridad_social_arl_parafiscales', 'Seguridad social, ARL y parafiscales al día (Ley 1150 Art. 23)'],
                ['permanencia_discapacidad_dec0287', 'Permanencia de personal con discapacidad (Decreto 0287 de 2026)'],
                ['fiducia_mercantil_anticipo', 'Fiducia mercantil irrevocable para manejo de anticipo (Art. 2.2.1.2.4.1)'],
                ['garantia_anticipo_100', 'Garantía de buen manejo y correcta inversión del anticipo (100%)'],
                ['poliza_rce_vigente', 'Póliza de Responsabilidad Civil Extracontractual (RCE) vigente'],
              ] as Array<[keyof PaymentChecks, string]>
            ).map(([key, label]) => (
              <label key={key} className="flex cursor-pointer items-start gap-2.5 rounded border border-slate-100 p-2.5 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50">
                <input
                  type="checkbox"
                  checked={project.pagos_checks[key]}
                  disabled={busyKey !== null}
                  onChange={(e) => handleTogglePaymentCheck(key, e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-900"
                />
                <span className="text-slate-700 dark:text-slate-300">{label}</span>
              </label>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800/60">
            <div>
              <span className="text-slate-500 dark:text-slate-400">Contrato: </span>
              <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {project.valor_contrato_smmlv.toLocaleString('es-CO')} SMMLV
              </strong>
              <span className="mx-2 text-slate-300 dark:text-slate-600">|</span>
              <span className="text-slate-500 dark:text-slate-400">RCE mínima: </span>
              <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {minRceSmmlv.toLocaleString('es-CO')} SMMLV
              </strong>
            </div>
            <span className={`font-semibold ${compliance.rce_insuficiente ? 'text-red-600 dark:text-red-400' : 'text-green-700 dark:text-green-400'}`}>
              Contratada: {project.rce_contratada_smmlv.toLocaleString('es-CO')} SMMLV
            </span>
          </div>

          <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
            <label className="block text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Observación documental (habilitado para Apoyo a Supervisión)
              </span>
              <textarea
                rows={2}
                value={observacionDraft}
                onChange={(e) => setObservacionDraft(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </label>
            <button
              type="button"
              disabled={busyKey !== null}
              onClick={() => runBusy('obs', () => onPatchProject({ observacion: observacionDraft }))}
              className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              Guardar observación
            </button>
          </div>
        </section>

        {/* Checklist Ambiental / Forestal y Órdenes Verbales */}
        <div className="space-y-6">
          <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Checklist ambiental y forestal
              </h3>
              <span className={`text-xs font-semibold ${compliance.alerta_ambiental_incompleta ? 'text-amber-600 dark:text-amber-400' : 'text-green-700 dark:text-green-400'}`}>
                {project.environmental.aplica_sector_ambiental
                  ? compliance.alerta_ambiental_incompleta
                    ? 'Incompleto'
                    : 'Verificado'
                  : 'No aplica'}
              </span>
            </div>

            {project.environmental.aplica_sector_ambiental ? (
              <div className="mt-3 space-y-2 text-xs">
                {(
                  [
                    ['cruce_runap_omec_verificado', 'Cruce RUNAP / OMEC verificado'],
                    ['alineacion_pomca_verificada', 'Alineación POMCA verificada'],
                    ['restriccion_ley_2_1959_despejada', 'Restricción Reserva Forestal Ley 2ª de 1959 despejada'],
                    ['permisos_car_anla_mads_vigentes', 'Permisos CAR / ANLA / MADS vigentes'],
                    ['evidencia_prendimiento_supervivencia', 'Evidencia de prendimiento y supervivencia en campo'],
                    ['sin_contabilizar_vivero_como_ev', 'Sin contabilizar plántulas en vivero/bodega como EV'],
                  ] as Array<[keyof EnvironmentalChecklist, string]>
                ).map(([key, label]) => (
                  <label key={key} className="flex cursor-pointer items-center gap-2.5 rounded border border-slate-100 px-2.5 py-2 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50">
                    <input
                      type="checkbox"
                      checked={Boolean(project.environmental[key])}
                      disabled={busyKey !== null}
                      onChange={(e) => handleToggleEnvCheck(key, e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-900"
                    />
                    <span className="text-slate-700 dark:text-slate-300">{label}</span>
                  </label>
                ))}
              </div>
            ) : (
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                Este proyecto no pertenece al sector ambiental/forestal. {project.environmental.observacion_ambiental}
              </p>
            )}
          </section>

          <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Formalización de órdenes verbales excepcionales
            </h3>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Ley 1150 de 2007 Art. 13 (modificado por Ley 2195 de 2022 Art. 53) y Ley 80 de 1993 Art. 32.
            </p>
            <form onSubmit={handleOrdenSubmit} className="mt-3 space-y-2.5 text-xs">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <input
                  type="date"
                  value={ordenFecha}
                  onChange={(e) => setOrdenFecha(e.target.value)}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
                <input
                  type="text"
                  required
                  value={ordenDesc}
                  onChange={(e) => setOrdenDesc(e.target.value)}
                  placeholder="Descripción de la instrucción"
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 sm:col-span-2"
                />
              </div>
              <input
                type="text"
                required
                value={ordenJust}
                onChange={(e) => setOrdenJust(e.target.value)}
                placeholder="Justificación excepcional que impidió emitirla por escrito inicialmente"
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={busyKey !== null}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                <MessageSquarePlus className="h-3.5 w-3.5" />
                Formalizar por escrito
              </button>
            </form>

            {project.ordenes_verbales.length > 0 && (
              <div className="mt-3 space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                {project.ordenes_verbales.map((o) => (
                  <div key={o.id} className="rounded border border-slate-100 bg-slate-50 p-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/50">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{o.emitida_por}</span>
                      <span className="font-mono text-[10px] text-slate-500">{formatDateEs(o.fecha_instruccion)}</span>
                    </div>
                    <p className="mt-1 text-slate-700 dark:text-slate-300">{o.descripcion}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      Excepción: {o.justificacion_excepcion}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Cola FIFO — Derecho de Turno */}
      <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Cola FIFO — Derecho de turno de pagos
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ley 1150 de 2007 Art. 19 (adiciona numeral 10 al Art. 4 de la Ley 80 de 1993). Se bloquean saltos de turno sin causal de interés público documentada.
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
            {fifoSorted.length} radicados
          </span>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] text-slate-500 dark:border-slate-700 dark:text-slate-400">
                <th className="py-2 pr-3 font-medium">Turno</th>
                <th className="py-2 pr-3 font-medium">Radicado / Fecha</th>
                <th className="py-2 pr-3 font-medium">Contratista / Concepto</th>
                <th className="py-2 pr-3 font-medium">Tipo egreso</th>
                <th className="py-2 pr-3 text-right font-medium">Valor COP</th>
                <th className="py-2 pr-3 font-medium">Estado</th>
                <th className="py-2 text-right font-medium">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {fifoSorted.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 pr-3 font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    #{item.orden_turno}
                  </td>
                  <td className="py-2.5 pr-3">
                    <div className="font-mono text-slate-900 dark:text-slate-100">{item.radicado}</div>
                    <div className="text-[11px] text-slate-500">{formatDateEs(item.fecha_radicacion)}</div>
                  </td>
                  <td className="py-2.5 pr-3">
                    <div className="font-medium text-slate-900 dark:text-slate-100">{item.contratista}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">{item.concepto}</div>
                    {item.motivo_bloqueo && (
                      <div className="mt-0.5 flex items-center gap-1 text-[11px] text-red-600 dark:text-red-400">
                        <FileWarning className="h-3 w-3 shrink-0" />
                        {item.motivo_bloqueo}
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                    {item.tipo_egreso === 'DEVENGADO_OBRA' ? 'DEVENGADO' : 'ANTICIPO'}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                    {formatCop(item.valor_cop)}
                  </td>
                  <td className="py-2.5 pr-3">
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        item.estado === 'PAGADO'
                          ? 'text-green-700 dark:text-green-400'
                          : item.estado === 'BLOQUEADO'
                            ? 'text-red-700 dark:text-red-400'
                            : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {item.estado === 'PAGADO' && <CheckCircle2 className="h-3.5 w-3.5" />}
                      {item.estado === 'BLOQUEADO' && <Ban className="h-3.5 w-3.5" />}
                      {item.estado}
                    </span>
                  </td>
                  <td className="py-2.5 text-right">
                    <button
                      type="button"
                      disabled={busyKey !== null || item.estado === 'PAGADO'}
                      onClick={() =>
                        runBusy(`fifo-${item.id}`, () =>
                          onRunAction({ action: 'PAGAR_FIFO', paymentId: item.id }),
                        )
                      }
                      className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                    >
                      {item.estado === 'PAGADO' ? 'Pagado' : 'Ejecutar pago'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Bitácora Inmutable (Append-Only Audit Log) */}
      <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-blue-900 dark:text-blue-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Bitácora de auditoría inmutable (append-only)
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Registra acciones permitidas y bloqueadas con rol, marca de tiempo y soporte legal. El servidor rechaza PUT, PATCH y DELETE con HTTP 403.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={filterOnlyProject}
                onChange={(e) => setFilterOnlyProject(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300"
              />
              Solo este proyecto
            </label>
            <button
              type="button"
              disabled={busyKey !== null}
              onClick={() => runBusy('audit-delete', onTestAuditDelete)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300 dark:hover:bg-red-900/50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Probar DELETE /api/audit (403)
            </button>
          </div>
        </div>

        <div className="mt-4 max-h-96 overflow-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="sticky top-0 bg-white dark:bg-slate-900">
              <tr className="border-b border-slate-200 text-[11px] text-slate-500 dark:border-slate-700 dark:text-slate-400">
                <th className="py-2 pr-3 font-medium">Fecha / Hora</th>
                <th className="py-2 pr-3 font-medium">Rol</th>
                <th className="py-2 pr-3 font-medium">Acción</th>
                <th className="py-2 pr-3 font-medium">Resultado</th>
                <th className="py-2 pr-3 font-medium">Detalle</th>
                <th className="py-2 font-medium">Cita legal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredAudit.map((entry) => (
                <tr key={entry.id}>
                  <td className="py-2 pr-3 align-top font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {formatTimestampEs(entry.timestamp)}
                  </td>
                  <td className="py-2 pr-3 align-top text-slate-700 dark:text-slate-300">
                    <div className="font-medium">{entry.rol}</div>
                    {entry.codigo_bpin && (
                      <div className="font-mono text-[10px] text-slate-400">{entry.codigo_bpin}</div>
                    )}
                  </td>
                  <td className="py-2 pr-3 align-top font-mono text-[11px] font-medium text-slate-900 dark:text-slate-100">
                    {entry.accion}
                  </td>
                  <td className="py-2 pr-3 align-top">
                    <span
                      className={`font-semibold ${
                        entry.resultado === 'PERMITIDO'
                          ? 'text-green-700 dark:text-green-400'
                          : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      {entry.resultado}
                    </span>
                  </td>
                  <td className="py-2 pr-3 align-top text-slate-600 dark:text-slate-400">
                    {entry.detalle}
                  </td>
                  <td className="py-2 align-top font-mono text-[10px] text-slate-500 dark:text-slate-400">
                    {entry.cita_legal ?? '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
