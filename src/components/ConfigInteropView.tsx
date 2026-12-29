import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  Download,
  FileSpreadsheet,
  RotateCcw,
  Save,
  Settings2,
  Upload,
} from 'lucide-react';
import {
  Project,
  Role,
  SystemConfig,
  TipoDiaCorteMensual,
} from '../shared/types';
import { buildSsecRow, SSEC_HEADERS } from '../shared/csvSchema';
import { formatCop, ROLE_LABELS } from '../lib/format';

interface ConfigInteropViewProps {
  config: SystemConfig;
  projects: Project[];
  role: Role;
  onSaveConfig: (patch: Partial<SystemConfig>) => Promise<void>;
  onExport: (format: 'csv' | 'xlsx') => Promise<void>;
  onImport: (payload: { format: 'csv'; text: string } | { format: 'xlsx'; base64: string }) => Promise<{
    updatedCount: number;
    unmatched: string[];
    warnings: string[];
  }>;
  onResetSeed: () => Promise<void>;
}

export default function ConfigInteropView({
  config,
  projects,
  role,
  onSaveConfig,
  onExport,
  onImport,
  onResetSeed,
}: ConfigInteropViewProps) {
  const [draft, setDraft] = useState<SystemConfig>(config);
  const [lastConfigVersion, setLastConfigVersion] = useState(`${config.version}-${config.fecha_referencia_sistema}-${config.strict_mode}-${config.tipo_dia_corte_mensual}-${config.csv_delimitador}-${config.umbrales.tcpi_verde_max}`);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState<'csv' | 'xlsx' | null>(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{
    updatedCount: number;
    unmatched: string[];
    warnings: string[];
  } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const currentSig = `${config.version}-${config.fecha_referencia_sistema}-${config.strict_mode}-${config.tipo_dia_corte_mensual}-${config.csv_delimitador}-${config.umbrales.tcpi_verde_max}`;
  if (currentSig !== lastConfigVersion) {
    setLastConfigVersion(currentSig);
    setDraft(config);
  }

  const updateUmbral = (key: keyof SystemConfig['umbrales'], value: string) => {
    const num = Number(value);
    if (!Number.isFinite(num)) return;
    setDraft((prev) => ({
      ...prev,
      umbrales: { ...prev.umbrales, [key]: num },
    }));
  };

  const updateTope = (key: keyof SystemConfig['topes'], value: string) => {
    const num = Number(value);
    if (!Number.isFinite(num)) return;
    setDraft((prev) => ({
      ...prev,
      topes: { ...prev.topes, [key]: num },
    }));
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveConfig({
        fecha_referencia_sistema: draft.fecha_referencia_sistema,
        tipo_dia_corte_mensual: draft.tipo_dia_corte_mensual,
        strict_mode: draft.strict_mode,
        csv_delimitador: draft.csv_delimitador,
        smmlv_cop: draft.smmlv_cop,
        umbrales: draft.umbrales,
        topes: draft.topes,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleExportClick = async (format: 'csv' | 'xlsx') => {
    setExporting(format);
    try {
      await onExport(format);
    } finally {
      setExporting(null);
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setImportResult(null);

    try {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const raw = String(reader.result ?? '');
            const idx = raw.indexOf(',');
            resolve(idx >= 0 ? raw.slice(idx + 1) : raw);
          };
          reader.onerror = () => reject(new Error('No fue posible leer el archivo Excel.'));
          reader.readAsDataURL(file);
        });
        const res = await onImport({ format: 'xlsx', base64 });
        setImportResult(res);
      } else {
        const text = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result ?? ''));
          reader.onerror = () => reject(new Error('No fue posible leer el archivo CSV.'));
          reader.readAsText(file, 'utf-8');
        });
        const res = await onImport({ format: 'csv', text });
        setImportResult(res);
      }
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleConfirmReset = async () => {
    setResetting(true);
    try {
      await onResetSeed();
      setConfirmReset(false);
      setImportResult(null);
    } finally {
      setResetting(false);
    }
  };

  const previewRows = projects.map((p) => buildSsecRow(p, config));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Settings2 className="h-4 w-4 text-blue-900 dark:text-blue-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Configuración normativa e interoperabilidad SSEC / GESPROY
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Fuente de verdad: <span className="font-mono">/docs/reglas_sgr.md</span> v{config.version} (corte {config.fecha_corte_normativo}). Solo el rol Ordenador del Gasto puede guardar cambios de configuración o reiniciar datos semilla.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Rol activo: <strong className="text-slate-800 dark:text-slate-200">{ROLE_LABELS[role]}</strong>
          </span>
        </div>
      </div>

      {/* Formulario system_config */}
      <form
        onSubmit={handleSave}
        className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex flex-col gap-2 border-b border-slate-100 pb-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Parámetros globales (<span className="font-mono text-xs">system_config</span>)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Todos los indicadores EVM y plazos normativos se recalculan en el servidor con estos parámetros.
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-blue-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 dark:bg-blue-700 dark:hover:bg-blue-600"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Guardando...' : 'Guardar parámetros'}
          </button>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <label className="block text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Tipo de día corte mensual (15 días)
            </span>
            <select
              value={draft.tipo_dia_corte_mensual}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  tipo_dia_corte_mensual: e.target.value as TipoDiaCorteMensual,
                }))
              }
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="CALENDARIO">CALENDARIO (por defecto conservador)</option>
              <option value="HABIL">HABIL (Ley Emiliani)</option>
            </select>
          </label>

          <label className="block text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Fecha de referencia del sistema
            </span>
            <input
              type="date"
              value={draft.fecha_referencia_sistema}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, fecha_referencia_sistema: e.target.value }))
              }
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </label>

          <label className="block text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Delimitador CSV
            </span>
            <select
              value={draft.csv_delimitador}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  csv_delimitador: e.target.value as ';' | ',',
                }))
              }
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value=";">Punto y coma (;)</option>
              <option value=",">Coma (,)</option>
            </select>
          </label>

          <label className="block text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              SMMLV referencia (COP)
            </span>
            <input
              type="number"
              min={1}
              step={1000}
              value={draft.smmlv_cop}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (Number.isFinite(n) && n > 0) setDraft((prev) => ({ ...prev, smmlv_cop: n }));
              }}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            <span className="mt-0.5 block text-[10px] text-slate-400">{formatCop(draft.smmlv_cop)}</span>
          </label>
        </div>

        <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-800/50">
          <input
            type="checkbox"
            checked={draft.strict_mode}
            onChange={(e) => setDraft((prev) => ({ ...prev, strict_mode: e.target.checked }))}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-900"
          />
          <span>
            <strong className="text-slate-900 dark:text-slate-100">Modo estricto EVM (strict_mode)</strong>
            <span className="block text-slate-500 dark:text-slate-400">
              Cuando está activo, el techo Verde de TCPI baja de 1.05 a 1.00 (un TCPI de 1.02 pasa a estado de alerta). Por defecto está desactivado para evitar zonas muertas conforme a la decisión cerrada.
            </span>
          </span>
        </label>

        <div className="mt-5 grid gap-6 lg:grid-cols-2">
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Umbrales EVM
            </h4>
            <div className="mt-2.5 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {(
                [
                  ['spi_verde_min', 'SPI Verde mín'],
                  ['spi_amarillo_min', 'SPI Amarillo mín'],
                  ['cpi_verde_min', 'CPI Verde mín'],
                  ['cpi_amarillo_min', 'CPI Amarillo mín'],
                  ['csi_verde_min', 'CSI Verde mín'],
                  ['csi_amarillo_min', 'CSI Amarillo mín'],
                  ['tcpi_verde_max', 'TCPI Verde máx'],
                  ['tcpi_amarillo_max', 'TCPI Amarillo máx'],
                  ['delta_verde_min_pp', 'Δ Fís-Fin Verde (pp)'],
                  ['delta_amarillo_min_pp', 'Δ Fís-Fin Amar. (pp)'],
                ] as Array<[keyof SystemConfig['umbrales'], string]>
              ).map(([key, label]) => (
                <label key={key} className="block text-[11px]">
                  <span className="text-slate-600 dark:text-slate-400">{label}</span>
                  <input
                    type="number"
                    step={key.startsWith('delta') ? '1' : '0.01'}
                    value={draft.umbrales[key]}
                    onChange={(e) => updateUmbral(key, e.target.value)}
                    className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </label>
              ))}
            </div>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Topes fiscales y plazos normativos
            </h4>
            <div className="mt-2.5 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {(
                [
                  ['pac_alerta_pct', 'Alerta PAC (%)'],
                  ['bienal_techo_inicial_pct', 'Techo bienal (%)'],
                  ['adicion_sgr_max_pct', 'Tope adición (%)'],
                  ['anticipo_max_pct', 'Tope anticipo (%)'],
                  ['modificacion_unilateral_pct', 'Modif. unilat. (%)'],
                  ['dias_corte_mensual', 'Día corte SSEC'],
                  ['meses_liberacion_automatica', 'Liberación (meses)'],
                  ['dias_habiles_publicacion_acto', 'Publicación (d.h.)'],
                  ['meses_cierre_proyecto_sgr', 'Cierre SGR (meses)'],
                ] as Array<[keyof SystemConfig['topes'], string]>
              ).map(([key, label]) => (
                <label key={key} className="block text-[11px]">
                  <span className="text-slate-600 dark:text-slate-400">{label}</span>
                  <input
                    type="number"
                    step="1"
                    value={draft.topes[key]}
                    onChange={(e) => updateTope(key, e.target.value)}
                    className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </label>
              ))}
            </div>
          </div>
        </div>
      </form>

      {/* Exportación e Importación SSEC/GESPROY */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-blue-900 dark:text-blue-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Exportar Corte Mensual SSEC/GESPROY
            </h3>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Genera la plantilla exacta de 22 columnas con booleanos <span className="font-mono">SI / NO</span>, neutralización de inyección de fórmulas y base estricta en <span className="font-mono">ac_devengado_obra</span>.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => handleExportClick('csv')}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
            >
              <Download className="h-3.5 w-3.5" />
              {exporting === 'csv' ? 'Exportando...' : `Exportar CSV (${config.csv_delimitador})`}
            </button>
            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => handleExportClick('xlsx')}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5" />
              {exporting === 'xlsx' ? 'Exportando...' : 'Exportar Excel (.xlsx)'}
            </button>
          </div>
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2">
            <Upload className="h-4 w-4 text-blue-900 dark:text-blue-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Importar corte (.csv / .xlsx)
            </h3>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Actualiza avances físicos, costos devengados, anticipos y observaciones haciendo cruce por <span className="font-mono">codigo_bpin</span>.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.xlsx,.xls"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={importing}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <Upload className="h-3.5 w-3.5" />
              {importing ? 'Procesando archivo...' : 'Seleccionar archivo CSV o XLSX'}
            </button>

            <div className="ml-auto">
              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300 dark:hover:bg-red-900/50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restaurar semilla A/B/C
                </button>
              ) : (
                <div className="inline-flex items-center gap-2 rounded-md border border-red-300 bg-red-50 px-2.5 py-1.5 text-xs dark:border-red-800 dark:bg-red-950/60">
                  <span className="font-medium text-red-800 dark:text-red-200">¿Confirmar?</span>
                  <button
                    type="button"
                    disabled={resetting}
                    onClick={handleConfirmReset}
                    className="rounded bg-red-600 px-2 py-0.5 font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                  >
                    {resetting ? '...' : 'Sí, reiniciar'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="rounded px-1.5 py-0.5 text-slate-600 hover:text-slate-900 dark:text-slate-300"
                  >
                    Cancelar
                  </button>
                </div>
              )}
            </div>
          </div>

          {importResult && (
            <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-700 dark:bg-slate-800/60">
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                Proyectos actualizados: {importResult.updatedCount}
              </p>
              {importResult.unmatched.length > 0 && (
                <p className="mt-1 text-amber-700 dark:text-amber-400">
                  BPIN sin coincidencia: {importResult.unmatched.join(', ')}
                </p>
              )}
              {importResult.warnings.length > 0 && (
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-600 dark:text-slate-400">
                  {importResult.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Vista previa exacta de las 22 columnas */}
      <section className="rounded-lg border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Vista previa de la plantilla fija ({SSEC_HEADERS.length} columnas)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Encabezados oficiales congelados según especificación de interoperabilidad SSEC/GESPROY.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-400">
            <AlertTriangle className="h-3.5 w-3.5" />
            Anticipos informados en columna separada (<span className="font-mono">ac_anticipo_cop</span>)
          </span>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-[11px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/70">
                {SSEC_HEADERS.map((header) => (
                  <th
                    key={header}
                    className="whitespace-nowrap px-2.5 py-2 font-mono font-semibold text-slate-700 dark:text-slate-300"
                  >
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {previewRows.map((row) => (
                <tr key={String(row.codigo_bpin)} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  {SSEC_HEADERS.map((header) => {
                    const value = row[header];
                    const isNumeric = typeof value === 'number';
                    return (
                      <td
                        key={header}
                        className={`whitespace-nowrap px-2.5 py-2 text-slate-700 dark:text-slate-300 ${
                          isNumeric ? 'text-right font-mono tabular-nums' : 'max-w-[220px] truncate'
                        }`}
                        title={String(value)}
                      >
                        {typeof value === 'number'
                          ? header.endsWith('_cop')
                            ? value.toLocaleString('es-CO')
                            : String(value)
                          : String(value)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
