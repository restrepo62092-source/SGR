import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ClipboardCheck,
  FileSignature,
  History,
  Leaf,
  Lock,
  Plus,
  ReceiptText,
  ShieldCheck,
  ShieldX,
} from 'lucide-react';
import type {
  AuditLogEntry,
  ContractAdditionRecord,
  ContractRecord,
  EnvironmentalChecklist,
  FifoPayment,
  PaymentChecks,
  Project,
  ProjectStage,
  Role,
  SmmlvVigencia,
  SystemConfig,
  UserProfile,
} from '../shared/types';
import {
  ALLOWED_TRANSITIONS,
  evaluateCompliance,
  evaluateEvm,
  validateStateTransition,
} from '../shared/evm';
import type { AuditChainVerification } from '../lib/firestoreStore';
import {
  STAGE_LABELS,
  formatCop,
  formatCopCompact,
  formatDateEs,
  formatTimestampEs,
} from '../lib/format';

interface GovernanceViewProps {
  project: Project;
  allProjects: Project[];
  contracts: ContractRecord[];
  contractAdditions: ContractAdditionRecord[];
  auditLog: AuditLogEntry[];
  config: SystemConfig;
  smmlvVigencias: SmmlvVigencia[];
  currentUser: UserProfile;
  onSelectProjectId: (id: string) => void;
  onUpdateProject: (updated: Project, accion: string, detalle: string, cita?: string) => Promise<void>;
  onRequestTransition: (project: Project, targetStage: ProjectStage) => Promise<void>;
  onCreateContract: (contract: ContractRecord) => Promise<void>;
  onCreateAddition: (addition: ContractAdditionRecord) => Promise<void>;
  onVerifyAuditChain: () => Promise<AuditChainVerification>;
  auditChainStatus: AuditChainVerification | null;
}

export const GovernanceView: React.FC<GovernanceViewProps> = ({
  project,
  allProjects,
  contracts,
  contractAdditions,
  auditLog,
  config,
  smmlvVigencias,
  currentUser,
  onSelectProjectId,
  onUpdateProject,
  onRequestTransition,
  onCreateContract,
  onCreateAddition,
  onVerifyAuditChain,
  auditChainStatus,
}) => {
  const role: Role = currentUser.role;
  const isAuditor = role === 'AUDITOR_EXTERNO';
  const canIssueConcepto = role === 'INTERVENTOR' || role === 'SUPERVISOR' || role === 'ORDENADOR_GASTO';
  const canManageContracts = role === 'SUPERVISOR' || role === 'ORDENADOR_GASTO';
  const canTransition = role === 'SUPERVISOR' || role === 'ORDENADOR_GASTO';
  const canPay = role === 'ORDENADOR_GASTO' || role === 'SUPERVISOR';

  const evm = useMemo(() => evaluateEvm(project, config), [project, config]);
  const compliance = useMemo(
    () => evaluateCompliance(project, config, evm, smmlvVigencias),
    [project, config, evm, smmlvVigencias],
  );

  const projectContracts = useMemo(
    () => contracts.filter((c) => c.project_id === project.id),
    [contracts, project.id],
  );
  const projectAdditions = useMemo(
    () => contractAdditions.filter((a) => a.project_id === project.id),
    [contractAdditions, project.id],
  );

  const allowedNextStages = ALLOWED_TRANSITIONS[project.etapa] ?? [];

  // Concepto form
  const [decision, setDecision] = useState<'FAVORABLE' | 'DESFAVORABLE'>('FAVORABLE');
  const [motivo, setMotivo] = useState('');
  const [soporteRef, setSoporteRef] = useState('');

  // Orden verbal form
  const [ovDesc, setOvDesc] = useState('');
  const [ovJust, setOvJust] = useState('');
  const [ovEmisor, setOvEmisor] = useState('');

  // New contract form
  const [cNumero, setCNumero] = useState('');
  const [cContratista, setCContratista] = useState('');
  const [cObjeto, setCObjeto] = useState('');
  const [cAnio, setCAnio] = useState(2026);
  const [cValor, setCValor] = useState(500_000_000);
  const [cAnticipo, setCAnticipo] = useState(100_000_000);
  const [cAmortizado, setCAmortizado] = useState(0);

  // New addition form
  const [aContractId, setAContractId] = useState('');
  const [aOtrosSi, setAOtrosSi] = useState('');
  const [aAnio, setAAnio] = useState(2026);
  const [aValor, setAValor] = useState(50_000_000);
  const [aJust, setAJust] = useState('');

  const [verifyingChain, setVerifyingChain] = useState(false);

  const projectAudit = useMemo(
    () => auditLog.filter((a) => !a.proyecto_id || a.proyecto_id === project.id).slice(0, 25),
    [auditLog, project.id],
  );

  const smmlvForYear = (year: number): number => {
    const found = smmlvVigencias.find((v) => v.year === year);
    return found?.valor_cop ?? config.smmlv_cop;
  };

  const handleAddConcepto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canIssueConcepto || !motivo.trim()) return;
    const autorRol: 'INTERVENTOR' | 'SUPERVISOR' = role === 'INTERVENTOR' ? 'INTERVENTOR' : 'SUPERVISOR';
    const next = {
      ...project,
      conceptos: [
        {
          id: `CON-${Date.now()}`,
          timestamp: new Date().toISOString(),
          autor_rol: autorRol,
          autor_nombre: currentUser.displayName,
          decision,
          motivo: motivo.trim(),
          soporte_ref: soporteRef.trim() || 'ACTA-SGR',
        },
        ...project.conceptos,
      ],
    };
    setMotivo('');
    setSoporteRef('');
    await onUpdateProject(
      next,
      'EMISION_CONCEPTO',
      `Concepto ${decision} emitido por ${autorRol} (${currentUser.displayName}).`,
      'Ley 1474/2011 Art. 83–84; CCE Manual Supervisión 2024',
    );
  };

  const handleAddOrdenVerbal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canIssueConcepto || !ovDesc.trim() || !ovJust.trim()) return;
    const next = {
      ...project,
      ordenes_verbales: [
        {
          id: `OV-${Date.now()}`,
          timestamp: new Date().toISOString(),
          fecha_instruccion: config.fecha_referencia_sistema,
          emitida_por: ovEmisor.trim() || currentUser.displayName,
          descripcion: ovDesc.trim(),
          justificacion_excepcion: ovJust.trim(),
          formalizada_por: currentUser.displayName,
        },
        ...project.ordenes_verbales,
      ],
    };
    setOvDesc('');
    setOvJust('');
    setOvEmisor('');
    await onUpdateProject(
      next,
      'FORMALIZACION_ORDEN_VERBAL',
      'Orden verbal excepcional formalizada por escrito.',
      'Ley 80/1993 Art. 32 num. 2; Ley 1150/2007 Art. 13 mod. Ley 2195/2022 Art. 53',
    );
  };

  const handleCreateContractSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageContracts || !cNumero.trim() || !cContratista.trim()) return;
    const smmlv = smmlvForYear(cAnio);
    const rec: ContractRecord = {
      id: `CTR-${Date.now()}`,
      project_id: project.id,
      numero_contrato: cNumero.trim(),
      contratista: cContratista.trim(),
      objeto: cObjeto.trim() || 'Ejecución contractual SGR',
      anio_suscripcion: cAnio,
      fecha_suscripcion: `${cAnio}-02-01`,
      valor_inicial_cop: cValor,
      valor_inicial_smmlv: Number((cValor / smmlv).toFixed(4)),
      anticipo_solicitado_cop: cAnticipo,
      anticipo_amortizado_cop: cAmortizado,
      estado: 'ACTIVO',
    };
    await onCreateContract(rec);
    setCNumero('');
    setCContratista('');
    setCObjeto('');
  };

  const handleCreateAdditionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageContracts || !aContractId || !aOtrosSi.trim()) return;
    const smmlv = smmlvForYear(aAnio);
    const rec: ContractAdditionRecord = {
      id: `ADI-${Date.now()}`,
      project_id: project.id,
      contract_id: aContractId,
      numero_otrosi: aOtrosSi.trim(),
      anio_suscripcion: aAnio,
      fecha_suscripcion: `${aAnio}-06-15`,
      valor_adicion_cop: aValor,
      valor_adicion_smmlv: Number((aValor / smmlv).toFixed(4)),
      justificacion: aJust.trim() || 'Ajuste técnico debidamente motivado',
    };
    await onCreateAddition(rec);
    setAOtrosSi('');
    setAJust('');
  };

  const toggleEnvField = async (key: keyof EnvironmentalChecklist, value: boolean) => {
    if (isAuditor || !canIssueConcepto) return;
    await onUpdateProject(
      {
        ...project,
        environmental: { ...project.environmental, [key]: value },
      },
      'CHECKLIST_AMBIENTAL',
      `Actualización campo ambiental ${key} = ${value}`,
      'Ley 2/1959; POMCA; RUNAP/OMEC',
    );
  };

  const togglePaymentCheck = async (key: keyof PaymentChecks, value: boolean) => {
    if (isAuditor || !canIssueConcepto) return;
    await onUpdateProject(
      {
        ...project,
        pagos_checks: { ...project.pagos_checks, [key]: value },
      },
      'VERIFICACION_PAGOS',
      `Actualización requisito de pago ${key} = ${value}`,
      'Ley 1150/2007 Art. 23; Dec. 0287/2026',
    );
  };

  const handleProcessFifo = async (pay: FifoPayment) => {
    if (!canPay) return;
    const hasBlock = compliance.razones_bloqueo_pago.length > 0;
    const nextState: FifoPayment['estado'] = hasBlock ? 'BLOQUEADO' : 'PAGADO';
    const nextPayments = project.pagos_fifo.map((p) =>
      p.id === pay.id
        ? {
            ...p,
            estado: nextState,
            motivo_bloqueo: hasBlock ? compliance.razones_bloqueo_pago.join(' | ') : undefined,
          }
        : p,
    );
    await onUpdateProject(
      { ...project, pagos_fifo: nextPayments },
      hasBlock ? 'PAGO_FIFO_BLOQUEADO' : 'PAGO_FIFO_AUTORIZADO',
      `Pago ${pay.radicado} (${formatCopCompact(pay.valor_cop)}) -> ${nextState}`,
      'Ley 80/1993 Art. 4 num. 10 (Derecho de Turno)',
    );
  };

  const handleVerifyChain = async () => {
    setVerifyingChain(true);
    try {
      await onVerifyAuditChain();
    } finally {
      setVerifyingChain(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Gobernanza, Contratos y Bitácora SHA-256
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Compuertas de transición en servidor, contratos/adiciones multi-vigencia SMMLV, conceptos vinculantes y
            verificación criptográfica de auditoría.
          </p>
        </div>
        <select
          value={project.id}
          onChange={(e) => onSelectProjectId(e.target.value)}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          {allProjects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.codigo_bpin} — {p.nombre_proyecto.slice(0, 42)}
            </option>
          ))}
        </select>
      </div>

      {isAuditor && (
        <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs text-blue-900 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-200">
          <Lock className="h-4 w-4 shrink-0" />
          Modo solo lectura activo para el rol <strong>AUDITOR_EXTERNO</strong>. Puede inspeccionar expedientes y
          verificar la integridad de la cadena SHA-256.
        </div>
      )}

      {/* Stage Transitions + Extension/Closure fields */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-4 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2 dark:border-slate-800">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Compuertas de Transición de Etapa
            </h3>
            <span className="border border-slate-300 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
              Actual: {STAGE_LABELS[project.etapa]}
            </span>
          </div>

          {allowedNextStages.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Estado terminal: no existen transiciones posteriores habilitadas.
            </p>
          ) : (
            <div className="space-y-2.5">
              {allowedNextStages.map((target) => {
                const preview = validateStateTransition(project, target, config, smmlvVigencias);
                return (
                  <div
                    key={target}
                    className={`rounded border p-3 text-xs ${
                      preview.allowed
                        ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-900 dark:bg-emerald-950/30'
                        : 'border-red-200 bg-red-50/70 dark:border-red-900 dark:bg-red-950/30'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                        {preview.allowed ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <Ban className="h-4 w-4 text-red-600" />
                        )}
                        {STAGE_LABELS[project.etapa]} → {STAGE_LABELS[target]}
                      </div>
                      <button
                        type="button"
                        disabled={!canTransition}
                        onClick={() => onRequestTransition(project, target)}
                        className={`rounded px-3 py-1 text-[11px] font-semibold text-white disabled:opacity-40 ${
                          preview.allowed ? 'bg-emerald-700 hover:bg-emerald-800' : 'bg-red-700 hover:bg-red-800'
                        }`}
                      >
                        {preview.allowed ? 'Ejecutar transición (server)' : 'Probar bloqueo (server)'}
                      </button>
                    </div>
                    {preview.reasons.length > 0 && (
                      <ul className="mt-2 list-disc space-y-0.5 pl-5 text-[11px] text-red-800 dark:text-red-300">
                        {preview.reasons.map((r, i) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    )}
                    {preview.citations.length > 0 && (
                      <div className="mt-1.5 font-mono text-[10px] text-slate-600 dark:text-slate-400">
                        {preview.citations.join(' · ')}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Extension & Closure Controls */}
        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2 dark:border-slate-800">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Prórroga 6m y Requisitos de Cierre
            </h3>
            <span className="border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
              [PENDIENTE VERIFICACIÓN 2025]
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-400">
                Fecha radicación prórroga
              </label>
              <input
                type="date"
                disabled={isAuditor || !canTransition}
                value={project.fecha_radicacion_prorroga ?? ''}
                onChange={(e) =>
                  onUpdateProject(
                    { ...project, fecha_radicacion_prorroga: e.target.value || undefined },
                    'ACTUALIZACION_PRORROGA',
                    `Fecha de radicación de prórroga actualizada: ${e.target.value || 'vacía'}.`,
                    'Dec. 1821/2020 Art. 1.2.1.2.22',
                  )
                }
                className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-400">
                Días suspendidos trámite
              </label>
              <input
                type="number"
                min={0}
                disabled={isAuditor || !canTransition}
                value={project.dias_suspendidos_tramite ?? 0}
                onChange={(e) =>
                  onUpdateProject(
                    { ...project, dias_suspendidos_tramite: Math.max(0, Number(e.target.value) || 0) },
                    'ACTUALIZACION_SUSPENSION_RELOJ',
                    `Días suspendidos en trámite ajustados a ${e.target.value}.`,
                    'Dec. 1821/2020 Art. 1.2.1.2.22',
                  )
                }
                className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div className="col-span-2">
              <label className="block font-medium text-slate-600 dark:text-slate-400">
                Meses prórroga adicional (0–12 meses → total hasta 18m)
              </label>
              <input
                type="number"
                min={0}
                max={12}
                disabled={isAuditor || !canTransition}
                value={project.prorroga_6m_meses ?? 0}
                onChange={(e) =>
                  onUpdateProject(
                    {
                      ...project,
                      prorroga_6m_meses: Math.min(12, Math.max(0, Number(e.target.value) || 0)),
                    },
                    'ACTUALIZACION_MESES_PRORROGA',
                    `Meses de prórroga ajustados a ${e.target.value}.`,
                    'Dec. 1821/2020 Art. 1.2.1.2.22',
                  )
                }
                className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <label className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                disabled={isAuditor || !canTransition}
                checked={Boolean(project.acta_recibo_final_ok)}
                onChange={(e) =>
                  onUpdateProject(
                    { ...project, acta_recibo_final_ok: e.target.checked },
                    'VERIFICACION_CIERRE',
                    `Acta de recibo final: ${e.target.checked ? 'OK' : 'PENDIENTE'}.`,
                    'Dec. 1082/2015 Art. 2.2.4.2.6.1',
                  )
                }
              />
              Acta recibo final
            </label>

            <label className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                disabled={isAuditor || !canTransition}
                checked={Boolean(project.acta_liquidacion_ok)}
                onChange={(e) =>
                  onUpdateProject(
                    { ...project, acta_liquidacion_ok: e.target.checked },
                    'VERIFICACION_CIERRE',
                    `Acta de liquidación: ${e.target.checked ? 'OK' : 'PENDIENTE'}.`,
                    'Ley 1150/2007 Art. 11',
                  )
                }
              />
              Acta liquidación
            </label>
          </div>

          <div className="rounded border border-slate-200 bg-slate-50 p-2.5 text-[11px] text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
            <div>
              Límite liberación 6m:{' '}
              <strong>
                {compliance.fecha_limite_liberacion_6m
                  ? formatDateEs(compliance.fecha_limite_liberacion_6m)
                  : 'N/A'}
              </strong>{' '}
              ({compliance.prorroga_total_meses_aplicados ?? 6} meses)
            </div>
            <div>
              Base SMMLV adiciones: <strong>{compliance.adicion_base_usada ?? 'NOMINAL_FALLBACK'}</strong> ·{' '}
              {(compliance.adicion_smmlv_pct ?? project.adicion_acumulada_pct).toFixed(2)}%
            </div>
          </div>
        </div>
      </div>

      {/* Contracts & Multi-Year SMMLV Additions */}
      <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <FileSignature className="h-4 w-4 text-blue-900 dark:text-blue-400" />
            Contratos y Adiciones Multi-Vigencia SMMLV (Ley 80/1993 Art. 40 par.)
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Anticipo máx. 50% por contrato individual · Adiciones máx. 50% en SMMLV de cada vigencia
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-xs dark:divide-slate-800">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-600 dark:bg-slate-950 dark:text-slate-400">
              <tr>
                <th className="px-3 py-2 text-left">Contrato</th>
                <th className="px-3 py-2 text-left">Vigencia</th>
                <th className="px-3 py-2 text-right">Valor Inicial (COP / SMMLV)</th>
                <th className="px-3 py-2 text-right">Anticipo / % Contrato</th>
                <th className="px-3 py-2 text-right">Amortizado</th>
                <th className="px-3 py-2 text-right">Adiciones (SMMLV)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {projectContracts.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-4 text-center text-slate-500 dark:text-slate-400">
                    No hay contratos registrados. El motor EVM usa fallback sobre BAC hasta registrar contratos individuales.
                  </td>
                </tr>
              )}
              {projectContracts.map((c) => {
                const smmlv = smmlvForYear(c.anio_suscripcion);
                const valSmmlv = c.valor_inicial_smmlv ?? c.valor_inicial_cop / smmlv;
                const antPct = c.valor_inicial_cop > 0 ? (c.anticipo_solicitado_cop / c.valor_inicial_cop) * 100 : 0;
                const cAdds = projectAdditions.filter((a) => a.contract_id === c.id);
                const addSmmlv = cAdds.reduce(
                  (acc, a) => acc + (a.valor_adicion_smmlv ?? a.valor_adicion_cop / smmlvForYear(a.anio_suscripcion)),
                  0,
                );
                const addPct = valSmmlv > 0 ? (addSmmlv / valSmmlv) * 100 : 0;
                return (
                  <tr key={c.id}>
                    <td className="px-3 py-2">
                      <div className="font-semibold text-slate-900 dark:text-white">{c.numero_contrato}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">{c.contratista}</div>
                    </td>
                    <td className="px-3 py-2 font-mono">{c.anio_suscripcion}</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      <div>{formatCopCompact(c.valor_inicial_cop)}</div>
                      <div className="text-[11px] text-slate-500">{valSmmlv.toFixed(2)} SMMLV</div>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      <div>{formatCopCompact(c.anticipo_solicitado_cop)}</div>
                      <div className={antPct > 50 ? 'font-bold text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}>
                        {antPct.toFixed(1)}%
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatCopCompact(c.anticipo_amortizado_cop ?? 0)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      <div>{addSmmlv.toFixed(2)} SMMLV ({cAdds.length})</div>
                      <div className={addPct > 50 ? 'font-bold text-red-600 dark:text-red-400' : 'text-slate-500'}>
                        {addPct.toFixed(1)}% del valor inicial
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {canManageContracts && (
          <div className="grid grid-cols-1 gap-4 border-t border-slate-200 pt-4 lg:grid-cols-2 dark:border-slate-800">
            <form onSubmit={handleCreateContractSubmit} className="space-y-2.5 text-xs">
              <div className="font-semibold text-slate-800 dark:text-slate-100">Registrar contrato</div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  placeholder="N.º contrato (ej. CTO-001-2026)"
                  value={cNumero}
                  onChange={(e) => setCNumero(e.target.value)}
                  className="rounded border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  required
                  placeholder="Contratista"
                  value={cContratista}
                  onChange={(e) => setCContratista(e.target.value)}
                  className="rounded border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  placeholder="Objeto resumido"
                  value={cObjeto}
                  onChange={(e) => setCObjeto(e.target.value)}
                  className="col-span-2 rounded border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  type="number"
                  placeholder="Año"
                  value={cAnio}
                  onChange={(e) => setCAnio(Number(e.target.value) || 2026)}
                  className="rounded border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  type="number"
                  placeholder="Valor inicial COP"
                  value={cValor}
                  onChange={(e) => setCValor(Number(e.target.value) || 0)}
                  className="rounded border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  type="number"
                  placeholder="Anticipo COP"
                  value={cAnticipo}
                  onChange={(e) => setCAnticipo(Number(e.target.value) || 0)}
                  className="rounded border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  type="number"
                  placeholder="Amortizado COP"
                  value={cAmortizado}
                  onChange={(e) => setCAmortizado(Number(e.target.value) || 0)}
                  className="rounded border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded bg-blue-900 px-3 py-1.5 font-semibold text-white hover:bg-blue-800"
              >
                <Plus className="h-3.5 w-3.5" /> Agregar contrato
              </button>
            </form>

            <form onSubmit={handleCreateAdditionSubmit} className="space-y-2.5 text-xs">
              <div className="font-semibold text-slate-800 dark:text-slate-100">Registrar adición (otrosí en SMMLV)</div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  required
                  value={aContractId}
                  onChange={(e) => setAContractId(e.target.value)}
                  className="rounded border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="">Seleccionar contrato...</option>
                  {projectContracts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.numero_contrato}
                    </option>
                  ))}
                </select>
                <input
                  required
                  placeholder="N.º otrosí (ej. OT-01)"
                  value={aOtrosSi}
                  onChange={(e) => setAOtrosSi(e.target.value)}
                  className="rounded border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  type="number"
                  placeholder="Año vigencia"
                  value={aAnio}
                  onChange={(e) => setAAnio(Number(e.target.value) || 2026)}
                  className="rounded border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  type="number"
                  placeholder="Valor adición COP"
                  value={aValor}
                  onChange={(e) => setAValor(Number(e.target.value) || 0)}
                  className="rounded border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  placeholder="Justificación técnica / decreto incorporación"
                  value={aJust}
                  onChange={(e) => setAJust(e.target.value)}
                  className="col-span-2 rounded border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <button
                type="submit"
                disabled={projectContracts.length === 0}
                className="inline-flex items-center gap-1 rounded bg-slate-900 px-3 py-1.5 font-semibold text-white hover:bg-slate-800 disabled:opacity-40 dark:bg-blue-700"
              >
                <Plus className="h-3.5 w-3.5" /> Agregar otrosí
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Conceptos & Ordenes Verbales */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-2 text-sm font-bold text-slate-900 dark:border-slate-800 dark:text-white">
            <ClipboardCheck className="h-4 w-4 text-blue-900 dark:text-blue-400" />
            Conceptos Vinculantes (Interventoría / Supervisión)
          </div>

          {canIssueConcepto && (
            <form onSubmit={handleAddConcepto} className="space-y-2 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={decision}
                  onChange={(e) => setDecision(e.target.value as 'FAVORABLE' | 'DESFAVORABLE')}
                  className="rounded border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="FAVORABLE">FAVORABLE</option>
                  <option value="DESFAVORABLE">DESFAVORABLE (Bloqueo duro)</option>
                </select>
                <input
                  placeholder="Referencia soporte / acta"
                  value={soporteRef}
                  onChange={(e) => setSoporteRef(e.target.value)}
                  className="rounded border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <textarea
                rows={2}
                required
                placeholder="Sustentación técnica/jurídica..."
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
              />
              <button
                type="submit"
                className="rounded bg-blue-900 px-3 py-1.5 font-semibold text-white hover:bg-blue-800"
              >
                Emitir concepto como {role}
              </button>
            </form>
          )}

          <div className="space-y-2 max-h-56 overflow-y-auto">
            {project.conceptos.map((c) => (
              <div key={c.id} className="rounded border border-slate-200 bg-slate-50 p-2.5 text-xs dark:border-slate-800 dark:bg-slate-950">
                <div className="flex items-center justify-between font-semibold">
                  <span className={c.decision === 'DESFAVORABLE' ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}>
                    {c.autor_rol}: {c.decision}
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">{formatTimestampEs(c.timestamp)}</span>
                </div>
                <p className="mt-1 text-slate-700 dark:text-slate-300">{c.motivo}</p>
                <div className="mt-1 text-[10px] text-slate-500">
                  {c.autor_nombre} · Ref: {c.soporte_ref}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-2 text-sm font-bold text-slate-900 dark:border-slate-800 dark:text-white">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            Formalización de Órdenes Verbales
          </div>

          {canIssueConcepto && (
            <form onSubmit={handleAddOrdenVerbal} className="space-y-2 text-xs">
              <input
                placeholder="Emitida por"
                value={ovEmisor}
                onChange={(e) => setOvEmisor(e.target.value)}
                className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
              />
              <input
                required
                placeholder="Descripción de la instrucción impartida"
                value={ovDesc}
                onChange={(e) => setOvDesc(e.target.value)}
                className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
              />
              <input
                required
                placeholder="Justificación de excepcionalidad"
                value={ovJust}
                onChange={(e) => setOvJust(e.target.value)}
                className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-950"
              />
              <button
                type="submit"
                className="rounded bg-slate-900 px-3 py-1.5 font-semibold text-white hover:bg-slate-800 dark:bg-blue-700"
              >
                Formalizar por escrito
              </button>
            </form>
          )}

          <div className="space-y-2 max-h-56 overflow-y-auto">
            {project.ordenes_verbales.length === 0 && (
              <p className="text-xs text-slate-500 dark:text-slate-400">Sin órdenes verbales excepcionales registradas.</p>
            )}
            {project.ordenes_verbales.map((o) => (
              <div key={o.id} className="rounded border border-slate-200 bg-slate-50 p-2.5 text-xs dark:border-slate-800 dark:bg-slate-950">
                <div className="flex justify-between text-[10px] text-slate-500">
                  <span>Emitida por: {o.emitida_por}</span>
                  <span>{formatDateEs(o.fecha_instruccion)}</span>
                </div>
                <p className="mt-1 font-medium text-slate-900 dark:text-white">{o.descripcion}</p>
                <p className="mt-0.5 text-slate-600 dark:text-slate-300">Excepción: {o.justificacion_excepcion}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Environmental Checklist & FIFO Payments */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-2.5 text-xs lg:col-span-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-2 text-sm font-bold text-slate-900 dark:border-slate-800 dark:text-white">
            <Leaf className="h-4 w-4 text-emerald-600" />
            Checklist Ambiental &amp; Requisitos de Pago
          </div>
          {(
            [
              ['cruce_runap_omec_verificado', 'Cruce RUNAP / OMEC verificado'],
              ['alineacion_pomca_verificada', 'Alineación POMCA verificada'],
              ['restriccion_ley_2_1959_despejada', 'Restricción Ley 2/1959 despejada'],
              ['permisos_car_anla_mads_vigentes', 'Permisos CAR / ANLA / MADS vigentes'],
              ['evidencia_prendimiento_supervivencia', 'Evidencia prendimiento / supervivencia'],
              ['sin_contabilizar_vivero_como_ev', 'Sin contabilizar vivero como EV'],
            ] as const
          ).map(([k, label]) => (
            <label key={k} className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                disabled={isAuditor || !canIssueConcepto}
                checked={project.environmental[k]}
                onChange={(e) => toggleEnvField(k, e.target.checked)}
              />
              {label}
            </label>
          ))}

          <div className="border-t border-slate-200 pt-2.5 dark:border-slate-800 space-y-2">
            {(
              [
                ['seguridad_social_arl_parafiscales', 'Seguridad social, ARL y parafiscales al día'],
                ['permanencia_discapacidad_dec0287', 'Permanencia personal discapacidad (Dec. 0287/2026)'],
                ['fiducia_mercantil_anticipo', 'Fiducia mercantil para manejo de anticipo'],
                ['garantia_anticipo_100', 'Garantía de anticipo al 100%'],
                ['poliza_rce_vigente', 'Póliza RCE vigente'],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  disabled={isAuditor || !canIssueConcepto}
                  checked={project.pagos_checks[k]}
                  onChange={(e) => togglePaymentCheck(k, e.target.checked)}
                />
                {label}
              </label>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2 dark:border-slate-800">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <ReceiptText className="h-4 w-4 text-blue-900 dark:text-blue-400" />
              Cola de Pagos FIFO (Derecho de Turno)
            </div>
            <span className="text-[11px] text-slate-500">Ley 80/1993 Art. 4 num. 10</span>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-xs dark:divide-slate-800">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-600 dark:bg-slate-950 dark:text-slate-400">
                <tr>
                  <th className="px-2 py-2 text-left">Turno</th>
                  <th className="px-2 py-2 text-left">Radicado / Contratista</th>
                  <th className="px-2 py-2 text-right">Valor</th>
                  <th className="px-2 py-2 text-left">Estado</th>
                  <th className="px-2 py-2 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {project.pagos_fifo.map((pay) => (
                  <tr key={pay.id}>
                    <td className="px-2 py-2 font-mono">#{pay.orden_turno}</td>
                    <td className="px-2 py-2">
                      <div className="font-semibold text-slate-900 dark:text-white">{pay.radicado}</div>
                      <div className="text-[11px] text-slate-500">{pay.contratista} · {pay.tipo_egreso}</div>
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">{formatCop(pay.valor_cop)}</td>
                    <td className="px-2 py-2">
                      <span
                        className={`inline-block border px-1.5 py-0.5 text-[10px] font-semibold ${
                          pay.estado === 'PAGADO'
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300'
                            : pay.estado === 'BLOQUEADO'
                            ? 'border-red-300 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300'
                            : 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-300'
                        }`}
                      >
                        {pay.estado}
                      </span>
                    </td>
                    <td className="px-2 py-2 text-right">
                      {pay.estado !== 'PAGADO' && canPay && (
                        <button
                          type="button"
                          onClick={() => handleProcessFifo(pay)}
                          className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                        >
                          Evaluar pago
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Immutable SHA-256 Audit Log */}
      <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <History className="h-4 w-4 text-blue-900 dark:text-blue-400" />
            Bitácora de Auditoría Inmutable (Cadena SHA-256)
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {auditChainStatus && (
              <span
                className={`inline-flex items-center gap-1 border px-2 py-1 text-[11px] font-semibold ${
                  auditChainStatus.valid
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300'
                    : 'border-red-300 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300'
                }`}
              >
                {auditChainStatus.valid ? (
                  <ShieldCheck className="h-3.5 w-3.5" />
                ) : (
                  <ShieldX className="h-3.5 w-3.5" />
                )}
                {auditChainStatus.valid
                  ? `Cadena íntegra (${auditChainStatus.checkedCount} eventos)`
                  : `Alteración detectada en ${auditChainStatus.brokenAtId ?? 'registro'}`}
              </span>
            )}
            <button
              type="button"
              onClick={handleVerifyChain}
              disabled={verifyingChain}
              className="rounded bg-blue-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
            >
              {verifyingChain ? 'Verificando...' : 'Verificar cadena SHA-256'}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-xs dark:divide-slate-800">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-600 dark:bg-slate-950 dark:text-slate-400">
              <tr>
                <th className="px-3 py-2 text-left">Fecha / Actor</th>
                <th className="px-3 py-2 text-left">Acción / Detalle</th>
                <th className="px-3 py-2 text-left">Resultado</th>
                <th className="px-3 py-2 text-left">Hash SHA-256</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {projectAudit.map((entry) => (
                <tr key={entry.id}>
                  <td className="px-3 py-2 whitespace-nowrap">
                    <div className="font-mono text-[10px] text-slate-500">{formatTimestampEs(entry.timestamp)}</div>
                    <div className="font-semibold text-slate-900 dark:text-white">{entry.usuario}</div>
                    <div className="text-[10px] text-slate-500">{entry.rol}</div>
                  </td>
                  <td className="px-3 py-2">
                    <div className="font-semibold text-slate-900 dark:text-white">{entry.accion}</div>
                    <div className="text-slate-600 dark:text-slate-300">{entry.detalle}</div>
                    {entry.cita_legal && (
                      <div className="font-mono text-[10px] text-slate-500">{entry.cita_legal}</div>
                    )}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    <span
                      className={`inline-block border px-1.5 py-0.5 text-[10px] font-semibold ${
                        entry.resultado === 'PERMITIDO'
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : 'border-red-300 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300'
                      }`}
                    >
                      {entry.resultado}
                    </span>
                  </td>
                  <td className="px-3 py-2 font-mono text-[10px] text-slate-500 whitespace-nowrap">
                    {entry.entry_hash ? `${entry.entry_hash.slice(0, 14)}…` : 'sin hash'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
