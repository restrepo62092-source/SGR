import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { SemaforoStatus, SystemConfig } from '../shared/types.ts';
import type { ProjectEvaluation } from '../lib/api.ts';
import {
  STAGE_LABELS,
  formatCopMillions,
  formatDateEs,
  formatPct,
  formatPp,
  semaforoDotClass,
  semaforoLabel,
  semaforoSurfaceClass,
  semaforoTextClass,
} from '../lib/format.ts';

interface PortfolioViewProps {
  evaluations: ProjectEvaluation[];
  selectedProjectId: string;
  config: SystemConfig;
  darkMode: boolean;
  onSelectProject: (projectId: string, navigateTo?: 'evm' | 'governance') => void;
}

export function PortfolioView({
  evaluations,
  selectedProjectId,
  config,
  darkMode,
  onSelectProject,
}: PortfolioViewProps) {
  const [filterSemaforo, setFilterSemaforo] = useState<'TODOS' | SemaforoStatus>('TODOS');
  const [filterSeed, setFilterSeed] = useState<'TODOS' | 'A' | 'B' | 'C'>('TODOS');

  const filtered = useMemo(() => {
    return evaluations.filter(({ project, evm }) => {
      if (filterSemaforo !== 'TODOS' && evm.estado_semaforo !== filterSemaforo) return false;
      if (filterSeed !== 'TODOS' && project.caso_semilla !== filterSeed) return false;
      return true;
    });
  }, [evaluations, filterSemaforo, filterSeed]);

  const kpis = useMemo(() => {
    const totalBac = evaluations.reduce((acc, item) => acc + item.evm.bac, 0);
    const totalEv = evaluations.reduce((acc, item) => acc + item.evm.ev, 0);
    const totalDevengado = evaluations.reduce((acc, item) => acc + item.evm.ac_devengado, 0);
    const totalAnticipo = evaluations.reduce((acc, item) => acc + item.evm.ac_anticipo, 0);
    const bloqueados = evaluations.filter(
      (item) => item.compliance.bloqueo_interventoria || item.compliance.bloqueo_inicio_ejecucion,
    ).length;
    const alertaPac = evaluations.filter((item) => item.compliance.alerta_pac_30).length;
    return { totalBac, totalEv, totalDevengado, totalAnticipo, bloqueados, alertaPac };
  }, [evaluations]);

  const selectedEval =
    evaluations.find((item) => item.project.id === selectedProjectId) ?? evaluations[0];

  const chartData = evaluations.map(({ project, evm }) => ({
    nombre: project.caso_semilla ? `Caso ${project.caso_semilla}` : project.codigo_bpin.slice(-4),
    entidad: project.entidad_ejecutora,
    CPI: evm.cpi !== null && Number.isFinite(evm.cpi) ? Number(evm.cpi.toFixed(3)) : 0,
    SPI: evm.spi !== null && Number.isFinite(evm.spi) ? Number(evm.spi.toFixed(3)) : 0,
    CSI: evm.csi !== null && Number.isFinite(evm.csi) ? Number(evm.csi.toFixed(3)) : 0,
  }));

  const gridStroke = darkMode ? '#334155' : '#E2E8F0';
  const tickFill = darkMode ? '#94A3B8' : '#475569';

  return (
    <div className="space-y-6">
      {/* Encabezado ejecutivo */}
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 dark:border-slate-800 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="font-mono text-[11px] font-medium uppercase tracking-wider text-blue-900 dark:text-blue-400">
            Tablero Ejecutivo SGR / PGN · Corte normativo {formatDateEs(config.fecha_corte_normativo)}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Portafolio y Plazos Fatales
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Monitoreo consolidado sobre <span className="font-mono font-medium">ac_devengado_obra</span> (anticipos en tránsito separados).
            Corte mensual SSEC/GESPROY parametrizado en días{' '}
            <span className="font-mono font-semibold">{config.tipo_dia_corte_mensual}</span>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
            {(['TODOS', 'A', 'B', 'C'] as const).map((caso) => (
              <button
                key={caso}
                type="button"
                onClick={() => setFilterSeed(caso)}
                className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  filterSeed === caso
                    ? 'bg-slate-900 text-white dark:bg-blue-700'
                    : 'text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {caso === 'TODOS' ? 'Todos' : `Caso ${caso}`}
              </button>
            ))}
          </div>
          <div className="flex items-center border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
            {(['TODOS', 'ROJO', 'AMARILLO', 'VERDE'] as const).map((sem) => (
              <button
                key={sem}
                type="button"
                onClick={() => setFilterSemaforo(sem)}
                className={`px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  filterSemaforo === sem
                    ? 'bg-slate-900 text-white dark:bg-blue-700'
                    : 'text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {sem === 'TODOS' ? 'Semáforo' : sem}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Cinta de KPIs ejecutivos */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            BAC Total Portafolio
          </p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
            {formatCopMillions(kpis.totalBac)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {evaluations.length} proyectos activos · EV acumulado {formatCopMillions(kpis.totalEv)}
          </p>
        </div>

        <div className="border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-90">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            AC Devengado Obra (Base EVM)
          </p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-50">
            {formatCopMillions(kpis.totalDevengado)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Anticipo en tránsito aparte:{' '}
            <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
              {formatCopMillions(kpis.totalAnticipo)}
            </span>
          </p>
        </div>

        <div className="border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Proyectos con Bloqueo Duro
            </p>
            <ShieldAlert className="h-4 w-4 text-[#DC2626]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#DC2626] dark:text-red-400">
            {kpis.bloqueados}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Interventoría desfavorable o requisito previo pendiente
          </p>
        </div>

        <div className="border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Disparador PAC &gt; {config.topes.pac_alerta_pct}%
            </p>
            <AlertTriangle className="h-4 w-4 text-[#D97706]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#D97706] dark:text-amber-400">
            {kpis.alertaPac}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Inminencia de cierre bienal / reevaluación de metas
          </p>
        </div>
      </div>

      {/* Relojes normativos del proyecto seleccionado */}
      {selectedEval && (
        <div className="border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col gap-2 border-b border-slate-100 pb-3 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-blue-900 dark:text-blue-400" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                Relojes Normativos y Plazos Fatales —{' '}
                <span className="font-mono">{selectedEval.project.codigo_bpin}</span>
              </h2>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Fecha de corte evaluada: <span className="font-mono font-medium">{formatDateEs(selectedEval.project.fecha_corte)}</span>
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {/* Liberación 6 meses */}
            <div className="border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Liberación 6 meses (SGR)
              </p>
              <p className="mt-1.5 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                {selectedEval.compliance.dias_hasta_liberacion_6m === null
                  ? 'N/A'
                  : selectedEval.compliance.reloj_6m_vencido
                  ? `${selectedEval.compliance.dias_hasta_liberacion_6m} d (Vencido)`
                  : `${selectedEval.compliance.dias_hasta_liberacion_6m} días`}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Límite: {selectedEval.compliance.fecha_limite_liberacion_6m ? formatDateEs(selectedEval.compliance.fecha_limite_liberacion_6m) : 'Sin acto de aprobación'}
              </p>
              <p className="mt-1 font-mono text-[10px] text-slate-400">Dec. 1082/2015 Art. 2.2.4.1.1.6.1</p>
            </div>

            {/* Publicación acto 10 días hábiles */}
            <div className="border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Publicación Acto ({config.topes.dias_habiles_publicacion_acto} d.h.)
              </p>
              <p
                className={`mt-1.5 font-mono text-xl font-bold tabular-nums ${
                  selectedEval.compliance.retraso_publicacion_10dh
                    ? 'text-[#DC2626] dark:text-red-400'
                    : 'text-[#16A34A] dark:text-emerald-400'
                }`}
              >
                {selectedEval.compliance.dias_habiles_publicacion_acto === null
                  ? 'N/A'
                  : `${selectedEval.compliance.dias_habiles_publicacion_acto} d.h.`}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {selectedEval.compliance.retraso_publicacion_10dh
                  ? 'Excede plazo hábil (Ley Emiliani)'
                  : 'Dentro de plazo o sin fecha de firma'}
              </p>
              <p className="mt-1 font-mono text-[10px] text-slate-400">Ley Emiliani · Acuerdo Único CR [PENDIENTE VERIFICACIÓN 2025]</p>
            </div>

            {/* Cierre bienal 31 de marzo */}
            <div className="border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Cierre Bienal (31 mar)
              </p>
              <p
                className={`mt-1.5 font-mono text-xl font-bold tabular-nums ${
                  selectedEval.compliance.riesgo_cierre_bienal
                    ? 'text-[#D97706] dark:text-amber-400'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {selectedEval.compliance.dias_hasta_cierre_bienal_marzo} días
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Corte próximo: {formatDateEs(selectedEval.compliance.fecha_cierre_bienal_marzo)}
              </p>
              <p className="mt-1 font-mono text-[10px] text-slate-400">Dec. 1082/2015 Art. 2.2.4.1.2.6.3</p>
            </div>

            {/* Corte mensual SSEC/GESPROY */}
            <div className="border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Reporte SSEC ({config.topes.dias_corte_mensual} días {config.tipo_dia_corte_mensual})
              </p>
              <p
                className={`mt-1.5 font-mono text-xl font-bold tabular-nums ${
                  selectedEval.compliance.dias_hasta_corte_mensual <= 3
                    ? 'text-[#DC2626] dark:text-red-400'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {selectedEval.compliance.dias_hasta_corte_mensual} días
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Próximo vencimiento: {formatDateEs(selectedEval.compliance.fecha_limite_corte_mensual)}
              </p>
              <p className="mt-1 font-mono text-[10px] text-slate-400">Dec. 1082/2015 Art. 2.2.4.2.1.4</p>
            </div>
          </div>
        </div>
      )}

      {/* Tabla principal de portafolio */}
      <div className="overflow-hidden border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
            Matriz Comparativa de Proyectos ({filtered.length})
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Selecciona una fila para sincronizar las vistas de EVM y Gobernanza
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3">Proyecto / BPIN</th>
                <th className="px-3 py-3">Etapa</th>
                <th className="px-3 py-3 text-right">BAC</th>
                <th className="px-3 py-3 text-right">Físico / Plan</th>
                <th className="px-3 py-3 text-right">CPI</th>
                <th className="px-3 py-3 text-right">SPI</th>
                <th className="px-3 py-3 text-right">CSI</th>
                <th className="px-3 py-3 text-right">TCPI_BAC</th>
                <th className="px-3 py-3 text-right">Δ Fís-Fin</th>
                <th className="px-3 py-3">Semáforo</th>
                <th className="px-3 py-3">Alertas</th>
                <th className="px-4 py-3 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={12} className="px-4 py-8 text-center text-sm text-slate-500">
                    No hay proyectos que coincidan con el filtro seleccionado.
                  </td>
                </tr>
              ) : (
                filtered.map(({ project, evm, compliance }) => {
                  const isSelected = project.id === selectedProjectId;
                  return (
                    <tr
                      key={project.id}
                      onClick={() => onSelectProject(project.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-blue-50/70 dark:bg-blue-950/30'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <td className="px-4 py-3.5 align-top">
                        <div className="flex items-start gap-2">
                          <span
                            className={`mt-1 h-2 w-2 shrink-0 rounded-full ${semaforoDotClass(evm.estado_semaforo)}`}
                          />
                          <div>
                            <p className="font-semibold text-slate-900 dark:text-slate-100">
                              {project.caso_semilla ? `Caso ${project.caso_semilla} · ` : ''}
                              {project.nombre_proyecto}
                            </p>
                            <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              BPIN {project.codigo_bpin} · {project.entidad_ejecutora}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3.5 align-top font-medium text-slate-700 dark:text-slate-300">
                        {STAGE_LABELS[project.etapa]}
                      </td>
                      <td className="px-3 py-3.5 text-right align-top font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {formatCopMillions(evm.bac)}
                      </td>
                      <td className="px-3 py-3.5 text-right align-top font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        <div>{formatPct(evm.pct_fisico_real)}</div>
                        <div className="text-[11px] text-slate-400">Plan {formatPct(evm.pct_planificado)}</div>
                      </td>
                      <td className={`px-3 py-3.5 text-right align-top font-mono font-semibold tabular-nums ${semaforoTextClass(evm.cpi_semaforo)}`}>
                        {evm.cpi_texto}
                      </td>
                      <td className={`px-3 py-3.5 text-right align-top font-mono font-semibold tabular-nums ${semaforoTextClass(evm.spi_semaforo)}`}>
                        {evm.spi_texto}
                      </td>
                      <td className={`px-3 py-3.5 text-right align-top font-mono font-semibold tabular-nums ${semaforoTextClass(evm.csi_semaforo)}`}>
                        {evm.csi_texto}
                      </td>
                      <td className={`px-3 py-3.5 text-right align-top font-mono font-semibold tabular-nums ${semaforoTextClass(evm.tcpi_bac_semaforo)}`}>
                        {evm.tcpi_bac_texto}
                      </td>
                      <td className={`px-3 py-3.5 text-right align-top font-mono font-semibold tabular-nums ${semaforoTextClass(evm.delta_semaforo)}`}>
                        {formatPp(evm.delta_fisico_financiero_pp)}
                      </td>
                      <td className="px-3 py-3.5 align-top">
                        <span
                          className={`inline-flex items-center border px-2 py-0.5 font-mono text-[10px] font-bold ${semaforoSurfaceClass(evm.estado_semaforo)}`}
                        >
                          {semaforoLabel(evm.estado_semaforo)}
                        </span>
                      </td>
                      <td className="px-3 py-3.5 align-top text-[11px] text-slate-600 dark:text-slate-300">
                        <div className="space-y-0.5">
                          {compliance.bloqueo_interventoria && (
                            <div className="font-semibold text-[#DC2626] dark:text-red-400">
                              Bloqueo interventoría
                            </div>
                          )}
                          {compliance.conflicto_supervision_interventoria && (
                            <div className="font-semibold text-[#D97706] dark:text-amber-400">
                              Conflicto Sup/Int
                            </div>
                          )}
                          {compliance.alerta_pac_30 && (
                            <div className="font-medium text-[#D97706] dark:text-amber-400">
                              PAC &gt; {config.topes.pac_alerta_pct}%
                            </div>
                          )}
                          {!compliance.bloqueo_interventoria &&
                            !compliance.conflicto_supervision_interventoria &&
                            !compliance.alerta_pac_30 && (
                              <span className="inline-flex items-center gap-1 text-slate-500">
                                <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A]" />
                                {compliance.alertas.length} obs.
                              </span>
                            )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right align-top">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectProject(project.id, 'evm');
                            }}
                            className="inline-flex items-center gap-1 border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                          >
                            EVM <ArrowRight className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectProject(project.id, 'governance');
                            }}
                            className="border border-blue-900 bg-blue-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-blue-800 whitespace-nowrap dark:border-blue-600 dark:bg-blue-700 dark:hover:bg-blue-600"
                          >
                            Gobernanza
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Comparativo gráfico CPI / SPI / CSI y resumen de alertas */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 xl:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-blue-900 dark:text-blue-400" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                Comparativo de Índices EVM por Proyecto (Base ac_devengado_obra)
              </h2>
            </div>
            <span className="font-mono text-[10px] text-slate-400">Ref. técnica PMBOK 6.ª ed.</span>
          </div>
          <div className="mt-4 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="nombre" tick={{ fill: tickFill, fontSize: 12 }} />
                <YAxis domain={[0, 1.4]} tick={{ fill: tickFill, fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: darkMode ? '#0F172A' : '#FFFFFF',
                    borderColor: darkMode ? '#334155' : '#E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <ReferenceLine y={1} stroke="#16A34A" strokeDasharray="4 4" label={{ value: '1.00', position: 'right', fill: '#16A34A', fontSize: 10 }} />
                <Bar dataKey="CPI" fill="#1E3A8A" radius={[2, 2, 0, 0]} />
                <Bar dataKey="SPI" fill="#0F766E" radius={[2, 2, 0, 0]} />
                <Bar dataKey="CSI" fill="#64748B" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 xl:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
              Alertas Activas — {selectedEval?.project.caso_semilla ? `Caso ${selectedEval.project.caso_semilla}` : 'Proyecto'}
            </h2>
            <span className="font-mono text-xs text-slate-500">
              {selectedEval?.compliance.alertas.length ?? 0} registradas
            </span>
          </div>
          <div className="mt-3 max-h-72 space-y-2.5 overflow-y-auto pr-1">
            {selectedEval && selectedEval.compliance.alertas.length > 0 ? (
              selectedEval.compliance.alertas.map((alerta, idx) => (
                <div
                  key={`${alerta.codigo}-${idx}`}
                  className={`border-l-4 border px-3 py-2.5 text-xs ${
                    alerta.severidad === 'ROJO'
                      ? 'border-l-[#DC2626] border-red-200 bg-red-50/50 dark:border-red-900/50 dark:bg-red-950/20'
                      : alerta.severidad === 'AMARILLO'
                      ? 'border-l-[#D97706] border-amber-200 bg-amber-50/50 dark:border-amber-900/50 dark:bg-amber-950/20'
                      : 'border-l-[#16A34A] border-emerald-200 bg-emerald-50/50 dark:border-emerald-900/50 dark:bg-emerald-950/20'
                  }`}
                >
                  <p className="font-semibold text-slate-900 dark:text-slate-100">{alerta.titulo}</p>
                  <p className="mt-0.5 text-slate-600 dark:text-slate-300">{alerta.detalle}</p>
                  <p className="mt-1 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                    {alerta.cita_legal}
                  </p>
                </div>
              ))
            ) : (
              <div className="border border-emerald-200 bg-emerald-50/60 p-4 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300">
                Sin alertas normativas o fiscales pendientes para este proyecto.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
