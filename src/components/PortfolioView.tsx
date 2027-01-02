import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileWarning,
  Search,
  ShieldAlert,
  TrendingDown,
  Wallet,
} from 'lucide-react';
import type {
  ComplianceFlags,
  EvmMetrics,
  Project,
  ProjectStage,
  SectorProyecto,
  SemaforoStatus,
} from '../shared/types';
import {
  SECTOR_LABELS,
  STAGE_LABELS,
  formatCopCompact,
  formatDateEs,
  formatPct,
  formatPp,
  semaforoDotClass,
  semaforoLabel,
  semaforoSurfaceClass,
  semaforoTextClass,
} from '../lib/format';

export interface ProjectEvaluation {
  project: Project;
  evm: EvmMetrics;
  compliance: ComplianceFlags;
}

interface PortfolioViewProps {
  evaluations: ProjectEvaluation[];
  selectedProjectId: string | null;
  onSelectProject: (projectId: string, destination: 'simulator' | 'governance') => void;
  fechaReferencia: string;
}

export const PortfolioView: React.FC<PortfolioViewProps> = ({
  evaluations,
  selectedProjectId,
  onSelectProject,
  fechaReferencia,
}) => {
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<ProjectStage | 'TODAS'>('TODAS');
  const [sectorFilter, setSectorFilter] = useState<SectorProyecto | 'TODOS'>('TODOS');
  const [semaforoFilter, setSemaforoFilter] = useState<SemaforoStatus | 'TODOS'>('TODOS');
  const [onlyBlocked, setOnlyBlocked] = useState(false);

  const summary = useMemo(() => {
    const totalBac = evaluations.reduce((acc, e) => acc + e.evm.bac, 0);
    const totalEv = evaluations.reduce((acc, e) => acc + e.evm.ev, 0);
    const totalDevengado = evaluations.reduce((acc, e) => acc + e.evm.ac_devengado, 0);
    const totalAnticipo = evaluations.reduce((acc, e) => acc + e.evm.ac_anticipo, 0);
    const bloqueados = evaluations.filter(
      (e) => e.compliance.bloqueo_interventoria || e.compliance.bloqueo_inicio_ejecucion,
    ).length;
    const pacAlerta = evaluations.filter((e) => e.compliance.alerta_pac_30).length;
    const relojVencido = evaluations.filter((e) => e.compliance.reloj_6m_vencido).length;
    const rojos = evaluations.filter((e) => e.evm.estado_semaforo === 'ROJO').length;
    const amarillos = evaluations.filter((e) => e.evm.estado_semaforo === 'AMARILLO').length;
    const verdes = evaluations.filter((e) => e.evm.estado_semaforo === 'VERDE').length;
    return {
      totalBac,
      totalEv,
      totalDevengado,
      totalAnticipo,
      totalDesembolsado: totalDevengado + totalAnticipo,
      bloqueados,
      pacAlerta,
      relojVencido,
      rojos,
      amarillos,
      verdes,
    };
  }, [evaluations]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return evaluations.filter(({ project, evm, compliance }) => {
      if (q) {
        const hay = `${project.codigo_bpin} ${project.nombre_proyecto} ${project.entidad_ejecutora}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (stageFilter !== 'TODAS' && project.etapa !== stageFilter) return false;
      if (sectorFilter !== 'TODOS' && project.sector !== sectorFilter) return false;
      if (semaforoFilter !== 'TODOS' && evm.estado_semaforo !== semaforoFilter) return false;
      if (
        onlyBlocked &&
        !compliance.bloqueo_interventoria &&
        !compliance.bloqueo_inicio_ejecucion &&
        !compliance.reloj_6m_vencido &&
        !compliance.bloqueo_previo_concepto_dnp
      ) {
        return false;
      }
      return true;
    });
  }, [evaluations, search, stageFilter, sectorFilter, semaforoFilter, onlyBlocked]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Portafolio Ejecutivo SGR / PGN
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Control financiero, EVM sobre costo devengado de obra y compuertas de cumplimiento normativo.
            Corte de referencia: <span className="font-semibold">{formatDateEs(fechaReferencia)}</span>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
            Verde: <strong className="text-slate-900 dark:text-white">{summary.verdes}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
            Amarillo: <strong className="text-slate-900 dark:text-white">{summary.amarillos}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-600" />
            Rojo: <strong className="text-slate-900 dark:text-white">{summary.rojos}</strong>
          </span>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>BAC Total Portafolio</span>
            <Wallet className="h-4 w-4 text-blue-900 dark:text-blue-400" />
          </div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {formatCopCompact(summary.totalBac)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Valor Ganado (EV): <span className="font-semibold text-slate-700 dark:text-slate-200">{formatCopCompact(summary.totalEv)}</span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>AC Devengado (Base EVM)</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {formatCopCompact(summary.totalDevengado)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            CPI/CV/TCPI/EAC calculados exclusivamente sobre obra devengada
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Anticipo en Tránsito (Informativo)</span>
            <TrendingDown className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-amber-700 dark:text-amber-400">
            {formatCopCompact(summary.totalAnticipo)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            AC Total (Dev. + Ant.): <span className="font-semibold text-slate-700 dark:text-slate-200">{formatCopCompact(summary.totalDesembolsado)}</span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Alertas y Bloqueos Críticos</span>
            <ShieldAlert className="h-4 w-4 text-red-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold tabular-nums text-red-600 dark:text-red-400">
              {summary.bloqueados}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">bloqueo duro</span>
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            PAC &gt;30%: <strong>{summary.pacAlerta}</strong> · Reloj 6m vencido: <strong>{summary.relojVencido}</strong>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por código BPIN, proyecto o ejecutor..."
              className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value as ProjectStage | 'TODAS')}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            <option value="TODAS">Todas las etapas</option>
            {(Object.keys(STAGE_LABELS) as ProjectStage[]).map((st) => (
              <option key={st} value={st}>
                {STAGE_LABELS[st]}
              </option>
            ))}
          </select>

          <select
            value={sectorFilter}
            onChange={(e) => setSectorFilter(e.target.value as SectorProyecto | 'TODOS')}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            <option value="TODOS">Todos los sectores</option>
            {(Object.keys(SECTOR_LABELS) as SectorProyecto[]).map((sec) => (
              <option key={sec} value={sec}>
                {SECTOR_LABELS[sec]}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2">
            <select
              value={semaforoFilter}
              onChange={(e) => setSemaforoFilter(e.target.value as SemaforoStatus | 'TODOS')}
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-900 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="TODOS">Semáforo: Todos</option>
              <option value="VERDE">Verde</option>
              <option value="AMARILLO">Amarillo</option>
              <option value="ROJO">Rojo</option>
            </select>
            <label className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={onlyBlocked}
                onChange={(e) => setOnlyBlocked(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-red-600 focus:ring-red-600"
              />
              Bloqueos
            </label>
          </div>
        </div>
      </div>

      {/* Main Table */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs dark:divide-slate-800">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:bg-slate-950 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3">BPIN / Proyecto</th>
                <th className="px-3 py-3">Etapa</th>
                <th className="px-3 py-3 text-right">BAC / EV</th>
                <th className="px-3 py-3 text-right">AC Dev. / Ant. / Total</th>
                <th className="px-3 py-3 text-right">CPI · SPI · CSI</th>
                <th className="px-3 py-3 text-right">TCPI · Δ pp</th>
                <th className="px-3 py-3">Estado / Compuertas</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    No se encontraron proyectos con los filtros seleccionados.
                  </td>
                </tr>
              )}
              {filtered.map(({ project, evm, compliance }) => {
                const isSelected = project.id === selectedProjectId;
                return (
                  <tr
                    key={project.id}
                    className={`transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                      isSelected ? 'bg-blue-50/60 dark:bg-blue-950/30' : ''
                    }`}
                  >
                    <td className="px-4 py-3 align-top">
                      <button
                        type="button"
                        onClick={() => onSelectProject(project.id, 'simulator')}
                        className="text-left group"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] font-semibold text-blue-900 dark:text-blue-400">
                            {project.codigo_bpin}
                          </span>
                          {project.caso_semilla && (
                            <span className="border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                              Caso {project.caso_semilla}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 font-semibold text-slate-900 group-hover:text-blue-900 dark:text-white dark:group-hover:text-blue-300">
                          {project.nombre_proyecto}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {project.entidad_ejecutora} · {SECTOR_LABELS[project.sector]}
                        </div>
                      </button>
                    </td>

                    <td className="px-3 py-3 align-top whitespace-nowrap">
                      <span className="inline-block border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        {STAGE_LABELS[project.etapa]}
                      </span>
                      <div className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
                        Mes {project.mes_corte} · {project.fuente_financiacion}
                      </div>
                    </td>

                    <td className="px-3 py-3 align-top text-right tabular-nums whitespace-nowrap">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {formatCopCompact(evm.bac)}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        EV: {formatCopCompact(evm.ev)} ({formatPct(evm.pct_fisico_real)})
                      </div>
                    </td>

                    <td className="px-3 py-3 align-top text-right tabular-nums whitespace-nowrap">
                      <div className="font-semibold text-slate-900 dark:text-white" title="Base EVM estricta">
                        Dev: {formatCopCompact(evm.ac_devengado)}
                      </div>
                      <div className="text-[11px] text-amber-700 dark:text-amber-400" title="Excluido de CPI/CV/TCPI/EAC">
                        Ant: {formatCopCompact(evm.ac_anticipo)}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        Total: {formatCopCompact(evm.ac_total)}
                      </div>
                    </td>

                    <td className="px-3 py-3 align-top text-right tabular-nums whitespace-nowrap">
                      <div className={semaforoTextClass(evm.cpi_semaforo)}>
                        CPI {evm.cpi_texto}
                      </div>
                      <div className={semaforoTextClass(evm.spi_semaforo)}>
                        SPI {evm.spi_texto}
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300">
                        CSI {evm.csi_texto}
                      </div>
                    </td>

                    <td className="px-3 py-3 align-top text-right tabular-nums whitespace-nowrap">
                      <div className={semaforoTextClass(evm.tcpi_bac_semaforo)}>
                        TCPI {evm.tcpi_bac_texto}
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300">
                        EAC: {evm.eac_2_texto}
                      </div>
                      <div className={`text-[11px] ${semaforoTextClass(evm.delta_semaforo)}`}>
                        Δ {formatPp(evm.delta_fisico_financiero_pp)}
                      </div>
                    </td>

                    <td className="px-3 py-3 align-top">
                      <div className="flex flex-col items-start gap-1">
                        <span
                          className={`inline-flex items-center gap-1.5 border px-2 py-0.5 text-[11px] font-semibold ${semaforoSurfaceClass(
                            evm.estado_semaforo,
                          )}`}
                        >
                          <span className={`h-2 w-2 rounded-full ${semaforoDotClass(evm.estado_semaforo)}`} />
                          {semaforoLabel(evm.estado_semaforo)}
                        </span>

                        {compliance.bloqueo_interventoria && (
                          <span className="inline-flex items-center gap-1 border border-red-300 bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
                            <Ban className="h-3 w-3" /> Bloqueo Interventoría
                          </span>
                        )}
                        {compliance.bloqueo_previo_concepto_dnp && (
                          <span className="inline-flex items-center gap-1 border border-red-300 bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
                            <FileWarning className="h-3 w-3" /> Previo concepto DNP
                          </span>
                        )}
                        {compliance.reloj_6m_vencido && (
                          <span className="inline-flex items-center gap-1 border border-red-300 bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
                            <Clock className="h-3 w-3" /> Reloj 6m vencido
                          </span>
                        )}
                        {compliance.alerta_pac_30 && (
                          <span className="inline-flex items-center gap-1 border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                            <AlertTriangle className="h-3 w-3" /> Disparador PAC &gt;30%
                          </span>
                        )}
                        {!compliance.reloj_6m_vencido &&
                          compliance.dias_hasta_liberacion_6m !== null &&
                          compliance.dias_hasta_liberacion_6m !== undefined &&
                          compliance.dias_hasta_liberacion_6m <= 45 &&
                          compliance.dias_hasta_liberacion_6m >= 0 && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-700 dark:text-amber-400">
                              <CalendarClock className="h-3 w-3" />
                              Liberación en {compliance.dias_hasta_liberacion_6m} d
                            </span>
                          )}
                      </div>
                    </td>

                    <td className="px-4 py-3 align-top text-right whitespace-nowrap">
                      <div className="flex flex-col items-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectProject(project.id, 'simulator')}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                        >
                          Simulador EVM <ArrowRight className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectProject(project.id, 'governance')}
                          className="inline-flex items-center gap-1 rounded border border-blue-900/25 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-900 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/50"
                        >
                          Gobernanza
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
          Base normativa de referencia: Ley 2056/2020, <strong>Dec. 1821/2020 Art. 1.2.1.2.22</strong> (reloj de 6 meses y
          requisitos previos al inicio de ejecución), Dec. 1082/2015 (corte mensual 15 días en SSEC/GESPROY y Libro 2
          Título 6 SUIP/PIIP), Ley 80/1993 Art. 40 parágrafo y Acuerdo Único Comisión Rectora SGR (corte local 2025-07-15).
        </div>
      </div>
    </div>
  );
};
