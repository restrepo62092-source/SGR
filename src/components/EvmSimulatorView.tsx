import React, { useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Info,
  RotateCcw,
  Save,
  ShieldAlert,
  Sliders,
} from 'lucide-react';
import type { Project, Role, SmmlvVigencia, SystemConfig } from '../shared/types';
import { evaluateCompliance, evaluateEvm, getTcpiMarginInfo } from '../shared/evm';
import {
  STAGE_LABELS,
  formatCop,
  formatCopCompact,
  formatCopMillions,
  formatDateEs,
  formatPct,
  formatPp,
  semaforoDotClass,
  semaforoLabel,
  semaforoSurfaceClass,
  semaforoTextClass,
} from '../lib/format';

interface EvmSimulatorViewProps {
  project: Project;
  allProjects: Project[];
  config: SystemConfig;
  smmlvVigencias: SmmlvVigencia[];
  currentRole: Role;
  onSelectProjectId: (id: string) => void;
  onSaveProject: (updated: Project, summary: string) => Promise<void>;
  onAskAssistant: (prompt: string) => void;
}

export const EvmSimulatorView: React.FC<EvmSimulatorViewProps> = ({
  project,
  allProjects,
  config,
  smmlvVigencias,
  currentRole,
  onSelectProjectId,
  onSaveProject,
  onAskAssistant,
}) => {
  const [draft, setDraft] = useState<Project>(project);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(project);
  }, [project]);

  const canSave = currentRole === 'SUPERVISOR' || currentRole === 'ORDENADOR_GASTO';
  const tcpiMargin = useMemo(() => getTcpiMarginInfo(config), [config]);

  const evm = useMemo(() => evaluateEvm(draft, config), [draft, config]);
  const compliance = useMemo(
    () => evaluateCompliance(draft, config, evm, smmlvVigencias),
    [draft, config, evm, smmlvVigencias],
  );

  const baselineEvm = useMemo(() => evaluateEvm(project, config), [project, config]);
  const hasChanges =
    draft.pct_planificado !== project.pct_planificado ||
    draft.pct_fisico_real !== project.pct_fisico_real ||
    draft.ac_devengado_obra !== project.ac_devengado_obra ||
    draft.ac_anticipo_transito !== project.ac_anticipo_transito ||
    draft.pac_comprometido_pct !== project.pac_comprometido_pct ||
    draft.prorroga_6m_meses !== project.prorroga_6m_meses ||
    draft.prorroga_6m_aprobada !== project.prorroga_6m_aprobada ||
    draft.prorroga_6m_en_tramite !== project.prorroga_6m_en_tramite ||
    draft.dias_suspendidos_tramite !== project.dias_suspendidos_tramite;

  const chartData = useMemo(() => {
    const baseSeries = draft.serie_mensual || [];
    const lastIdx = baseSeries.length - 1;
    return baseSeries.map((pt, idx) => {
      const isCurrent = idx === lastIdx || pt.mes === draft.mes_corte;
      const pv = isCurrent ? evm.pv : pt.pv_acumulado;
      const ev = isCurrent ? evm.ev : pt.ev_acumulado;
      const acDev = isCurrent ? evm.ac_devengado : pt.ac_devengado_acumulado;
      const acAnt = isCurrent ? evm.ac_anticipo : pt.ac_anticipo_acumulado;
      return {
        mes: `M${pt.mes}`,
        pv_m: Number((pv / 1_000_000).toFixed(2)),
        ev_m: Number((ev / 1_000_000).toFixed(2)),
        ac_dev_m: Number((acDev / 1_000_000).toFixed(2)),
        ac_total_m: Number(((acDev + acAnt) / 1_000_000).toFixed(2)),
      };
    });
  }, [draft, evm]);

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      await onSaveProject(
        draft,
        `Actualización desde Simulador EVM (EV=${formatPct(draft.pct_fisico_real)}, AC devengado=${formatCopCompact(draft.ac_devengado_obra)}, anticipo=${formatCopCompact(draft.ac_anticipo_transito)}).`,
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Simulador EVM y Escenarios de Prórroga
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Cálculo estricto de CV, CPI, CSI, TCPI, EAC y VAC sobre <strong>ac_devengado_obra</strong>; anticipo
            mostrado de forma informativa separada.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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

          <button
            type="button"
            disabled={!hasChanges}
            onClick={() => setDraft(project)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Restablecer
          </button>

          <button
            type="button"
            disabled={!canSave || !hasChanges || saving}
            onClick={handleSave}
            title={!canSave ? 'Solo SUPERVISOR u ORDENADOR_GASTO pueden guardar cambios.' : undefined}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-40"
          >
            <Save className="h-3.5 w-3.5" /> {saving ? 'Guardando...' : 'Guardar escenario'}
          </button>
        </div>
      </div>

      {/* Mode Banner */}
      <div className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700 md:flex-row md:items-center md:justify-between dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300">
        <div className="flex items-start gap-2">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-900 dark:text-blue-400" />
          <span>
            <strong>Rango TCPI activo:</strong>{' '}
            {config.strict_mode ? (
              <span className="font-semibold text-red-700 dark:text-red-400">
                MODO ESTRICTO (Verde ≤ {tcpiMargin.verde_max.toFixed(2)} · Banda de margen desactivada)
              </span>
            ) : (
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                MODO ESTÁNDAR (Verde ≤ {tcpiMargin.verde_max.toFixed(2)} · Margen (1.00, {tcpiMargin.verde_max.toFixed(2)}])
              </span>
            )}{' '}
            — {tcpiMargin.tooltip}
          </span>
        </div>
        <span className="shrink-0 font-mono text-[11px] text-slate-500 dark:text-slate-400">
          Etapa: {STAGE_LABELS[project.etapa]} · BAC: {formatCopCompact(draft.bac_cop)}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Controls Column */}
        <div className="space-y-4 xl:col-span-4">
          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2 border-b border-slate-200 pb-2 text-sm font-bold text-slate-900 dark:border-slate-800 dark:text-white">
              <Sliders className="h-4 w-4 text-blue-900 dark:text-blue-400" /> Variables EVM (Base Obra Devengada)
            </div>

            <div>
              <div className="flex justify-between text-xs font-medium text-slate-700 dark:text-slate-200">
                <span>% Planificado (PV / BAC)</span>
                <span className="font-mono font-semibold">{formatPct(draft.pct_planificado)}</span>
              </div>
              <input
                type="range"
                min={1}
                max={100}
                step={0.5}
                value={draft.pct_planificado}
                onChange={(e) => setDraft({ ...draft, pct_planificado: Number(e.target.value) })}
                className="mt-1.5 w-full accent-blue-900"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-medium text-slate-700 dark:text-slate-200">
                <span>% Físico Real (EV / BAC)</span>
                <span className="font-mono font-semibold">{formatPct(draft.pct_fisico_real)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={0.5}
                value={draft.pct_fisico_real}
                onChange={(e) => setDraft({ ...draft, pct_fisico_real: Number(e.target.value) })}
                className="mt-1.5 w-full accent-emerald-600"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-medium text-slate-700 dark:text-slate-200">
                <span>AC Devengado Obra (COP)</span>
                <span className="font-mono font-semibold">{formatCopCompact(draft.ac_devengado_obra)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.round(draft.bac_cop * 1.4)}
                step={Math.max(1_000_000, Math.round(draft.bac_cop / 200))}
                value={draft.ac_devengado_obra}
                onChange={(e) => setDraft({ ...draft, ac_devengado_obra: Number(e.target.value) })}
                className="mt-1.5 w-full accent-slate-900 dark:accent-slate-200"
              />
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {formatCop(draft.ac_devengado_obra)} (alimenta CV, CPI, CSI, TCPI, EAC y VAC)
              </p>
            </div>

            <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
              <div className="flex justify-between text-xs font-medium text-amber-800 dark:text-amber-400">
                <span>Anticipo en Tránsito (Informativo)</span>
                <span className="font-mono font-semibold">{formatCopCompact(draft.ac_anticipo_transito)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.round(draft.bac_cop * 0.75)}
                step={Math.max(1_000_000, Math.round(draft.bac_cop / 200))}
                value={draft.ac_anticipo_transito}
                onChange={(e) => setDraft({ ...draft, ac_anticipo_transito: Number(e.target.value) })}
                className="mt-1.5 w-full accent-amber-600"
              />
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                AC Total (Devengado + Anticipo): <strong>{formatCop(evm.ac_total)}</strong>
              </p>
            </div>

            <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
              <div className="flex justify-between text-xs font-medium text-slate-700 dark:text-slate-200">
                <span>PAC Comprometido (%)</span>
                <span className="font-mono font-semibold">{draft.pac_comprometido_pct.toFixed(1)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={draft.pac_comprometido_pct}
                onChange={(e) => setDraft({ ...draft, pac_comprometido_pct: Number(e.target.value) })}
                className="mt-1.5 w-full accent-amber-600"
              />
            </div>
          </div>

          {/* Prorroga 6 + 12 = 18m */}
          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                Reloj 6m + Prórroga (hasta 12m)
              </span>
              <span className="shrink-0 border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                [PENDIENTE VERIFICACIÓN 2025]
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={draft.prorroga_6m_en_tramite}
                  onChange={(e) => setDraft({ ...draft, prorroga_6m_en_tramite: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300"
                />
                En trámite
              </label>
              <label className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={draft.prorroga_6m_aprobada}
                  onChange={(e) => setDraft({ ...draft, prorroga_6m_aprobada: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300"
                />
                Prórroga aprobada
              </label>
            </div>

            <div>
              <div className="flex justify-between text-xs text-slate-700 dark:text-slate-200">
                <span>Meses de prórroga adicional (0–12m)</span>
                <span className="font-mono font-semibold">{draft.prorroga_6m_meses ?? 0} m</span>
              </div>
              <input
                type="range"
                min={0}
                max={12}
                step={1}
                value={draft.prorroga_6m_meses ?? 0}
                onChange={(e) => setDraft({ ...draft, prorroga_6m_meses: Number(e.target.value) })}
                className="mt-1 w-full accent-blue-900"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                Días suspendidos en trámite
              </label>
              <input
                type="number"
                min={0}
                max={365}
                value={draft.dias_suspendidos_tramite ?? 0}
                onChange={(e) =>
                  setDraft({ ...draft, dias_suspendidos_tramite: Math.max(0, Number(e.target.value) || 0) })
                }
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div className="rounded border border-slate-200 bg-slate-50 p-2.5 text-[11px] text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
              <div>
                Tope aplicado:{' '}
                <strong>{compliance.prorroga_total_meses_aplicados ?? 6} meses</strong> (6 base +{' '}
                {compliance.prorroga_extra_meses_aplicados ?? 0} prórroga)
              </div>
              <div>
                Fecha límite proyectada:{' '}
                <strong>{compliance.fecha_limite_liberacion_6m ? formatDateEs(compliance.fecha_limite_liberacion_6m) : 'N/A'}</strong>
              </div>
              <div>
                Días restantes:{' '}
                <strong className={compliance.reloj_6m_vencido ? 'text-red-600 dark:text-red-400' : ''}>
                  {compliance.dias_hasta_liberacion_6m ?? 'N/A'}
                </strong>
              </div>
            </div>
          </div>

          {/* Anticipo per-contract readout */}
          <div className="rounded-lg border border-slate-200 bg-white p-4 text-xs space-y-2 dark:border-slate-800 dark:bg-slate-900">
            <div className="font-bold text-slate-900 dark:text-white">
              Control Tope Anticipo 50% (Ley 80/1993 Art. 40 par.)
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">Base de evaluación:</span>
              <span className="font-mono font-semibold text-slate-900 dark:text-white">
                {evm.anticipo_base_usada ?? 'BAC_FALLBACK'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">Máximo % en contrato individual:</span>
              <span className="font-mono font-semibold">
                {evm.anticipo_max_pct_contrato !== undefined
                  ? `${evm.anticipo_max_pct_contrato.toFixed(1)}%`
                  : `${evm.anticipo_pct_sobre_bac.toFixed(1)}% (s/BAC)`}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-400">Estado tope 50%:</span>
              <span
                className={`font-semibold ${
                  evm.alerta_anticipo_tope_50
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {evm.alerta_anticipo_tope_50 ? 'EXCEDE 50%' : 'Dentro del tope'}
              </span>
            </div>
            {evm.contratos_con_exceso_anticipo && evm.contratos_con_exceso_anticipo.length > 0 && (
              <div className="rounded border border-red-200 bg-red-50 p-2 text-[11px] text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
                Contratos con exceso: {evm.contratos_con_exceso_anticipo.join(', ')}
              </div>
            )}
          </div>
        </div>

        {/* Chart & Metrics Column */}
        <div className="space-y-4 xl:col-span-8">
          {/* Metrics Grid */}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <div className="rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">CPI (EV / AC Dev.)</div>
              <div className={`mt-1 text-2xl font-bold tabular-nums ${semaforoTextClass(evm.cpi_semaforo)}`}>
                {evm.cpi_texto}
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400">Base: {baselineEvm.cpi_texto}</div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">SPI (EV / PV)</div>
              <div className={`mt-1 text-2xl font-bold tabular-nums ${semaforoTextClass(evm.spi_semaforo)}`}>
                {evm.spi_texto}
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400">Base: {baselineEvm.spi_texto}</div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">CSI (CPI × SPI)</div>
              <div className={`mt-1 text-2xl font-bold tabular-nums ${semaforoTextClass(evm.csi_semaforo)}`}>
                {evm.csi_texto}
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400">Δ Fís-Fin: {formatPp(evm.delta_fisico_financiero_pp)}</div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Semáforo Global</div>
              <div className="mt-1.5">
                <span
                  className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-xs font-bold ${semaforoSurfaceClass(
                    evm.estado_semaforo,
                  )}`}
                >
                  <span className={`h-2.5 w-2.5 rounded-full ${semaforoDotClass(evm.estado_semaforo)}`} />
                  {semaforoLabel(evm.estado_semaforo)}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900" title={tcpiMargin.tooltip}>
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <span>TCPI_BAC</span>
                {evm.tcpi_bac_alerta_margen && (
                  <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-400">Margen</span>
                )}
              </div>
              <div className={`mt-1 text-xl font-bold tabular-nums ${semaforoTextClass(evm.tcpi_bac_semaforo)}`}>
                {evm.tcpi_bac_texto}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                TCPI_EAC: <strong className={semaforoTextClass(evm.tcpi_eac_semaforo)}>{evm.tcpi_eac_texto}</strong>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">EAC Típico (BAC / CPI)</div>
              <div className="mt-1 text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                {evm.eac_2_texto}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                ETC: {evm.etc_tipico !== null ? formatCopCompact(evm.etc_tipico) : 'N/A'} · EAC Comp: {evm.eac_3_texto}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">VAC (BAC − EAC Típico)</div>
              <div
                className={`mt-1 text-xl font-bold tabular-nums ${
                  (evm.vac_tipico ?? 0) < 0 ? 'text-red-600 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {evm.vac_tipico !== null ? formatCopMillions(evm.vac_tipico) : 'N/A'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                CV: {formatCopCompact(evm.cv)} · SV: {formatCopCompact(evm.sv)}
              </div>
            </div>
          </div>

          {/* S-Curve */}
          <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Curva S Acumulada (Millones COP)
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  PV, EV, AC devengado (base EVM) y AC total (informativo con anticipo en tránsito).
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onAskAssistant(
                    `Analiza el escenario EVM actual de ${draft.codigo_bpin}: CPI=${evm.cpi_texto}, SPI=${evm.spi_texto}, TCPI_BAC=${evm.tcpi_bac_texto}, AC devengado=${formatCopCompact(evm.ac_devengado)} y anticipo=${formatCopCompact(evm.ac_anticipo)}. ¿Qué controles normativos aplican?`,
                  )
                }
                className="rounded border border-blue-900/25 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-900 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300"
              >
                Consultar escenario en Asistente
              </button>
            </div>

            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 8, right: 20, left: 4, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="mes" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `$${v}M`} />
                  <Tooltip
                    formatter={(value: unknown, name: unknown) => [
                      `$${Number(value ?? 0).toLocaleString('es-CO')} M`,
                      String(name),
                    ]}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="pv_m" name="PV Planificado" stroke="#1e3a8a" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="ev_m" name="EV Ganado" stroke="#16a34a" strokeWidth={2.5} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="ac_dev_m" name="AC Devengado (Base)" stroke="#dc2626" strokeWidth={2} dot={{ r: 3 }} />
                  <Line
                    type="monotone"
                    dataKey="ac_total_m"
                    name="AC Total (Dev. + Ant.)"
                    stroke="#d97706"
                    strokeWidth={1.75}
                    strokeDasharray="5 4"
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Compliance Alerts */}
          <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <ShieldAlert className="h-4 w-4 text-red-600" /> Alertas Normativas Evaluadas ({compliance.alertas.length})
            </div>
            {compliance.alertas.length === 0 ? (
              <p className="text-xs text-emerald-700 dark:text-emerald-400">
                Sin alertas críticas activas para los parámetros simulados.
              </p>
            ) : (
              <div className="space-y-2">
                {compliance.alertas.map((al) => (
                  <div
                    key={al.codigo}
                    className={`rounded border px-3 py-2 text-xs ${
                      al.severidad === 'ROJO'
                        ? 'border-red-200 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200'
                        : al.severidad === 'AMARILLO'
                        ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200'
                        : 'border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                      <span className="inline-flex items-center gap-1.5">
                        <AlertTriangle className="h-3.5 w-3.5" /> {al.titulo}
                      </span>
                      <span className="font-mono text-[10px] opacity-80">{al.cita_legal}</span>
                    </div>
                    <p className="mt-1 opacity-90">{al.detalle}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
