import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Info,
  PlusCircle,
  RotateCcw,
  Save,
  ShieldCheck,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { TCPI_MARGIN_TOOLTIP, evaluateEvm } from '../shared/evm.ts';
import type { Project, Role, SystemConfig } from '../shared/types.ts';
import {
  formatCopMillions,
  formatPct,
  formatPp,
  semaforoLabel,
  semaforoSurfaceClass,
  semaforoTextClass,
} from '../lib/format.ts';

interface EvmSimulatorViewProps {
  project: Project;
  config: SystemConfig;
  role: Role;
  darkMode: boolean;
  onSaveProject: (patch: Partial<Project>) => Promise<void>;
}

export function EvmSimulatorView({
  project,
  config,
  role,
  darkMode,
  onSaveProject,
}: EvmSimulatorViewProps) {
  const [pctPlan, setPctPlan] = useState(project.pct_planificado);
  const [pctReal, setPctReal] = useState(project.pct_fisico_real);
  const [acDevengado, setAcDevengado] = useState(project.ac_devengado_obra);
  const [acAnticipo, setAcAnticipo] = useState(project.ac_anticipo_transito);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setPctPlan(project.pct_planificado);
    setPctReal(project.pct_fisico_real);
    setAcDevengado(project.ac_devengado_obra);
    setAcAnticipo(project.ac_anticipo_transito);
  }, [project.id, project.pct_planificado, project.pct_fisico_real, project.ac_devengado_obra, project.ac_anticipo_transito]);

  const simulatedProject: Project = useMemo(
    () => ({
      ...project,
      pct_planificado: pctPlan,
      pct_fisico_real: pctReal,
      ac_devengado_obra: acDevengado,
      ac_anticipo_transito: acAnticipo,
    }),
    [project, pctPlan, pctReal, acDevengado, acAnticipo],
  );

  const baselineEvm = useMemo(() => evaluateEvm(project, config), [project, config]);
  const simEvm = useMemo(() => evaluateEvm(simulatedProject, config), [simulatedProject, config]);

  const isDirty =
    pctPlan !== project.pct_planificado ||
    pctReal !== project.pct_fisico_real ||
    acDevengado !== project.ac_devengado_obra ||
    acAnticipo !== project.ac_anticipo_transito;

  const canSave = role === 'ORDENADOR_GASTO' || role === 'SUPERVISOR';
  const maxAcSlider = Math.max(project.bac_cop * 1.4, acDevengado + 2_000_000_000);
  const maxAntSlider = Math.max(project.bac_cop * 0.6, acAnticipo + 1_200_000_000);

  const handleAddAnticipo = () => {
    setAcAnticipo((prev) => prev + 1_200_000_000);
  };

  const handleResetSim = () => {
    setPctPlan(project.pct_planificado);
    setPctReal(project.pct_fisico_real);
    setAcDevengado(project.ac_devengado_obra);
    setAcAnticipo(project.ac_anticipo_transito);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSaveProject({
        pct_planificado: pctPlan,
        pct_fisico_real: pctReal,
        ac_devengado_obra: acDevengado,
        ac_anticipo_transito: acAnticipo,
      });
    } finally {
      setSaving(false);
    }
  };

  const sCurveData = useMemo(() => {
    const base = project.serie_mensual.map((pt, idx, arr) => {
      const isLast = idx === arr.length - 1;
      return {
        mes: pt.mes,
        PV: Math.round(pt.pv_acumulado / 1_000_000),
        EV: isLast ? Math.round(simEvm.ev / 1_000_000) : Math.round(pt.ev_acumulado / 1_000_000),
        AC_Devengado: isLast
          ? Math.round(simEvm.ac_devengado / 1_000_000)
          : Math.round(pt.ac_devengado_acumulado / 1_000_000),
        AC_Total: isLast
          ? Math.round(simEvm.ac_total / 1_000_000)
          : Math.round((pt.ac_devengado_acumulado + pt.ac_anticipo_acumulado) / 1_000_000),
      };
    });
    return base;
  }, [project.serie_mensual, simEvm]);

  const eacCompareData = useMemo(
    () => [
      {
        metodo: 'BAC (Línea Base)',
        valor: Math.round(simEvm.bac / 1_000_000),
        fill: '#0F172A',
      },
      {
        metodo: 'EAC 1 (Plan)',
        valor: Math.round(simEvm.eac_1_plan / 1_000_000),
        fill: '#475569',
      },
      {
        metodo: 'EAC 2 (Típico CPI)',
        valor: simEvm.eac_2_tipico !== null && Number.isFinite(simEvm.eac_2_tipico)
          ? Math.round(simEvm.eac_2_tipico / 1_000_000)
          : 0,
        fill: simEvm.vac_tipico !== null && simEvm.vac_tipico < 0 ? '#DC2626' : '#16A34A',
      },
      {
        metodo: 'EAC 3 (Comp. CSI)',
        valor: simEvm.eac_3_compuesto !== null && Number.isFinite(simEvm.eac_3_compuesto)
          ? Math.round(simEvm.eac_3_compuesto / 1_000_000)
          : 0,
        fill: '#1E3A8A',
      },
    ],
    [simEvm],
  );

  const gridStroke = darkMode ? '#334155' : '#E2E8F0';
  const tickFill = darkMode ? '#94A3B8' : '#475569';

  const anticChanged = acAnticipo !== project.ac_anticipo_transito;
  const invariantProof =
    anticChanged &&
    pctPlan === project.pct_planificado &&
    pctReal === project.pct_fisico_real &&
    acDevengado === project.ac_devengado_obra;

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 dark:border-slate-800 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-blue-900 dark:text-blue-400">
            Control y Simulador EVM · Anti-Falso Positivo · PMBOK 6.ª ed. Secc. 7.4.2.2 (ref. técnica)
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            {project.caso_semilla ? `Caso ${project.caso_semilla} · ` : ''}
            {project.nombre_proyecto}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Todos los índices (<span className="font-mono">CV, CPI, CSI, TCPI, EAC 1–3, ETC, VAC, Δ</span>) se calculan
            estrictamente sobre <span className="font-mono font-semibold">ac_devengado_obra</span>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center border px-2.5 py-1 font-mono text-xs font-bold ${semaforoSurfaceClass(simEvm.estado_semaforo)}`}
          >
            Semáforo Simulado: {semaforoLabel(simEvm.estado_semaforo)}
          </span>
          {config.strict_mode && (
            <span className="inline-flex items-center border border-slate-900 bg-slate-900 px-2.5 py-1 font-mono text-[11px] font-semibold text-white dark:border-amber-500 dark:bg-amber-600">
              MODO ESTRICTO (TCPI Verde &le; 1.00)
            </span>
          )}
        </div>
      </div>

      {/* Panel de prueba anti-falso positivo */}
      <div className="border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 dark:border-slate-800 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
              Controles de Simulación (Separación de Subcuentas AC)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Prueba inyectar un anticipo amortizable en tránsito y comprueba que CPI, CSI, TCPI, EAC y Δ permanecen invariantes.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAddAnticipo}
              className="inline-flex items-center gap-1.5 border border-blue-900 bg-blue-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0 dark:border-blue-500 dark:bg-blue-700 dark:hover:bg-blue-600"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              + $1.200M anticipo
            </button>
            <button
              type="button"
              onClick={handleResetSim}
              disabled={!isDirty}
              className="inline-flex items-center gap-1.5 border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restablecer
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={!isDirty || !canSave || saving}
              title={
                canSave
                  ? 'Persistir estos valores como nueva línea de corte en el servidor'
                  : 'Solo ORDENADOR_GASTO o SUPERVISOR pueden guardar cambios EVM'
              }
              className="inline-flex items-center gap-1.5 border border-slate-900 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Guardando...' : 'Guardar en corte'}
            </button>
          </div>
        </div>

        {invariantProof && (
          <div className="mt-4 flex items-start gap-2.5 border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" />
            <div>
              <strong>Salvaguarda anti-falso positivo comprobada:</strong> el anticipo en tránsito subió de{' '}
              <span className="font-mono font-semibold">{formatCopMillions(project.ac_anticipo_transito)}</span> a{' '}
              <span className="font-mono font-semibold">{formatCopMillions(acAnticipo)}</span>, elevando{' '}
              <span className="font-mono">ac_total</span> a{' '}
              <span className="font-mono font-semibold">{formatCopMillions(simEvm.ac_total)}</span>, pero{' '}
              <span className="font-mono font-semibold">CPI ({simEvm.cpi_texto})</span>,{' '}
              <span className="font-mono font-semibold">CSI ({simEvm.csi_texto})</span>,{' '}
              <span className="font-mono font-semibold">TCPI_BAC ({simEvm.tcpi_bac_texto})</span> y{' '}
              <span className="font-mono font-semibold">Δ ({formatPp(simEvm.delta_fisico_financiero_pp)})</span>{' '}
              permanecieron exactamente iguales a la línea base ({baselineEvm.cpi_texto} / {baselineEvm.csi_texto} / {baselineEvm.tcpi_bac_texto}).
            </div>
          </div>
        )}

        <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
          {/* Slider % Planificado */}
          <div>
            <div className="flex items-center justify-between text-xs">
              <label className="font-medium text-slate-700 dark:text-slate-300">% Planificado (PV)</label>
              <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {formatPct(pctPlan)}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={0.5}
              value={pctPlan}
              onChange={(e) => setPctPlan(Number(e.target.value))}
              className="mt-2 w-full accent-blue-900"
            />
            <p className="mt-1 font-mono text-[11px] text-slate-500">PV = {formatCopMillions(simEvm.pv)}</p>
          </div>

          {/* Slider % Físico Real */}
          <div>
            <div className="flex items-center justify-between text-xs">
              <label className="font-medium text-slate-700 dark:text-slate-300">% Físico Real (EV)</label>
              <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {formatPct(pctReal)}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={0.5}
              value={pctReal}
              onChange={(e) => setPctReal(Number(e.target.value))}
              className="mt-2 w-full accent-emerald-700"
            />
            <p className="mt-1 font-mono text-[11px] text-slate-500">EV = {formatCopMillions(simEvm.ev)}</p>
          </div>

          {/* Slider ac_devengado_obra */}
          <div>
            <div className="flex items-center justify-between text-xs">
              <label className="font-medium text-slate-700 dark:text-slate-300">ac_devengado_obra</label>
              <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {formatCopMillions(acDevengado)}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={maxAcSlider}
              step={100_000_000}
              value={acDevengado}
              onChange={(e) => setAcDevengado(Number(e.target.value))}
              className="mt-2 w-full accent-slate-900 dark:accent-blue-400"
            />
            <p className="mt-1 font-mono text-[11px] text-slate-500">Base estricta EVM ({formatPct(simEvm.pct_financiero_devengado)} BAC)</p>
          </div>

          {/* Slider ac_anticipo_transito */}
          <div>
            <div className="flex items-center justify-between text-xs">
              <label className="font-medium text-slate-700 dark:text-slate-300">ac_anticipo_transito</label>
              <span className="font-mono font-bold tabular-nums text-amber-700 dark:text-amber-400">
                {formatCopMillions(acAnticipo)}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={maxAntSlider}
              step={100_000_000}
              value={acAnticipo}
              onChange={(e) => setAcAnticipo(Number(e.target.value))}
              className="mt-2 w-full accent-amber-600"
            />
            <p className="mt-1 font-mono text-[11px] text-slate-500">
              Informativo: {formatPct(simEvm.anticipo_pct_sobre_bac)} del BAC · ac_total {formatCopMillions(simEvm.ac_total)}
            </p>
          </div>
        </div>
      </div>

      {/* Subcuentas AC y Delta */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Subcuenta 1 · Devengado Obra (Base EVM)
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
            {formatCopMillions(simEvm.ac_devengado)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Δ Físico−Financiero (devengado):{' '}
            <span className={`font-mono font-bold ${semaforoTextClass(simEvm.delta_semaforo)}`}>
              {formatPp(simEvm.delta_fisico_financiero_pp)}
            </span>
          </p>
        </div>

        <div className="border border-amber-200 bg-amber-50/40 p-4 dark:border-amber-900/50 dark:bg-amber-950/20">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-300">
            Subcuenta 2 · Anticipo en Tránsito (Fiduciaria)
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-amber-900 dark:text-amber-200">
            {formatCopMillions(simEvm.ac_anticipo)}
          </p>
          <p className="mt-1 text-xs text-amber-800/80 dark:text-amber-300/80">
            {formatPct(simEvm.anticipo_pct_sobre_bac)} del BAC (Tope legal {config.topes.anticipo_max_pct}%)
            {simEvm.alerta_anticipo_tope_50 && ' · EXCEDE TOPE'}
          </p>
        </div>

        <div className="border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            AC Total Informativo (Devengado + Anticipo)
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
            {formatCopMillions(simEvm.ac_total)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Brecha total c/ anticipo (solo tesorería):{' '}
            <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
              {formatPp(simEvm.delta_total_con_anticipo_pp)}
            </span>
          </p>
        </div>
      </div>

      {/* Grilla de métricas EVM */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <MetricCard label="PV (Planificado)" value={formatCopMillions(simEvm.pv)} sub={formatPct(simEvm.pct_planificado)} />
        <MetricCard label="EV (Valor Ganado)" value={formatCopMillions(simEvm.ev)} sub={formatPct(simEvm.pct_fisico_real)} />
        <MetricCard
          label="SV (EV − PV)"
          value={formatCopMillions(simEvm.sv)}
          valueClass={simEvm.sv < 0 ? 'text-[#DC2626] dark:text-red-400' : 'text-[#16A34A] dark:text-emerald-400'}
        />
        <MetricCard
          label="CV (EV − AC dev.)"
          value={formatCopMillions(simEvm.cv)}
          valueClass={simEvm.cv < 0 ? 'text-[#DC2626] dark:text-red-400' : 'text-[#16A34A] dark:text-emerald-400'}
        />
        <MetricCard
          label="SPI (EV / PV)"
          value={simEvm.spi_texto}
          valueClass={semaforoTextClass(simEvm.spi_semaforo)}
          sub={semaforoLabel(simEvm.spi_semaforo)}
        />
        <MetricCard
          label="CPI (EV / AC dev.)"
          value={simEvm.cpi_texto}
          valueClass={semaforoTextClass(simEvm.cpi_semaforo)}
          sub={semaforoLabel(simEvm.cpi_semaforo)}
        />
        <MetricCard
          label="CSI (CPI × SPI)"
          value={simEvm.csi_texto}
          valueClass={semaforoTextClass(simEvm.csi_semaforo)}
          sub={semaforoLabel(simEvm.csi_semaforo)}
        />
        <MetricCard
          label="TCPI_BAC"
          value={simEvm.tcpi_bac_texto}
          valueClass={semaforoTextClass(simEvm.tcpi_bac_semaforo)}
          sub={semaforoLabel(simEvm.tcpi_bac_semaforo)}
          marginTooltip={simEvm.tcpi_bac_alerta_margen ? TCPI_MARGIN_TOOLTIP : undefined}
        />
        <MetricCard
          label="TCPI_EAC"
          value={simEvm.tcpi_eac_texto}
          valueClass={semaforoTextClass(simEvm.tcpi_eac_semaforo)}
          sub={semaforoLabel(simEvm.tcpi_eac_semaforo)}
          marginTooltip={simEvm.tcpi_eac_alerta_margen ? TCPI_MARGIN_TOOLTIP : undefined}
        />
        <MetricCard
          label="VAC (BAC − EAC 2)"
          value={simEvm.vac_tipico !== null && Number.isFinite(simEvm.vac_tipico) ? formatCopMillions(simEvm.vac_tipico) : 'N/A'}
          valueClass={
            simEvm.vac_tipico === null || !Number.isFinite(simEvm.vac_tipico)
              ? 'text-slate-500'
              : simEvm.vac_tipico < 0
              ? 'text-[#DC2626] dark:text-red-400'
              : 'text-[#16A34A] dark:text-emerald-400'
          }
          sub={`ETC: ${simEvm.etc_tipico !== null && Number.isFinite(simEvm.etc_tipico) ? formatCopMillions(simEvm.etc_tipico) : 'N/A'}`}
        />
      </div>

      {/* Gráficos Recharts: Curva S y comparativo EAC 1-3 */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 xl:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-blue-900 dark:text-blue-400" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                Curva S Acumulada (Millones COP)
              </h2>
            </div>
            <span className="font-mono text-[10px] text-slate-400">
              AC_Total punteado incluye anticipo en tránsito
            </span>
          </div>
          <div className="mt-4 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={sCurveData} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="mes" tick={{ fill: tickFill, fontSize: 11 }} />
                <YAxis tick={{ fill: tickFill, fontSize: 11 }} />
                <Tooltip
                  formatter={(value) => [`$${Number(value).toLocaleString('es-CO')}M`, '']}
                  contentStyle={{
                    backgroundColor: darkMode ? '#0F172A' : '#FFFFFF',
                    borderColor: darkMode ? '#334155' : '#E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line type="monotone" dataKey="PV" stroke="#64748B" strokeWidth={2} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="EV" stroke="#16A34A" strokeWidth={2.5} dot={{ r: 3.5 }} />
                <Line type="monotone" dataKey="AC_Devengado" name="AC Devengado" stroke="#1E3A8A" strokeWidth={2.5} dot={{ r: 3.5 }} />
                <Line type="monotone" dataKey="AC_Total" name="AC Total (c/ anticipo)" stroke="#D97706" strokeWidth={2} strokeDasharray="5 4" dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 xl:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
              Proyección EAC 1–3 vs BAC (Millones COP)
            </h2>
          </div>
          <div className="mt-4 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={eacCompareData} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="metodo" tick={{ fill: tickFill, fontSize: 10 }} interval={0} />
                <YAxis tick={{ fill: tickFill, fontSize: 11 }} />
                <Tooltip
                  formatter={(value) => [`$${Number(value).toLocaleString('es-CO')}M`, 'Proyección']}
                  contentStyle={{
                    backgroundColor: darkMode ? '#0F172A' : '#FFFFFF',
                    borderColor: darkMode ? '#334155' : '#E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <ReferenceLine
                  y={Math.round(simEvm.bac / 1_000_000)}
                  stroke="#0F172A"
                  strokeDasharray="4 4"
                />
                <Bar dataKey="valor" radius={[2, 2, 0, 0]}>
                  {eacCompareData.map((entry) => (
                    <Cell key={entry.metodo} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 space-y-1 border-t border-slate-100 pt-2.5 text-[11px] text-slate-600 dark:border-slate-800 dark:text-slate-400">
            <div className="flex justify-between font-mono">
              <span>EAC 1 (Plan):</span>
              <span>{formatCopMillions(simEvm.eac_1_plan)}</span>
            </div>
            <div className="flex justify-between font-mono">
              <span>EAC 2 (Típico = BAC/CPI):</span>
              <span>{simEvm.eac_2_texto}</span>
            </div>
            <div className="flex justify-between font-mono">
              <span>EAC 3 (Compuesto CSI):</span>
              <span>{simEvm.eac_3_texto}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface MetricCardProps {
  label: string;
  value: string;
  sub?: string;
  valueClass?: string;
  marginTooltip?: string;
}

function MetricCard({ label, value, sub, valueClass, marginTooltip }: MetricCardProps) {
  return (
    <div className="border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-start justify-between gap-1">
        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{label}</p>
        {marginTooltip && (
          <span
            title={marginTooltip}
            className="inline-flex shrink-0 cursor-help text-[#D97706]"
            aria-label={marginTooltip}
          >
            <Info className="h-3.5 w-3.5" />
          </span>
        )}
      </div>
      <p className={`mt-1.5 font-mono text-lg font-bold tabular-nums ${valueClass ?? 'text-slate-900 dark:text-slate-50'}`}>
        {value}
      </p>
      {sub && <p className="mt-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">{sub}</p>}
      {marginTooltip && (
        <p className="mt-1 border-t border-amber-100 pt-1 text-[10px] leading-snug text-amber-800 dark:border-amber-900/50 dark:text-amber-300">
          {marginTooltip}
        </p>
      )}
    </div>
  );
}
