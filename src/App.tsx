import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  BookMarked,
  BookOpen,
  LayoutDashboard,
  LogOut,
  Moon,
  Settings,
  ShieldCheck,
  Sliders,
  Sun,
} from 'lucide-react';
import type {
  AuditLogEntry,
  ContractAdditionRecord,
  ContractRecord,
  NormativeVersion,
  Project,
  ProjectStage,
  Role,
  SmmlvVigencia,
  SsecImportReport,
  SystemConfig,
  UserProfile,
} from './shared/types';
import { evaluateCompliance, evaluateEvm } from './shared/evm';
import {
  signOutUser,
  subscribeToAuth,
  testFirestoreConnection,
} from './lib/firebase';
import {
  appendAuditEntry,
  batchUpsertProjects,
  createContractAddition,
  ensureBootstrapSeed,
  ensureUserProfile,
  listUsers,
  loadWorkspaceSnapshot,
  saveContract,
  saveProject,
  saveSystemConfig,
  updateUserAccess,
  upsertSmmlvVigencia,
  verifyAuditChain,
  type AuditChainVerification,
} from './lib/firestoreStore';
import { validateTransitionServer } from './lib/api';
import { ROLE_LABELS, STAGE_LABELS } from './lib/format';
import { AuthGate } from './components/AuthGate';
import { PortfolioView, type ProjectEvaluation } from './components/PortfolioView';
import { EvmSimulatorView } from './components/EvmSimulatorView';
import { GovernanceView } from './components/GovernanceView';
import { ConfigInteropView } from './components/ConfigInteropView';
import { AssistantPanel } from './components/AssistantPanel';
import { ManualModal } from './components/ManualModal';

type NavTab = 'portfolio' | 'simulator' | 'governance' | 'config';

interface ToastMessage {
  id: number;
  kind: 'ok' | 'error' | 'warn';
  text: string;
}

export default function App() {
  const [authLoading, setAuthLoading] = useState(true);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [tab, setTab] = useState<NavTab>('portfolio');
  const [darkMode, setDarkMode] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [assistantSeedPrompt, setAssistantSeedPrompt] = useState<string | undefined>(undefined);

  const [loadingData, setLoadingData] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [contracts, setContracts] = useState<ContractRecord[]>([]);
  const [contractAdditions, setContractAdditions] = useState<ContractAdditionRecord[]>([]);
  const [config, setConfig] = useState<SystemConfig | null>(null);
  const [smmlvVigencias, setSmmlvVigencias] = useState<SmmlvVigencia[]>([]);
  const [normativeVersions, setNormativeVersions] = useState<NormativeVersion[]>([]);
  const [auditLog, setAuditLog] = useState<AuditLogEntry[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [auditChainStatus, setAuditChainStatus] = useState<AuditChainVerification | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback((kind: ToastMessage['kind'], text: string) => {
    setToast({ id: Date.now(), kind, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  const hydrateWorkspace = useCallback(async (profile: UserProfile) => {
    setLoadingData(true);
    try {
      await testFirestoreConnection();
      await ensureBootstrapSeed(profile);
      const snap = await loadWorkspaceSnapshot();
      setProjects(snap.projects);
      setContracts(snap.contracts);
      setContractAdditions(snap.contractAdditions);
      setConfig(snap.config);
      setSmmlvVigencias(snap.smmlvVigencias);
      setNormativeVersions(snap.normativeVersions);
      setAuditLog(snap.auditLog);
      setSelectedProjectId((prev) => prev ?? snap.projects[0]?.id ?? null);

      if (profile.role === 'ORDENADOR_GASTO') {
        const allUsers = await listUsers();
        setUsers(allUsers);
      } else {
        setUsers([profile]);
      }
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Error cargando datos de Firestore.');
    } finally {
      setLoadingData(false);
    }
  }, [showToast]);

  useEffect(() => {
    const unsub = subscribeToAuth(async (user) => {
      setFirebaseUser(user);
      setAuthError(null);
      if (!user) {
        setUserProfile(null);
        setAuthLoading(false);
        return;
      }
      try {
        const profile = await ensureUserProfile(user);
        setUserProfile(profile);
        if (profile.active) {
          await hydrateWorkspace(profile);
        }
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'No fue posible validar su perfil institucional.');
        setUserProfile(null);
      } finally {
        setAuthLoading(false);
      }
    });
    return () => unsub();
  }, [hydrateWorkspace]);

  const projectsWithContracts = useMemo(() => {
    return projects.map((p) => ({
      ...p,
      contracts: contracts.filter((c) => c.project_id === p.id),
      contract_additions: contractAdditions.filter((a) => a.project_id === p.id),
    }));
  }, [projects, contracts, contractAdditions]);

  const evaluations: ProjectEvaluation[] = useMemo(() => {
    if (!config) return [];
    return projectsWithContracts.map((project) => {
      const evm = evaluateEvm(project, config);
      const compliance = evaluateCompliance(project, config, evm, smmlvVigencias);
      return { project, evm, compliance };
    });
  }, [projectsWithContracts, config, smmlvVigencias]);

  const selectedEval = useMemo(
    () => evaluations.find((e) => e.project.id === selectedProjectId) ?? evaluations[0] ?? null,
    [evaluations, selectedProjectId],
  );

  const assistantSnapshot = useMemo(() => {
    if (!selectedEval) return null;
    const { project, evm, compliance } = selectedEval;
    return {
      codigo_bpin: project.codigo_bpin,
      nombre_proyecto: project.nombre_proyecto,
      etapa: project.etapa,
      cpi: evm.cpi_texto,
      spi: evm.spi_texto,
      csi: evm.csi_texto,
      tcpi_bac: evm.tcpi_bac_texto,
      tcpi_eac: evm.tcpi_eac_texto,
      ac_devengado_obra: evm.ac_devengado,
      ac_anticipo_transito: evm.ac_anticipo,
      ac_total: evm.ac_total,
      estado_semaforo: evm.estado_semaforo,
      bloqueo_interventoria: compliance.bloqueo_interventoria,
      alerta_pac_30: compliance.alerta_pac_30,
      reloj_6m_vencido: compliance.reloj_6m_vencido,
      alertas: compliance.alertas.map((a) => `${a.titulo} (${a.cita_legal})`),
    };
  }, [selectedEval]);

  const handleUpdateProject = async (
    updated: Project,
    accion: string,
    detalle: string,
    cita?: string,
  ) => {
    if (!userProfile || userProfile.role === 'AUDITOR_EXTERNO') {
      showToast('error', 'Acción denegada para su rol.');
      return;
    }
    try {
      await saveProject(updated, false);
      setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      const entry = await appendAuditEntry(
        {
          actor: userProfile,
          accion,
          resultado: 'PERMITIDO',
          detalle,
          proyecto_id: updated.id,
          codigo_bpin: updated.codigo_bpin,
          cita_legal: cita,
          entityType: 'PROJECT',
          entityId: updated.id,
        },
        auditLog,
      );
      setAuditLog((prev) => [entry, ...prev]);
      showToast('ok', 'Cambios guardados y auditados en SHA-256.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Error guardando proyecto.');
    }
  };

  const handleRequestTransition = async (project: Project, targetStage: ProjectStage) => {
    if (!userProfile || !config) return;
    if (userProfile.role !== 'SUPERVISOR' && userProfile.role !== 'ORDENADOR_GASTO') {
      showToast('error', 'Solo SUPERVISOR u ORDENADOR_GASTO pueden ejecutar transiciones.');
      return;
    }
    try {
      const validation = await validateTransitionServer({
        project,
        targetStage,
        config,
        smmlvVigencias,
      });

      if (!validation.allowed) {
        const entry = await appendAuditEntry(
          {
            actor: userProfile,
            accion: `TRANSICION_BLOQUEADA_${project.etapa}_A_${targetStage}`,
            resultado: 'BLOQUEADO',
            detalle: validation.reasons.join(' | '),
            proyecto_id: project.id,
            codigo_bpin: project.codigo_bpin,
            cita_legal: validation.citations.join('; '),
            entityType: 'PROJECT',
            entityId: project.id,
          },
          auditLog,
        );
        setAuditLog((prev) => [entry, ...prev]);
        showToast('warn', `Transición bloqueada por servidor: ${validation.reasons[0] ?? 'Regla incumplida'}`);
        return;
      }

      const updated: Project = { ...project, etapa: targetStage };
      await saveProject(updated, false);
      setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      const entry = await appendAuditEntry(
        {
          actor: userProfile,
          accion: `TRANSICION_${project.etapa}_A_${targetStage}`,
          resultado: 'PERMITIDO',
          detalle: `Transición aprobada por servidor hacia ${STAGE_LABELS[targetStage]}.`,
          proyecto_id: project.id,
          codigo_bpin: project.codigo_bpin,
          cita_legal: validation.citations.join('; '),
          entityType: 'PROJECT',
          entityId: project.id,
        },
        auditLog,
      );
      setAuditLog((prev) => [entry, ...prev]);
      showToast('ok', `Proyecto movido a ${STAGE_LABELS[targetStage]}.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Error validando transición.');
    }
  };

  const handleCreateContract = async (contract: ContractRecord) => {
    if (!userProfile) return;
    try {
      await saveContract(contract, true);
      setContracts((prev) => [contract, ...prev]);
      const entry = await appendAuditEntry(
        {
          actor: userProfile,
          accion: 'REGISTRO_CONTRATO',
          resultado: 'PERMITIDO',
          detalle: `Contrato ${contract.numero_contrato} (${contract.anio_suscripcion}) registrado.`,
          proyecto_id: contract.project_id,
          cita_legal: 'Ley 80/1993 Art. 40 parágrafo',
          entityType: 'CONTRACT',
          entityId: contract.id,
        },
        auditLog,
      );
      setAuditLog((prev) => [entry, ...prev]);
      showToast('ok', `Contrato ${contract.numero_contrato} guardado.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Error guardando contrato.');
    }
  };

  const handleCreateAddition = async (addition: ContractAdditionRecord) => {
    if (!userProfile || !config) return;
    try {
      await createContractAddition(addition, smmlvVigencias, config.smmlv_cop);
      setContractAdditions((prev) => [addition, ...prev]);
      const entry = await appendAuditEntry(
        {
          actor: userProfile,
          accion: 'REGISTRO_ADICION_SMMLV',
          resultado: 'PERMITIDO',
          detalle: `Otrosí ${addition.numero_otrosi} (${addition.anio_suscripcion}) registrado en SMMLV.`,
          proyecto_id: addition.project_id,
          cita_legal: 'Ley 80/1993 Art. 40 parágrafo (límite 50% en SMMLV)',
          entityType: 'CONTRACT_ADDITION',
          entityId: addition.id,
        },
        auditLog,
      );
      setAuditLog((prev) => [entry, ...prev]);
      showToast('ok', `Otrosí ${addition.numero_otrosi} registrado.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Error registrando otrosí.');
    }
  };

  const handleVerifyAuditChain = async (): Promise<AuditChainVerification> => {
    const result = await verifyAuditChain(auditLog);
    setAuditChainStatus(result);
    showToast(
      result.valid ? 'ok' : 'error',
      result.valid
        ? `Integridad SHA-256 verificada en ${result.checkedCount} eventos.`
        : `Posible alteración detectada en ${result.brokenAtId ?? 'registro'}.`,
    );
    return result;
  };

  const handleSaveConfig = async (next: SystemConfig) => {
    if (!userProfile || userProfile.role !== 'ORDENADOR_GASTO') return;
    try {
      await saveSystemConfig(next);
      setConfig(next);
      const entry = await appendAuditEntry(
        {
          actor: userProfile,
          accion: 'ACTUALIZACION_CONFIGURACION',
          resultado: 'PERMITIDO',
          detalle: `strict_mode=${next.strict_mode}, corte=${next.tipo_dia_corte_mensual}, PAC=${next.topes.pac_alerta_pct}%`,
          cita_legal: 'Parametrización institucional SGR-Control Pro',
          entityType: 'SYSTEM_CONFIG',
          entityId: 'default',
        },
        auditLog,
      );
      setAuditLog((prev) => [entry, ...prev]);
      showToast('ok', 'Configuración institucional actualizada.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Error guardando configuración.');
    }
  };

  const handleApplyImportedProjects = async (nextProjects: Project[], report: SsecImportReport) => {
    if (!userProfile) return;
    try {
      const existingIds = new Set(projects.map((p) => p.id));
      await batchUpsertProjects(nextProjects, existingIds);
      setProjects(nextProjects);
      const entry = await appendAuditEntry(
        {
          actor: userProfile,
          accion: 'IMPORTACION_SSEC_22_COL',
          resultado: 'PERMITIDO',
          detalle: `Creados: ${report.createdCount}, Actualizados: ${report.updatedCount}, Sin cambios: ${report.unchangedCount}, Discrepancias: ${report.discrepancyCount}.`,
          cita_legal: 'Dec. 1082/2015 Art. 2.2.4.2.1.4 / 2.2.4.2.4.1',
          entityType: 'SSEC_IMPORT',
          entityId: `IMP-${Date.now()}`,
        },
        auditLog,
      );
      setAuditLog((prev) => [entry, ...prev]);
      showToast('ok', 'Importación SSEC aplicada y persistida en Firestore.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Error persistiendo importación.');
    }
  };

  const handleUpsertSmmlvVigencia = async (v: SmmlvVigencia) => {
    if (!userProfile || userProfile.role !== 'ORDENADOR_GASTO') return;
    try {
      await upsertSmmlvVigencia(v);
      setSmmlvVigencias((prev) => {
        const filtered = prev.filter((x) => x.year !== v.year);
        return [...filtered, v].sort((a, b) => b.year - a.year);
      });
      const entry = await appendAuditEntry(
        {
          actor: userProfile,
          accion: 'ACTUALIZACION_SMMLV',
          resultado: 'PERMITIDO',
          detalle: `Vigencia ${v.year}: ${v.valor_cop} COP (${v.decreto_referencia}).`,
          entityType: 'SMMLV',
          entityId: String(v.year),
        },
        auditLog,
      );
      setAuditLog((prev) => [entry, ...prev]);
      showToast('ok', `SMMLV ${v.year} actualizado.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Error guardando SMMLV.');
    }
  };

  const handleUpdateUserAccess = async (
    targetUid: string,
    patch: { role?: Role; active?: boolean },
  ) => {
    if (!userProfile || userProfile.role !== 'ORDENADOR_GASTO') return;
    try {
      await updateUserAccess(targetUid, patch);
      setUsers((prev) => prev.map((u) => (u.uid === targetUid ? { ...u, ...patch } : u)));
      const entry = await appendAuditEntry(
        {
          actor: userProfile,
          accion: 'GESTION_USUARIO_RBAC',
          resultado: 'PERMITIDO',
          detalle: `Usuario ${targetUid} actualizado: ${JSON.stringify(patch)}`,
          entityType: 'USER',
          entityId: targetUid,
        },
        auditLog,
      );
      setAuditLog((prev) => [entry, ...prev]);
      showToast('ok', 'Permisos RBAC actualizados.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Error actualizando usuario.');
    }
  };

  const handleAskFromView = (prompt: string) => {
    setAssistantSeedPrompt(prompt);
    setAssistantOpen(true);
  };

  return (
    <AuthGate
      authLoading={authLoading}
      firebaseUser={firebaseUser}
      userProfile={userProfile}
      authError={authError}
    >
      {userProfile && (
        <div className="min-h-screen bg-[#F8FAFC] text-slate-900 dark:bg-slate-950 dark:text-slate-100">
          {/* Header */}
          <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-md bg-slate-900 text-white dark:bg-blue-900">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <h1 className="text-sm font-bold tracking-tight text-slate-900 sm:text-base dark:text-white">
                    SGR-Control Pro
                  </h1>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Gobernanza SGR / PGN · Motor EVM &amp; Cumplimiento Normativo
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setManualOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <BookOpen className="h-3.5 w-3.5" /> Manual de Uso
                </button>

                <button
                  type="button"
                  onClick={() => setAssistantOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-blue-900/25 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-900 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300"
                >
                  <BookMarked className="h-3.5 w-3.5" /> Asistente Normativo
                </button>

                <button
                  type="button"
                  onClick={() => setDarkMode((d) => !d)}
                  aria-label="Cambiar tema"
                  className="rounded-md border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                </button>

                <div className="hidden border-l border-slate-200 pl-3 text-right sm:block dark:border-slate-700">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    {userProfile.displayName}
                  </div>
                  <div className="text-[10px] font-medium text-blue-900 dark:text-blue-400">
                    {ROLE_LABELS[userProfile.role]}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void signOutUser()}
                  title="Cerrar sesión"
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <LogOut className="h-3.5 w-3.5" /> Salir
                </button>
              </div>
            </div>

            {/* Navigation */}
            <div className="border-t border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/60">
              <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 sm:px-6">
                {(
                  [
                    ['portfolio', 'Portafolio Ejecutivo', LayoutDashboard],
                    ['simulator', 'Simulador EVM', Sliders],
                    ['governance', 'Gobernanza y Auditoría', ShieldCheck],
                    ['config', 'Configuración, CSV y RAG', Settings],
                  ] as const
                ).map(([key, label, Icon]) => {
                  const active = tab === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setTab(key)}
                      className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-3.5 py-2.5 text-xs font-semibold transition-colors ${
                        active
                          ? 'border-blue-900 text-blue-900 dark:border-blue-400 dark:text-blue-400'
                          : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" /> {label}
                    </button>
                  );
                })}
              </nav>
            </div>
          </header>

          {/* Main Content */}
          <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
            {toast && (
              <div
                className={`mb-4 rounded-md border px-4 py-2.5 text-xs font-medium ${
                  toast.kind === 'ok'
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200'
                    : toast.kind === 'warn'
                    ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-200'
                    : 'border-red-300 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950/60 dark:text-red-200'
                }`}
              >
                {toast.text}
              </div>
            )}

            {loadingData || !config ? (
              <div className="rounded-lg border border-slate-200 bg-white p-12 text-center text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                Sincronizando portafolio institucional y bitácora desde Firestore...
              </div>
            ) : (
              <>
                {tab === 'portfolio' && (
                  <PortfolioView
                    evaluations={evaluations}
                    selectedProjectId={selectedEval?.project.id ?? null}
                    onSelectProject={(id, dest) => {
                      setSelectedProjectId(id);
                      setTab(dest);
                    }}
                    fechaReferencia={config.fecha_referencia_sistema}
                  />
                )}

                {tab === 'simulator' && selectedEval && (
                  <EvmSimulatorView
                    project={selectedEval.project}
                    allProjects={projectsWithContracts}
                    config={config}
                    smmlvVigencias={smmlvVigencias}
                    currentRole={userProfile.role}
                    onSelectProjectId={setSelectedProjectId}
                    onSaveProject={(updated, summary) =>
                      handleUpdateProject(updated, 'SIMULACION_EVM_GUARDADA', summary, 'PMBOK 6.ª ed. §7.4')
                    }
                    onAskAssistant={handleAskFromView}
                  />
                )}

                {tab === 'governance' && selectedEval && (
                  <GovernanceView
                    project={selectedEval.project}
                    allProjects={projectsWithContracts}
                    contracts={contracts}
                    contractAdditions={contractAdditions}
                    auditLog={auditLog}
                    config={config}
                    smmlvVigencias={smmlvVigencias}
                    currentUser={userProfile}
                    onSelectProjectId={setSelectedProjectId}
                    onUpdateProject={handleUpdateProject}
                    onRequestTransition={handleRequestTransition}
                    onCreateContract={handleCreateContract}
                    onCreateAddition={handleCreateAddition}
                    onVerifyAuditChain={handleVerifyAuditChain}
                    auditChainStatus={auditChainStatus}
                  />
                )}

                {tab === 'config' && (
                  <ConfigInteropView
                    config={config}
                    projects={projectsWithContracts}
                    smmlvVigencias={smmlvVigencias}
                    normativeVersions={normativeVersions}
                    users={users}
                    currentUser={userProfile}
                    onSaveConfig={handleSaveConfig}
                    onApplyImportedProjects={handleApplyImportedProjects}
                    onUpsertSmmlvVigencia={handleUpsertSmmlvVigencia}
                    onUpdateUserAccess={handleUpdateUserAccess}
                  />
                )}
              </>
            )}
          </main>

          <AssistantPanel
            open={assistantOpen}
            onClose={() => setAssistantOpen(false)}
            projectSnapshot={assistantSnapshot}
            strictMode={config?.strict_mode ?? false}
            seedPrompt={assistantSeedPrompt}
            onConsumeSeedPrompt={() => setAssistantSeedPrompt(undefined)}
          />

          <ManualModal open={manualOpen} onClose={() => setManualOpen(false)} />
        </div>
      )}
    </AuthGate>
  );
}
