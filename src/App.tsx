import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Landmark,
  LayoutDashboard,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import {
  AuditLogEntry,
  Project,
  ProjectStage,
  Role,
  SystemConfig,
} from './shared/types';
import {
  ApiError,
  downloadSsecExport,
  fetchState,
  importSsecFile,
  patchConfig,
  patchProject,
  ProjectEvaluation,
  resetSeedData,
  runProjectAction,
  submitConcepto,
  submitOrdenVerbal,
  testAuditDelete,
  transitionProjectStage,
} from './lib/api';
import { ROLE_LABELS } from './lib/format';
import { PortfolioView } from './components/PortfolioView';
import { EvmSimulatorView } from './components/EvmSimulatorView';
import GovernanceView from './components/GovernanceView';
import ConfigInteropView from './components/ConfigInteropView';
import AssistantPanel from './components/AssistantPanel';

type NavView = 'portfolio' | 'evm' | 'governance' | 'config';

interface ToastBanner {
  id: number;
  kind: 'success' | 'error' | 'warning';
  title: string;
  reasons?: string[];
}

const NAV_ITEMS: Array<{ id: NavView; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'portfolio', label: 'Portafolio', icon: LayoutDashboard },
  { id: 'evm', label: 'Simulador EVM', icon: Activity },
  { id: 'governance', label: 'Gobernanza y Auditoría', icon: ShieldCheck },
  { id: 'config', label: 'Config y SSEC/GESPROY', icon: Settings },
];

const ROLES: Role[] = [
  'ORDENADOR_GASTO',
  'INTERVENTOR',
  'SUPERVISOR',
  'APOYO_SUPERVISION',
];

export default function App() {
  const [activeView, setActiveView] = useState<NavView>('portfolio');
  const [role, setRole] = useState<Role>('SUPERVISOR');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('sgr_theme') === 'dark';
    } catch {
      return false;
    }
  });
  const [assistantOpen, setAssistantOpen] = useState(false);

  const [config, setConfig] = useState<SystemConfig | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [evaluations, setEvaluations] = useState<Record<string, ProjectEvaluation>>({});
  const [auditLog, setAuditLog] = useState<AuditLogEntry[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('proj-a');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<ToastBanner | null>(null);

  const notify = useCallback((kind: ToastBanner['kind'], title: string, reasons?: string[]) => {
    setToast({ id: Date.now(), kind, title, reasons });
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('sgr_theme', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage failures in restricted contexts
    }
  }, [darkMode]);

  const loadState = useCallback(
    async (activeRole: Role) => {
      try {
        const data = await fetchState(activeRole);
        setConfig(data.config);
        setProjects(data.projects);
        setEvaluations(data.evaluations);
        setAuditLog(data.auditLog);
        setSelectedProjectId((prev) =>
          data.projects.some((p) => p.id === prev) ? prev : (data.projects[0]?.id ?? ''),
        );
      } catch (err) {
        notify(
          'error',
          err instanceof Error ? err.message : 'No fue posible cargar el estado desde el servidor.',
        );
      } finally {
        setLoading(false);
      }
    },
    [notify],
  );

  useEffect(() => {
    void loadState(role);
  }, [loadState, role]);

  const applyEvaluationResult = useCallback(
    (ev: ProjectEvaluation & { auditLog?: AuditLogEntry[] }) => {
      setProjects((prev) => prev.map((p) => (p.id === ev.project.id ? ev.project : p)));
      setEvaluations((prev) => ({ ...prev, [ev.project.id]: ev }));
      if (ev.auditLog) setAuditLog(ev.auditLog);
    },
    [],
  );

  const handleApiError = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError) {
        if (err.auditLog) setAuditLog(err.auditLog);
        const kind = err.status === 403 || err.status === 409 || err.status === 422 ? 'warning' : 'error';
        notify(kind, `HTTP ${err.status}: ${err.message}`, err.reasons);
        return;
      }
      notify('error', err instanceof Error ? err.message : 'Error inesperado al ejecutar la acción.');
    },
    [notify],
  );

  const handlePatchProject = async (projectId: string, patch: Partial<Project>) => {
    try {
      const res = await patchProject(projectId, role, patch);
      applyEvaluationResult(res);
      notify('success', 'Cambios guardados y métricas recalculadas en el servidor.');
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleSubmitConcepto = async (payload: {
    decision: 'FAVORABLE' | 'DESFAVORABLE';
    motivo: string;
    soporte_ref: string;
  }) => {
    try {
      const res = await submitConcepto(selectedProjectId, role, payload);
      applyEvaluationResult(res);
      notify(
        payload.decision === 'DESFAVORABLE' ? 'warning' : 'success',
        `Concepto ${payload.decision} registrado en el expediente.`,
      );
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleSubmitOrdenVerbal = async (payload: {
    fecha_instruccion: string;
    descripcion: string;
    justificacion_excepcion: string;
  }) => {
    try {
      const res = await submitOrdenVerbal(selectedProjectId, role, payload);
      applyEvaluationResult(res);
      notify('success', 'Orden verbal excepcional formalizada por escrito.');
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleRunAction = async (payload: {
    action: 'APROBAR_PAGO' | 'SUSCRIBIR_OTROSI' | 'PAGAR_FIFO';
    paymentId?: string;
  }) => {
    try {
      const res = await runProjectAction(selectedProjectId, role, payload);
      applyEvaluationResult(res);
      notify('success', res.message || 'Acción ejecutada correctamente.');
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleTransition = async (nextStage: ProjectStage) => {
    try {
      const res = await transitionProjectStage(selectedProjectId, role, nextStage);
      applyEvaluationResult(res);
      notify('success', `Etapa actualizada a ${nextStage}.`);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleTestAuditDelete = async () => {
    try {
      await testAuditDelete(role);
      notify('error', 'La bitácora no rechazó DELETE (revisar configuración del servidor).');
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleSaveConfig = async (patch: Partial<SystemConfig>) => {
    try {
      const res = await patchConfig(role, patch);
      setConfig(res.config);
      setEvaluations(res.evaluations);
      setAuditLog(res.auditLog);
      notify('success', 'Parámetros globales actualizados y portafolio reevaluado.');
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleExport = async (format: 'csv' | 'xlsx') => {
    try {
      const filename = await downloadSsecExport(role, format);
      notify('success', `Corte mensual exportado: ${filename}`);
    } catch (err) {
      handleApiError(err);
    }
  };

  const handleImport = async (
    payload: { format: 'csv'; text: string } | { format: 'xlsx'; base64: string },
  ) => {
    try {
      const res = await importSsecFile(role, payload);
      setProjects(res.projects);
      setEvaluations(res.evaluations);
      setAuditLog(res.auditLog);
      notify('success', `Importación completada (${res.updatedCount} proyecto(s) actualizado(s)).`);
      return {
        updatedCount: res.updatedCount,
        unmatched: res.unmatched,
        warnings: res.warnings,
      };
    } catch (err) {
      handleApiError(err);
      return { updatedCount: 0, unmatched: [], warnings: [] };
    }
  };

  const handleResetSeed = async () => {
    try {
      const res = await resetSeedData(role);
      setConfig(res.config);
      setProjects(res.projects);
      setEvaluations(res.evaluations);
      setAuditLog(res.auditLog);
      setSelectedProjectId(res.projects[0]?.id ?? 'proj-a');
      notify('success', 'Datos semilla (Casos A, B y C) restaurados.');
    } catch (err) {
      handleApiError(err);
    }
  };

  const selectedEval = evaluations[selectedProjectId];
  const selectedProject = selectedEval?.project ?? projects.find((p) => p.id === selectedProjectId);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Sidebar fijo izquierdo */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-5 dark:border-slate-800">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-blue-900 text-white dark:bg-blue-700">
            <Landmark className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
              SGR-Control Pro
            </h1>
            <p className="truncate text-[10px] font-medium text-slate-500 dark:text-slate-400">
              Gobernanza SGR / PGN · EVM
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeView === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveView(id)}
                className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-xs font-semibold transition ${
                  active
                    ? 'bg-blue-900 text-white dark:bg-blue-700'
                    : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </nav>

        {config && (
          <div className="border-t border-slate-200 p-4 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <p className="font-semibold text-slate-700 dark:text-slate-300">
              Marco normativo v{config.version}
            </p>
            <p className="mt-0.5 font-mono">Corte: {config.fecha_corte_normativo}</p>
            <p className="mt-0.5">
              Corte mensual: <strong className="text-slate-700 dark:text-slate-300">{config.tipo_dia_corte_mensual}</strong>
            </p>
          </div>
        )}
      </aside>

      {/* Contenedor principal */}
      <div className="flex min-h-screen flex-col lg:pl-60">
        {/* Header superior */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <select
              aria-label="Seleccionar proyecto"
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="max-w-[230px] truncate rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 sm:max-w-[300px]"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.caso_semilla ? `Caso ${p.caso_semilla} · ` : ''}
                  {p.codigo_bpin} — {p.nombre_proyecto.slice(0, 38)}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label="Rol RBAC activo"
              value={role}
              onChange={(e) => setRole(e.target.value as Role)}
              className="shrink-0 whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              aria-label={darkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => setAssistantOpen((prev) => !prev)}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-blue-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 dark:bg-blue-700 dark:hover:bg-blue-600"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Asistente</span>
            </button>
          </div>
        </header>

        {/* Navegación compacta móvil */}
        <nav className="flex gap-1 overflow-x-auto border-b border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900 lg:hidden">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveView(id)}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold ${
                activeView === id
                  ? 'bg-blue-900 text-white dark:bg-blue-700'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </nav>

        {/* Banner inline de respuesta (sin window.alert) */}
        {toast && (
          <div className="px-4 pt-4 sm:px-6">
            <div
              role="status"
              className={`flex items-start justify-between gap-3 rounded-lg border px-4 py-3 text-xs ${
                toast.kind === 'success'
                  ? 'border-green-200 bg-green-50 text-green-900 dark:border-green-900 dark:bg-green-950/40 dark:text-green-200'
                  : toast.kind === 'warning'
                    ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200'
                    : 'border-red-200 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200'
              }`}
            >
              <div className="flex items-start gap-2">
                {toast.kind === 'success' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                )}
                <div>
                  <p className="font-semibold">{toast.title}</p>
                  {toast.reasons && toast.reasons.length > 0 && (
                    <ul className="mt-1 list-disc space-y-0.5 pl-4">
                      {toast.reasons.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setToast(null)}
                aria-label="Cerrar aviso"
                className="rounded p-0.5 opacity-70 hover:opacity-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Contenido principal */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6">
          {loading || !config ? (
            <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              Cargando portafolio SGR y recalculando indicadores normativos...
            </div>
          ) : activeView === 'portfolio' ? (
            <PortfolioView
              evaluations={Object.values(evaluations)}
              selectedProjectId={selectedProjectId}
              config={config}
              darkMode={darkMode}
              onSelectProject={(id) => setSelectedProjectId(id)}
            />
          ) : activeView === 'evm' && selectedProject ? (
            <EvmSimulatorView
              project={selectedProject}
              config={config}
              role={role}
              darkMode={darkMode}
              onSaveProject={(patch) => handlePatchProject(selectedProject.id, patch)}
            />
          ) : activeView === 'governance' && selectedEval ? (
            <GovernanceView
              project={selectedEval.project}
              evm={selectedEval.evm}
              compliance={selectedEval.compliance}
              config={config}
              role={role}
              auditLog={auditLog}
              onPatchProject={(patch) => handlePatchProject(selectedEval.project.id, patch)}
              onSubmitConcepto={handleSubmitConcepto}
              onSubmitOrdenVerbal={handleSubmitOrdenVerbal}
              onRunAction={handleRunAction}
              onTransition={handleTransition}
              onTestAuditDelete={handleTestAuditDelete}
            />
          ) : (
            <ConfigInteropView
              config={config}
              projects={projects}
              role={role}
              onSaveConfig={handleSaveConfig}
              onExport={handleExport}
              onImport={handleImport}
              onResetSeed={handleResetSeed}
            />
          )}
        </main>
      </div>

      <AssistantPanel
        open={assistantOpen}
        onClose={() => setAssistantOpen(false)}
        role={role}
        project={selectedProject}
      />
    </div>
  );
}
