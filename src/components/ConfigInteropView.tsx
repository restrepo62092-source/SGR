import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Coins,
  Database,
  Download,
  FileSpreadsheet,
  Lock,
  RefreshCw,
  Search,
  Settings,
  Upload,
  Users,
} from 'lucide-react';
import type {
  NormativeVersion,
  Project,
  RagSearchResult,
  Role,
  SmmlvVigencia,
  SsecImportReport,
  SystemConfig,
  TipoDiaCorteMensual,
  UserProfile,
} from '../shared/types';
import { getTcpiMarginInfo } from '../shared/evm';
import {
  downloadSsecExport,
  fetchRagStatus,
  searchNormativeRag,
  triggerRagReindex,
  uploadSsecImport,
  type RagStatusPayload,
} from '../lib/api';
import { ROLE_LABELS, formatCop, formatTimestampEs } from '../lib/format';

interface ConfigInteropViewProps {
  config: SystemConfig;
  projects: Project[];
  smmlvVigencias: SmmlvVigencia[];
  normativeVersions: NormativeVersion[];
  users: UserProfile[];
  currentUser: UserProfile;
  onSaveConfig: (next: SystemConfig) => Promise<void>;
  onApplyImportedProjects: (projects: Project[], report: SsecImportReport) => Promise<void>;
  onUpsertSmmlvVigencia: (v: SmmlvVigencia) => Promise<void>;
  onUpdateUserAccess: (
    targetUid: string,
    patch: { role?: Role; active?: boolean },
  ) => Promise<void>;
}

const ALL_ROLES: Role[] = [
  'ORDENADOR_GASTO',
  'SUPERVISOR',
  'INTERVENTOR',
  'APOYO_SUPERVISION',
  'AUDITOR_EXTERNO',
];

export const ConfigInteropView: React.FC<ConfigInteropViewProps> = ({
  config,
  projects,
  smmlvVigencias,
  normativeVersions,
  users,
  currentUser,
  onSaveConfig,
  onApplyImportedProjects,
  onUpsertSmmlvVigencia,
  onUpdateUserAccess,
}) => {
  const isAdmin = currentUser.role === 'ORDENADOR_GASTO';
  const [draft, setDraft] = useState<SystemConfig>(config);
  const [savingConfig, setSavingConfig] = useState(false);

  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importReport, setImportReport] = useState<SsecImportReport | null>(null);
  const [interopError, setInteropError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // RAG local corpus
  const [ragStatus, setRagStatus] = useState<RagStatusPayload | null>(null);
  const [ragLoading, setRagLoading] = useState(false);
  const [ragQuery, setRagQuery] = useState('reloj 6 meses prorroga liberacion');
  const [ragResults, setRagResults] = useState<RagSearchResult | null>(null);
  const [ragError, setRagError] = useState<string | null>(null);

  // SMMLV form
  const [sYear, setSYear] = useState(2027);
  const [sValor, setSValor] = useState(1_750_905);
  const [sDecreto, setSDecreto] = useState('');

  useEffect(() => {
    setDraft(config);
  }, [config]);

  useEffect(() => {
    void fetchRagStatus()
      .then(setRagStatus)
      .catch((err) => setRagError(err instanceof Error ? err.message : 'Error leyendo estado RAG'));
  }, []);

  const tcpiPreview = useMemo(() => getTcpiMarginInfo(draft), [draft]);

  const handleSaveConfig = async () => {
    if (!isAdmin) return;
    setSavingConfig(true);
    try {
      await onSaveConfig(draft);
    } finally {
      setSavingConfig(false);
    }
  };

  const handleExport = async (format: 'csv' | 'xlsx') => {
    setExporting(true);
    setInteropError(null);
    try {
      const { blob, filename } = await downloadSsecExport({
        format,
        projects,
        config,
        smmlvVigencias,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setInteropError(err instanceof Error ? err.message : 'Error al exportar plantilla SSEC.');
    } finally {
      setExporting(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setInteropError(null);
    setImportReport(null);
    try {
      const ext = file.name.toLowerCase().endsWith('.xlsx') ? 'xlsx' : 'csv';
      let result;
      if (ext === 'csv') {
        const text = await file.text();
        result = await uploadSsecImport({
          format: 'csv',
          text,
          existingProjects: projects,
          config,
          smmlvVigencias,
        });
      } else {
        const buf = await file.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let binary = '';
        for (let i = 0; i < bytes.byteLength; i++) {
          binary += String.fromCharCode(bytes[i]);
        }
        result = await uploadSsecImport({
          format: 'xlsx',
          base64: btoa(binary),
          existingProjects: projects,
          config,
          smmlvVigencias,
        });
      }
      setImportReport(result.report);
      await onApplyImportedProjects(result.projects, result.report);
    } catch (err) {
      setInteropError(err instanceof Error ? err.message : 'Error importando archivo SSEC.');
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleReindex = async () => {
    if (!isAdmin) return;
    setRagLoading(true);
    setRagError(null);
    try {
      const st = await triggerRagReindex({ force: true, normativeVersion: config.version });
      setRagStatus(st);
    } catch (err) {
      setRagError(err instanceof Error ? err.message : 'Error reindexando corpus local.');
    } finally {
      setRagLoading(false);
    }
  };

  const handleRagSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ragQuery.trim()) return;
    setRagLoading(true);
    setRagError(null);
    try {
      const res = await searchNormativeRag(ragQuery.trim(), 5);
      setRagResults(res);
    } catch (err) {
      setRagError(err instanceof Error ? err.message : 'Error en búsqueda RAG.');
    } finally {
      setRagLoading(false);
    }
  };

  const handleAddSmmlv = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || sValor <= 0) return;
    await onUpsertSmmlvVigencia({
      year: sYear,
      valor_cop: sValor,
      decreto_referencia: sDecreto.trim() || `Decreto SMMLV ${sYear}`,
      vigente: sYear >= 2026,
    });
    setSDecreto('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
          Configuración Institucional, Interoperabilidad y RAG Local
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Parámetros del motor normativo, plantilla fija de 22 columnas SSEC/GESPROY, corpus documental local,
          vigencias SMMLV y gestión de roles RBAC.
        </p>
      </div>

      {/* System Config */}
      <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <Settings className="h-4 w-4 text-blue-900 dark:text-blue-400" />
            Parámetros del Motor Normativo y EVM
          </div>
          {!isAdmin && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
              <Lock className="h-3.5 w-3.5" /> Solo ORDENADOR_GASTO puede editar
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 text-xs">
          <label className="flex items-start gap-2 rounded border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
            <input
              type="checkbox"
              disabled={!isAdmin}
              checked={draft.strict_mode}
              onChange={(e) => setDraft({ ...draft, strict_mode: e.target.checked })}
              className="mt-0.5 h-4 w-4"
            />
            <div>
              <div className="font-semibold text-slate-900 dark:text-white">Modo Estricto TCPI</div>
              <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                {tcpiPreview.tooltip}
              </div>
            </div>
          </label>

          <div className="rounded border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
            <label className="block font-semibold text-slate-900 dark:text-white">
              Días corte mensual SSEC (15 días)
            </label>
            <select
              disabled={!isAdmin}
              value={draft.tipo_dia_corte_mensual}
              onChange={(e) =>
                setDraft({ ...draft, tipo_dia_corte_mensual: e.target.value as TipoDiaCorteMensual })
              }
              className="mt-1.5 w-full rounded border border-slate-300 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="CALENDARIO">CALENDARIO (Conservador por defecto)</option>
              <option value="HABIL">HABIL</option>
            </select>
          </div>

          <div className="rounded border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
            <label className="block font-semibold text-slate-900 dark:text-white">
              Disparador alerta PAC (%)
            </label>
            <input
              type="number"
              min={5}
              max={95}
              disabled={!isAdmin}
              value={draft.topes.pac_alerta_pct}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  topes: { ...draft.topes, pac_alerta_pct: Number(e.target.value) || 30 },
                })
              }
              className="mt-1.5 w-full rounded border border-slate-300 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 text-xs">
          <div>
            <label className="block text-slate-600 dark:text-slate-400">SPI verde mín.</label>
            <input
              type="number"
              step={0.01}
              disabled={!isAdmin}
              value={draft.umbrales.spi_verde_min}
              onChange={(e) =>
                setDraft({ ...draft, umbrales: { ...draft.umbrales, spi_verde_min: Number(e.target.value) } })
              }
              className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-slate-600 dark:text-slate-400">CPI verde mín.</label>
            <input
              type="number"
              step={0.01}
              disabled={!isAdmin}
              value={draft.umbrales.cpi_verde_min}
              onChange={(e) =>
                setDraft({ ...draft, umbrales: { ...draft.umbrales, cpi_verde_min: Number(e.target.value) } })
              }
              className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-slate-600 dark:text-slate-400">TCPI verde máx.</label>
            <input
              type="number"
              step={0.01}
              disabled={!isAdmin}
              value={draft.umbrales.tcpi_verde_max}
              onChange={(e) =>
                setDraft({ ...draft, umbrales: { ...draft.umbrales, tcpi_verde_max: Number(e.target.value) } })
              }
              className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-slate-600 dark:text-slate-400">TCPI amarillo máx.</label>
            <input
              type="number"
              step={0.01}
              disabled={!isAdmin}
              value={draft.umbrales.tcpi_amarillo_max}
              onChange={(e) =>
                setDraft({ ...draft, umbrales: { ...draft.umbrales, tcpi_amarillo_max: Number(e.target.value) } })
              }
              className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
        </div>

        {isAdmin && (
          <div className="flex justify-end">
            <button
              type="button"
              disabled={savingConfig}
              onClick={handleSaveConfig}
              className="rounded bg-blue-900 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
            >
              {savingConfig ? 'Guardando...' : 'Guardar configuración'}
            </button>
          </div>
        )}
      </div>

      {/* Interop CSV/XLSX 22 columns */}
      <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <FileSpreadsheet className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
            Interoperabilidad SSEC / GESPROY (Plantilla fija 22 columnas)
          </div>
          <span className="text-[11px] text-slate-500">
            Reconciliación CREATE / UPDATE / UNCHANGED + discrepancias
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={exporting}
            onClick={() => handleExport('csv')}
            className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <Download className="h-3.5 w-3.5" /> Exportar CSV (22 col.)
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={() => handleExport('xlsx')}
            className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <Download className="h-3.5 w-3.5" /> Exportar XLSX (22 col.)
          </button>

          <label
            className={`inline-flex items-center gap-1.5 rounded bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer ${
              currentUser.role === 'AUDITOR_EXTERNO' ? 'opacity-40 pointer-events-none' : ''
            }`}
          >
            <Upload className="h-3.5 w-3.5" /> {importing ? 'Importando...' : 'Importar CSV / XLSX'}
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.xlsx"
              onChange={handleImportFile}
              className="hidden"
            />
          </label>
        </div>

        {interopError && (
          <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
            {interopError}
          </div>
        )}

        {importReport && (
          <div className="rounded border border-slate-200 bg-slate-50 p-3 text-xs space-y-2 dark:border-slate-800 dark:bg-slate-950">
            <div className="flex flex-wrap gap-4 font-semibold">
              <span className="text-emerald-700 dark:text-emerald-400">Creados: {importReport.createdCount}</span>
              <span className="text-blue-800 dark:text-blue-400">Actualizados: {importReport.updatedCount}</span>
              <span className="text-slate-600 dark:text-slate-400">Sin cambios: {importReport.unchangedCount}</span>
              <span className="text-amber-700 dark:text-amber-400">Discrepancias: {importReport.discrepancyCount}</span>
            </div>
            {importReport.warnings.length > 0 && (
              <ul className="list-disc pl-5 text-[11px] text-amber-800 dark:text-amber-300">
                {importReport.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            )}
            {importReport.errors.length > 0 && (
              <ul className="list-disc pl-5 text-[11px] text-red-700 dark:text-red-300">
                {importReport.errors.map((er, i) => (
                  <li key={i}>{er}</li>
                ))}
              </ul>
            )}
            {importReport.rows.length > 0 && (
              <div className="max-h-48 overflow-y-auto border-t border-slate-200 pt-2 dark:border-slate-800">
                {importReport.rows.map((r) => (
                  <div key={r.codigo_bpin} className="py-1 text-[11px]">
                    <strong className="font-mono">{r.codigo_bpin}</strong> — <span>{r.action}</span>
                    {r.discrepancies.length > 0 && (
                      <span className="ml-2 text-amber-700 dark:text-amber-400">
                        ({r.discrepancies.length} discrepancia(s): {r.discrepancies.map((d) => d.column).join(', ')})
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* RAG Local Corpus & Normative Versions */}
      <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <BookOpen className="h-4 w-4 text-blue-900 dark:text-blue-400" />
            Corpus Normativo Local / Índice RAG y Versiones
          </div>
          {isAdmin && (
            <button
              type="button"
              disabled={ragLoading}
              onClick={handleReindex}
              className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <RefreshCw className={`h-3 w-3 ${ragLoading ? 'animate-spin' : ''}`} /> Reindexar PDFs locales
            </button>
          )}
        </div>

        <div className="flex items-start gap-2 rounded border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            Índice construido exclusivamente sobre documentos locales en <code>/public/assets/aistudio/</code> y{' '}
            <code>docs/reglas_sgr.md</code> (corte <strong>{ragStatus?.cutoff_date ?? '2025-07-15'}</strong>). Sin
            conexión en vivo a Diario Oficial ni SUIN-Juriscol.
          </span>
        </div>

        {ragStatus && (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 text-xs">
            <div className="rounded border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950">
              <div className="text-[10px] uppercase text-slate-500">Documentos indexados</div>
              <div className="mt-0.5 text-lg font-bold tabular-nums">{ragStatus.indexedDocs}</div>
            </div>
            <div className="rounded border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950">
              <div className="text-[10px] uppercase text-slate-500">Fragmentos (chunks)</div>
              <div className="mt-0.5 text-lg font-bold tabular-nums">{ragStatus.indexedChunks}</div>
            </div>
            <div className="rounded border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950">
              <div className="text-[10px] uppercase text-slate-500">Embeddings</div>
              <div className="mt-0.5 text-xs font-semibold">
                {ragStatus.embeddingAvailable ? 'Híbrido (Vector + Léxico)' : 'Fallback Léxico'}
              </div>
            </div>
            <div className="rounded border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950">
              <div className="text-[10px] uppercase text-slate-500">Versión activa</div>
              <div className="mt-0.5 text-xs font-mono font-semibold">{ragStatus.normativeVersion}</div>
            </div>
          </div>
        )}

        <form onSubmit={handleRagSearch} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={ragQuery}
              onChange={(e) => setRagQuery(e.target.value)}
              placeholder="Probar consulta sobre el corpus local..."
              className="w-full rounded border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <button
            type="submit"
            disabled={ragLoading}
            className="rounded bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-blue-700"
          >
            Buscar cita
          </button>
        </form>

        {ragError && <p className="text-xs text-red-600 dark:text-red-400">{ragError}</p>}

        {ragResults && (
          <div className="space-y-2 text-xs">
            <div className="text-[11px] text-slate-500">
              Modo: <strong>{ragResults.mode}</strong> · Total chunks: {ragResults.total_chunks}
            </div>
            {ragResults.citations.map((c) => (
              <div key={c.chunk_id} className="rounded border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950">
                <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-slate-900 dark:text-white">
                  <span>
                    {c.doc} — {c.article} {c.page ? `(p. ${c.page})` : ''}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {c.pending_2025 && (
                      <span className="border border-amber-300 bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-900">
                        PENDIENTE 2025
                      </span>
                    )}
                    {c.is_draft_warning && (
                      <span className="border border-red-300 bg-red-100 px-1.5 py-0.5 text-[10px] text-red-900">
                        BORRADOR MGA 2015
                      </span>
                    )}
                  </div>
                </div>
                <p className="mt-1 italic text-slate-600 dark:text-slate-300">“{c.verbatim_quote}”</p>
              </div>
            ))}
          </div>
        )}

        {normativeVersions.length > 0 && (
          <div className="border-t border-slate-200 pt-3 dark:border-slate-800">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <Database className="h-3.5 w-3.5" /> Registro de versiones normativas
            </div>
            <div className="space-y-1.5 text-[11px]">
              {normativeVersions.map((nv) => (
                <div key={nv.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 px-2.5 py-1.5 dark:border-slate-800">
                  <span>
                    <strong>{nv.version}</strong> — {nv.titulo} (corte {nv.fecha_corte})
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">
                    {nv.estado} · {formatTimestampEs(nv.indexado_en)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* SMMLV Vigencias & RBAC Users */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-2 text-sm font-bold text-slate-900 dark:border-slate-800 dark:text-white">
            <Coins className="h-4 w-4 text-amber-600" /> Vigencias SMMLV
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-xs dark:divide-slate-800">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-600 dark:bg-slate-950 dark:text-slate-400">
                <tr>
                  <th className="px-2 py-2 text-left">Año</th>
                  <th className="px-2 py-2 text-right">Valor COP</th>
                  <th className="px-2 py-2 text-left">Decreto</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {[...smmlvVigencias]
                  .sort((a, b) => b.year - a.year)
                  .map((v) => (
                    <tr key={v.year}>
                      <td className="px-2 py-1.5 font-mono font-semibold">{v.year}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{formatCop(v.valor_cop)}</td>
                      <td className="px-2 py-1.5 text-slate-600 dark:text-slate-300">{v.decreto_referencia}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          {isAdmin && (
            <form onSubmit={handleAddSmmlv} className="grid grid-cols-3 gap-2 border-t border-slate-200 pt-3 text-xs dark:border-slate-800">
              <input
                type="number"
                value={sYear}
                onChange={(e) => setSYear(Number(e.target.value) || 2027)}
                placeholder="Año"
                className="rounded border border-slate-300 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-950"
              />
              <input
                type="number"
                value={sValor}
                onChange={(e) => setSValor(Number(e.target.value) || 0)}
                placeholder="Valor COP"
                className="rounded border border-slate-300 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-950"
              />
              <input
                value={sDecreto}
                onChange={(e) => setSDecreto(e.target.value)}
                placeholder="Decreto ref."
                className="rounded border border-slate-300 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-950"
              />
              <button
                type="submit"
                className="col-span-3 rounded bg-slate-900 py-1.5 font-semibold text-white hover:bg-slate-800 dark:bg-blue-700"
              >
                Guardar vigencia SMMLV
              </button>
            </form>
          )}
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-2 text-sm font-bold text-slate-900 dark:border-slate-800 dark:text-white">
            <Users className="h-4 w-4 text-blue-900 dark:text-blue-400" /> Gestión de Usuarios y Roles (RBAC)
          </div>
          {!isAdmin ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Su rol actual (<strong>{ROLE_LABELS[currentUser.role]}</strong>) no tiene permisos para administrar
              usuarios.
            </p>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto text-xs">
              {users.map((u) => (
                <div
                  key={u.uid}
                  className="flex flex-col gap-2 rounded border border-slate-200 bg-slate-50 p-2.5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-950"
                >
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">{u.displayName}</div>
                    <div className="text-[11px] text-slate-500">{u.email}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={u.role}
                      disabled={u.uid === currentUser.uid}
                      onChange={(e) => onUpdateUserAccess(u.uid, { role: e.target.value as Role })}
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-900"
                    >
                      {ALL_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {ROLE_LABELS[r]}
                        </option>
                      ))}
                    </select>
                    <label className="inline-flex items-center gap-1 text-[11px]">
                      <input
                        type="checkbox"
                        disabled={u.uid === currentUser.uid}
                        checked={u.active}
                        onChange={(e) => onUpdateUserAccess(u.uid, { active: e.target.checked })}
                      />
                      Activo
                    </label>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
