import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  db,
  auth,
  OperationType,
  handleFirestoreError,
} from './firebase';
import {
  DEFAULT_SYSTEM_CONFIG,
  SEED_AUDIT_LOG,
  SEED_CONTRACT_ADDITIONS,
  SEED_CONTRACTS,
  SEED_NORMATIVE_VERSIONS,
  SEED_PROJECTS,
  SEED_SMMLV_VIGENCIAS,
} from '../shared/seed';
import type {
  AuditLogEntry,
  ContractAdditionRecord,
  ContractRecord,
  NormativeVersion,
  Project,
  Role,
  SmmlvVigencia,
  SystemConfig,
  UserProfile,
} from '../shared/types';

export const BOOTSTRAP_ADMIN_EMAIL = 'restrepo62092@gmail.com';
export const BOOTSTRAP_VERSION = '2.0.0-firestore';

const VALID_ID_RE = /^[A-Za-z0-9_.-]+$/;

function sanitizeDocId(raw: string, fallbackPrefix = 'doc'): string {
  const cleaned = raw.replace(/[^A-Za-z0-9_.-]/g, '_').slice(0, 120);
  if (cleaned && VALID_ID_RE.test(cleaned)) return cleaned;
  return `${fallbackPrefix}-${Date.now()}`;
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
      return value;
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

export function isBootstrapAdminEmail(email?: string | null): boolean {
  return (email ?? '').trim().toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;
}

/**
 * SHA-256 hex digest using Web Crypto API (compatible with browsers & Node 20+).
 */
export async function sha256Hex(input: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(input);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export interface AuditHashPayload {
  id: string;
  timestamp: string;
  actorUid: string;
  actorEmail: string;
  actorRole: Role;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  resultado?: string;
  prev_hash: string;
}

export async function computeAuditEntryHash(payload: AuditHashPayload): Promise<string> {
  const canonical = JSON.stringify({
    id: payload.id,
    timestamp: payload.timestamp,
    actorUid: payload.actorUid,
    actorEmail: payload.actorEmail,
    actorRole: payload.actorRole,
    action: payload.action,
    entityType: payload.entityType,
    entityId: payload.entityId,
    summary: payload.summary,
    resultado: payload.resultado ?? 'PERMITIDO',
    prev_hash: payload.prev_hash,
  });
  return sha256Hex(canonical);
}

// =========================================================================
// USERS / RBAC
// =========================================================================

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data() as Record<string, unknown>;
      return {
        uid: String(data.uid ?? user.uid),
        email: String(data.email ?? user.email ?? ''),
        displayName: String(data.displayName ?? user.displayName ?? user.email ?? 'Usuario'),
        role: (data.role as Role) ?? (isBootstrapAdminEmail(user.email) ? 'ORDENADOR_GASTO' : 'AUDITOR_EXTERNO'),
        active: data.active !== false,
        createdAt: typeof data.createdAt === 'string' ? data.createdAt : undefined,
        updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : undefined,
      };
    }

    const role: Role = isBootstrapAdminEmail(user.email) ? 'ORDENADOR_GASTO' : 'AUDITOR_EXTERNO';
    const profilePayload = {
      uid: user.uid,
      email: (user.email ?? '').trim(),
      displayName: (user.displayName ?? user.email ?? 'Usuario').trim().slice(0, 120),
      role,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(ref, profilePayload);

    return {
      uid: profilePayload.uid,
      email: profilePayload.email,
      displayName: profilePayload.displayName,
      role,
      active: true,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
    throw err;
  }
}

export async function listUsers(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(collection(db, 'users'));
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        uid: String(data.uid ?? d.id),
        email: String(data.email ?? ''),
        displayName: String(data.displayName ?? data.email ?? d.id),
        role: (data.role as Role) ?? 'AUDITOR_EXTERNO',
        active: data.active !== false,
        createdAt:
          typeof data.createdAt === 'object' && data.createdAt && 'toDate' in data.createdAt
            ? (data.createdAt as { toDate: () => Date }).toDate().toISOString()
            : typeof data.createdAt === 'string'
              ? data.createdAt
              : undefined,
        updatedAt:
          typeof data.updatedAt === 'object' && data.updatedAt && 'toDate' in data.updatedAt
            ? (data.updatedAt as { toDate: () => Date }).toDate().toISOString()
            : typeof data.updatedAt === 'string'
              ? data.updatedAt
              : undefined,
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
    throw err;
  }
}

export async function updateUserAccess(
  targetUid: string,
  patch: { displayName?: string; role?: Role; active?: boolean },
): Promise<void> {
  const ref = doc(db, 'users', targetUid);
  try {
    const updatePayload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (patch.displayName !== undefined) updatePayload.displayName = patch.displayName;
    if (patch.role !== undefined) updatePayload.role = patch.role;
    if (patch.active !== undefined) updatePayload.active = patch.active;
    await updateDoc(ref, updatePayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
    throw err;
  }
}

// =========================================================================
// MAPPERS: Projects / Contracts / Additions / SystemConfig
// =========================================================================

type FirestoreContractEstado = 'BORRADOR' | 'PERFECCIONADO' | 'EN_EJECUCION' | 'SUSPENDIDO' | 'LIQUIDADO';

function toFirestoreContractEstado(estado: ContractRecord['estado']): FirestoreContractEstado {
  if (estado === 'ACTIVO') return 'EN_EJECUCION';
  if (estado === 'TERMINADO') return 'LIQUIDADO';
  if (estado === 'SUSPENDIDO') return 'SUSPENDIDO';
  return 'LIQUIDADO';
}

function fromFirestoreContractEstado(estado: unknown): ContractRecord['estado'] {
  if (estado === 'EN_EJECUCION' || estado === 'PERFECCIONADO' || estado === 'BORRADOR' || estado === 'ACTIVO') {
    return 'ACTIVO';
  }
  if (estado === 'SUSPENDIDO') return 'SUSPENDIDO';
  return 'LIQUIDADO';
}

function projectToFirestore(project: Project, actorUid: string, isCreate: boolean): Record<string, unknown> {
  const { contracts: _c, contract_additions: _a, ...rest } = project;
  const cleaned = stripUndefined(rest) as Record<string, unknown>;
  const docData: Record<string, unknown> = {
    ...cleaned,
    id: project.id,
    codigo_bpin: project.codigo_bpin,
    nombre_proyecto: project.nombre_proyecto,
    entidad_ejecutora: project.entidad_ejecutora,
    stage: project.etapa,
    etapa: project.etapa,
    bac_cop: Number(project.bac_cop) || 0,
    ac_devengado_cop: Number(project.ac_devengado_obra) || 0,
    ac_devengado_obra: Number(project.ac_devengado_obra) || 0,
    ac_anticipo_cop: Number(project.ac_anticipo_transito) || 0,
    ac_anticipo_transito: Number(project.ac_anticipo_transito) || 0,
    pct_planificado: Number(project.pct_planificado) || 0,
    pct_fisico_real: Number(project.pct_fisico_real) || 0,
    mes_corte: project.mes_corte,
    updatedBy: actorUid,
    updatedAt: serverTimestamp(),
  };
  if (isCreate) {
    docData.createdAt = serverTimestamp();
  } else {
    delete docData.createdAt;
  }
  return docData;
}

function projectFromFirestore(id: string, data: Record<string, unknown>): Project {
  const base = { ...data } as unknown as Project;
  return {
    ...base,
    id: String(data.id ?? id),
    codigo_bpin: String(data.codigo_bpin ?? ''),
    nombre_proyecto: String(data.nombre_proyecto ?? ''),
    entidad_ejecutora: String(data.entidad_ejecutora ?? ''),
    etapa: (data.etapa ?? data.stage ?? 'FORMULACION') as Project['etapa'],
    bac_cop: Number(data.bac_cop ?? 0),
    ac_devengado_obra: Number(data.ac_devengado_obra ?? data.ac_devengado_cop ?? 0),
    ac_anticipo_transito: Number(data.ac_anticipo_transito ?? data.ac_anticipo_cop ?? 0),
    pct_planificado: Number(data.pct_planificado ?? 0),
    pct_fisico_real: Number(data.pct_fisico_real ?? 0),
    mes_corte: String(data.mes_corte ?? ''),
    contracts: [],
    contract_additions: [],
  };
}

function contractToFirestore(
  contract: ContractRecord,
  actorUid: string,
  isCreate: boolean,
): Record<string, unknown> {
  const docData: Record<string, unknown> = stripUndefined({
    id: contract.id,
    projectId: contract.project_id,
    numero_contrato: contract.numero_contrato,
    contratista: contract.contratista,
    objeto: contract.objeto,
    anio_suscripcion: Number(contract.anio_suscripcion),
    fecha_suscripcion: contract.fecha_suscripcion,
    valor_inicial_cop: Number(contract.valor_inicial_cop) || 0,
    valor_inicial_smmlv: contract.valor_inicial_smmlv,
    anticipo_solicitado_cop: Number(contract.anticipo_solicitado_cop) || 0,
    anticipo_amortizado_cop: Number(contract.anticipo_amortizado_cop ?? 0),
    rce_vigente: true,
    estado: toFirestoreContractEstado(contract.estado),
    secop_url_ref: contract.secop_url_ref,
    updatedAt: serverTimestamp(),
  });
  if (isCreate) {
    docData.createdBy = actorUid;
    docData.createdAt = serverTimestamp();
  }
  return docData;
}

function contractFromFirestore(id: string, data: Record<string, unknown>): ContractRecord {
  return {
    id: String(data.id ?? id),
    project_id: String(data.projectId ?? data.project_id ?? ''),
    numero_contrato: String(data.numero_contrato ?? ''),
    contratista: String(data.contratista ?? ''),
    objeto: String(data.objeto ?? ''),
    anio_suscripcion: Number(data.anio_suscripcion ?? new Date().getFullYear()),
    fecha_suscripcion: String(data.fecha_suscripcion ?? ''),
    valor_inicial_cop: Number(data.valor_inicial_cop ?? 0),
    valor_inicial_smmlv: data.valor_inicial_smmlv != null ? Number(data.valor_inicial_smmlv) : undefined,
    anticipo_solicitado_cop: Number(data.anticipo_solicitado_cop ?? 0),
    anticipo_amortizado_cop: Number(data.anticipo_amortizado_cop ?? 0),
    estado: fromFirestoreContractEstado(data.estado),
    secop_url_ref: typeof data.secop_url_ref === 'string' ? data.secop_url_ref : undefined,
  };
}

function additionToFirestore(
  addition: ContractAdditionRecord,
  smmlvAplicado: number,
  actorUid: string,
): Record<string, unknown> {
  const valorSmmlv =
    addition.valor_adicion_smmlv != null
      ? Number(addition.valor_adicion_smmlv)
      : smmlvAplicado > 0
        ? Number((addition.valor_adicion_cop / smmlvAplicado).toFixed(4))
        : 0;
  return stripUndefined({
    id: addition.id,
    contractId: addition.contract_id,
    projectId: addition.project_id,
    numero_adicion: addition.numero_otrosi,
    fecha_suscripcion: addition.fecha_suscripcion,
    anio_suscripcion: Number(addition.anio_suscripcion),
    valor_cop: Number(addition.valor_adicion_cop) || 0,
    smmlv_aplicado: Number(smmlvAplicado) || 1,
    valor_smmlv: valorSmmlv,
    justificacion: addition.justificacion,
    decreto_incorporacion_ref: addition.decreto_incorporacion_ref,
    createdBy: actorUid,
    createdAt: serverTimestamp(),
  });
}

function additionFromFirestore(id: string, data: Record<string, unknown>): ContractAdditionRecord {
  return {
    id: String(data.id ?? id),
    project_id: String(data.projectId ?? data.project_id ?? ''),
    contract_id: String(data.contractId ?? data.contract_id ?? ''),
    numero_otrosi: String(data.numero_adicion ?? data.numero_otrosi ?? ''),
    anio_suscripcion: Number(data.anio_suscripcion ?? new Date().getFullYear()),
    fecha_suscripcion: String(data.fecha_suscripcion ?? ''),
    valor_adicion_cop: Number(data.valor_cop ?? data.valor_adicion_cop ?? 0),
    valor_adicion_smmlv:
      data.valor_smmlv != null
        ? Number(data.valor_smmlv)
        : data.valor_adicion_smmlv != null
          ? Number(data.valor_adicion_smmlv)
          : undefined,
    justificacion: String(data.justificacion ?? ''),
    decreto_incorporacion_ref:
      typeof data.decreto_incorporacion_ref === 'string' ? data.decreto_incorporacion_ref : undefined,
  };
}

function systemConfigToFirestore(config: SystemConfig, actorUid: string): Record<string, unknown> {
  return stripUndefined({
    ...config,
    strict_mode: Boolean(config.strict_mode),
    tcpi_verde_max: Number(config.umbrales.tcpi_verde_max),
    tcpi_amarillo_max: Number(config.umbrales.tcpi_amarillo_max),
    dias_corte_ssec: 15,
    tipo_dias_ssec: config.tipo_dia_corte_mensual,
    umbral_pac_pct: Number(config.topes.pac_alerta_pct),
    normative_version: config.version,
    updatedBy: actorUid,
    updatedAt: serverTimestamp(),
  });
}

function systemConfigFromFirestore(data: Record<string, unknown>): SystemConfig {
  const mergedThresholds = {
    ...DEFAULT_SYSTEM_CONFIG.umbrales,
    ...((data.umbrales as Record<string, unknown> | undefined) ?? {}),
  };
  if (typeof data.tcpi_verde_max === 'number') mergedThresholds.tcpi_verde_max = data.tcpi_verde_max;
  if (typeof data.tcpi_amarillo_max === 'number') mergedThresholds.tcpi_amarillo_max = data.tcpi_amarillo_max;

  const mergedTopes = {
    ...DEFAULT_SYSTEM_CONFIG.topes,
    ...((data.topes as Record<string, unknown> | undefined) ?? {}),
  };
  if (typeof data.umbral_pac_pct === 'number') mergedTopes.pac_alerta_pct = data.umbral_pac_pct;

  return {
    version: String(data.version ?? data.normative_version ?? DEFAULT_SYSTEM_CONFIG.version),
    fecha_corte_normativo: String(
      data.fecha_corte_normativo ?? DEFAULT_SYSTEM_CONFIG.fecha_corte_normativo,
    ),
    fecha_referencia_sistema: String(
      data.fecha_referencia_sistema ?? DEFAULT_SYSTEM_CONFIG.fecha_referencia_sistema,
    ),
    tipo_dia_corte_mensual:
      (data.tipo_dia_corte_mensual ?? data.tipo_dias_ssec) === 'HABIL' ? 'HABIL' : 'CALENDARIO',
    strict_mode: Boolean(data.strict_mode ?? DEFAULT_SYSTEM_CONFIG.strict_mode),
    csv_delimitador: data.csv_delimitador === ',' ? ',' : ';',
    smmlv_cop: Number(data.smmlv_cop ?? DEFAULT_SYSTEM_CONFIG.smmlv_cop),
    umbrales: mergedThresholds,
    topes: mergedTopes,
  };
}

// =========================================================================
// IDEMPOTENT BOOTSTRAP SEEDING
// =========================================================================

export async function ensureBootstrapSeed(profile: UserProfile): Promise<boolean> {
  if (!isBootstrapAdminEmail(profile.email) && profile.role !== 'ORDENADOR_GASTO') {
    return false;
  }

  const bootstrapRef = doc(db, 'meta', 'bootstrap');
  try {
    const snap = await getDoc(bootstrapRef);
    if (snap.exists()) {
      return false;
    }

    // Only bootstrap admin can write meta/bootstrap, smmlv_vigencias, normative_versions
    if (!isBootstrapAdminEmail(profile.email)) {
      return false;
    }

    const batch = writeBatch(db);

    // 1. System config
    batch.set(
      doc(db, 'system_config', 'active'),
      systemConfigToFirestore(DEFAULT_SYSTEM_CONFIG, profile.uid),
    );

    // 2. SMMLV vigencias
    for (const v of SEED_SMMLV_VIGENCIAS) {
      batch.set(doc(db, 'smmlv_vigencias', String(v.year)), {
        year: v.year,
        valor_cop: v.valor_cop,
        decreto_referencia: v.decreto_referencia,
        vigente: v.vigente,
        updatedBy: profile.uid,
        updatedAt: serverTimestamp(),
      });
    }

    // 3. Normative versions
    for (const nv of SEED_NORMATIVE_VERSIONS) {
      batch.set(doc(db, 'normative_versions', sanitizeDocId(nv.id, 'norm')), stripUndefined({
        ...nv,
        updatedAt: serverTimestamp(),
      }));
    }

    // 4. Projects
    for (const p of SEED_PROJECTS) {
      batch.set(doc(db, 'projects', sanitizeDocId(p.id, 'proj')), projectToFirestore(p, profile.uid, true));
    }

    // 5. Contracts
    for (const c of SEED_CONTRACTS) {
      batch.set(doc(db, 'contracts', sanitizeDocId(c.id, 'ctr')), contractToFirestore(c, profile.uid, true));
    }

    // 6. Contract additions
    for (const a of SEED_CONTRACT_ADDITIONS) {
      const smmlvYear =
        SEED_SMMLV_VIGENCIAS.find((v) => v.year === a.anio_suscripcion)?.valor_cop ??
        DEFAULT_SYSTEM_CONFIG.smmlv_cop;
      batch.set(
        doc(db, 'contract_additions', sanitizeDocId(a.id, 'add')),
        additionToFirestore(a, smmlvYear, profile.uid),
      );
    }

    // 7. Seeded audit_log with valid SHA-256 hash chain
    let prevHash = 'GENESIS';
    for (const entry of SEED_AUDIT_LOG) {
      const id = sanitizeDocId(entry.id, 'aud');
      const summary = `${entry.accion} — ${entry.detalle}`.slice(0, 1500);
      const entryHash = await computeAuditEntryHash({
        id,
        timestamp: entry.timestamp,
        actorUid: profile.uid,
        actorEmail: profile.email,
        actorRole: entry.rol,
        action: entry.accion,
        entityType: entry.proyecto_id ? 'project' : 'system',
        entityId: entry.proyecto_id ?? 'system',
        summary,
        resultado: entry.resultado,
        prev_hash: prevHash,
      });

      batch.set(
        doc(db, 'audit_log', id),
        stripUndefined({
          id,
          timestamp: entry.timestamp,
          actorUid: profile.uid,
          actorEmail: profile.email,
          actorRole: entry.rol,
          action: entry.accion,
          entityType: entry.proyecto_id ? 'project' : 'system',
          entityId: entry.proyecto_id ?? 'system',
          summary,
          // Extended fields for UI compatibility
          rol: entry.rol,
          usuario: entry.usuario,
          proyecto_id: entry.proyecto_id,
          codigo_bpin: entry.codigo_bpin,
          accion: entry.accion,
          resultado: entry.resultado,
          detalle: entry.detalle,
          cita_legal: entry.cita_legal,
          prev_hash: prevHash,
          entry_hash: entryHash,
          createdAt: serverTimestamp(),
        }),
      );
      prevHash = entryHash;
    }

    // 8. Bootstrap marker (immutable)
    batch.set(bootstrapRef, {
      seeded: true,
      version: BOOTSTRAP_VERSION,
      seededBy: profile.uid,
      seededAt: serverTimestamp(),
    });

    await batch.commit();
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'meta/bootstrap');
    throw err;
  }
}

// =========================================================================
// HYDRATION & READS
// =========================================================================

export interface WorkspaceSnapshot {
  projects: Project[];
  contracts: ContractRecord[];
  contractAdditions: ContractAdditionRecord[];
  config: SystemConfig;
  smmlvVigencias: SmmlvVigencia[];
  normativeVersions: NormativeVersion[];
  auditLog: AuditLogEntry[];
}

export async function loadWorkspaceSnapshot(): Promise<WorkspaceSnapshot> {
  const [
    projSnap,
    ctrSnap,
    addSnap,
    cfgSnap,
    smmlvSnap,
    normSnap,
    auditSnap,
  ] = await Promise.all([
    getDocs(collection(db, 'projects')).catch((err) => {
      handleFirestoreError(err, OperationType.LIST, 'projects');
      throw err;
    }),
    getDocs(collection(db, 'contracts')).catch((err) => {
      handleFirestoreError(err, OperationType.LIST, 'contracts');
      throw err;
    }),
    getDocs(collection(db, 'contract_additions')).catch((err) => {
      handleFirestoreError(err, OperationType.LIST, 'contract_additions');
      throw err;
    }),
    getDoc(doc(db, 'system_config', 'active')).catch((err) => {
      handleFirestoreError(err, OperationType.GET, 'system_config/active');
      throw err;
    }),
    getDocs(collection(db, 'smmlv_vigencias')).catch((err) => {
      handleFirestoreError(err, OperationType.LIST, 'smmlv_vigencias');
      throw err;
    }),
    getDocs(collection(db, 'normative_versions')).catch((err) => {
      handleFirestoreError(err, OperationType.LIST, 'normative_versions');
      throw err;
    }),
    getDocs(query(collection(db, 'audit_log'), orderBy('timestamp', 'asc'))).catch((err) => {
      console.warn('No se pudo leer audit_log (posible restricción de rol):', err);
      return null;
    }),
  ]);

  const contracts = ctrSnap.docs.map((d) =>
    contractFromFirestore(d.id, d.data() as Record<string, unknown>),
  );
  const contractAdditions = addSnap.docs.map((d) =>
    additionFromFirestore(d.id, d.data() as Record<string, unknown>),
  );

  const projects = projSnap.docs
    .map((d) => projectFromFirestore(d.id, d.data() as Record<string, unknown>))
    .map((p) => ({
      ...p,
      contracts: contracts.filter((c) => c.project_id === p.id),
      contract_additions: contractAdditions.filter((a) => a.project_id === p.id),
    }))
    .sort((a, b) => a.codigo_bpin.localeCompare(b.codigo_bpin));

  const smmlvVigencias: SmmlvVigencia[] = smmlvSnap.docs
    .map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        year: Number(data.year ?? d.id),
        valor_cop: Number(data.valor_cop ?? 0),
        decreto_referencia: String(data.decreto_referencia ?? ''),
        vigente: Boolean(data.vigente),
      };
    })
    .sort((a, b) => b.year - a.year);

  const normativeVersions: NormativeVersion[] = normSnap.docs
    .map((d) => d.data() as unknown as NormativeVersion)
    .sort((a, b) => b.fecha_corte.localeCompare(a.fecha_corte));

  const auditLog: AuditLogEntry[] = auditSnap
    ? auditSnap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: String(data.id ?? d.id),
          timestamp: String(data.timestamp ?? ''),
          rol: (data.rol ?? data.actorRole ?? 'AUDITOR_EXTERNO') as Role,
          usuario: String(data.usuario ?? data.actorEmail ?? 'sistema'),
          actorUid: typeof data.actorUid === 'string' ? data.actorUid : undefined,
          actorEmail: typeof data.actorEmail === 'string' ? data.actorEmail : undefined,
          proyecto_id: typeof data.proyecto_id === 'string' ? data.proyecto_id : undefined,
          codigo_bpin: typeof data.codigo_bpin === 'string' ? data.codigo_bpin : undefined,
          accion: String(data.accion ?? data.action ?? ''),
          resultado: data.resultado === 'BLOQUEADO' ? 'BLOQUEADO' : 'PERMITIDO',
          detalle: String(data.detalle ?? data.summary ?? ''),
          cita_legal: typeof data.cita_legal === 'string' ? data.cita_legal : undefined,
          prev_hash: typeof data.prev_hash === 'string' ? data.prev_hash : undefined,
          entry_hash: typeof data.entry_hash === 'string' ? data.entry_hash : undefined,
        };
      })
    : [];

  const config = cfgSnap.exists()
    ? systemConfigFromFirestore(cfgSnap.data() as Record<string, unknown>)
    : DEFAULT_SYSTEM_CONFIG;

  return {
    projects,
    contracts,
    contractAdditions,
    config,
    smmlvVigencias: smmlvVigencias.length > 0 ? smmlvVigencias : SEED_SMMLV_VIGENCIAS,
    normativeVersions: normativeVersions.length > 0 ? normativeVersions : SEED_NORMATIVE_VERSIONS,
    auditLog,
  };
}

// =========================================================================
// WRITES: Projects, Contracts, Additions, Config, SMMLV, Normative
// =========================================================================

export async function saveProject(project: Project, isCreate = false): Promise<void> {
  const actorUid = auth.currentUser?.uid ?? '';
  if (!actorUid) throw new Error('Sesión autenticada requerida.');
  const id = sanitizeDocId(project.id, 'proj');
  const ref = doc(db, 'projects', id);
  try {
    const payload = projectToFirestore({ ...project, id }, actorUid, isCreate);
    if (isCreate) {
      await setDoc(ref, payload);
    } else {
      await setDoc(ref, payload, { merge: true });
    }
  } catch (err) {
    handleFirestoreError(err, isCreate ? OperationType.CREATE : OperationType.UPDATE, `projects/${id}`);
    throw err;
  }
}

export async function removeProject(projectId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'projects', projectId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `projects/${projectId}`);
    throw err;
  }
}

export async function saveContract(contract: ContractRecord, isCreate = false): Promise<void> {
  const actorUid = auth.currentUser?.uid ?? '';
  if (!actorUid) throw new Error('Sesión autenticada requerida.');
  const id = sanitizeDocId(contract.id, 'ctr');
  const ref = doc(db, 'contracts', id);
  try {
    const payload = contractToFirestore({ ...contract, id }, actorUid, isCreate);
    if (isCreate) {
      await setDoc(ref, payload);
    } else {
      await updateDoc(ref, payload);
    }
  } catch (err) {
    handleFirestoreError(err, isCreate ? OperationType.CREATE : OperationType.UPDATE, `contracts/${id}`);
    throw err;
  }
}

export async function createContractAddition(
  addition: ContractAdditionRecord,
  smmlvVigencias: SmmlvVigencia[],
  fallbackSmmlv: number,
): Promise<void> {
  const actorUid = auth.currentUser?.uid ?? '';
  if (!actorUid) throw new Error('Sesión autenticada requerida.');
  const id = sanitizeDocId(addition.id, 'add');
  const smmlvAplicado =
    smmlvVigencias.find((v) => v.year === addition.anio_suscripcion)?.valor_cop ?? fallbackSmmlv;
  try {
    await setDoc(
      doc(db, 'contract_additions', id),
      additionToFirestore({ ...addition, id }, smmlvAplicado, actorUid),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `contract_additions/${id}`);
    throw err;
  }
}

export async function saveSystemConfig(config: SystemConfig): Promise<void> {
  const actorUid = auth.currentUser?.uid ?? '';
  if (!actorUid) throw new Error('Sesión autenticada requerida.');
  try {
    await setDoc(
      doc(db, 'system_config', 'active'),
      systemConfigToFirestore(config, actorUid),
      { merge: true },
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'system_config/active');
    throw err;
  }
}

export async function upsertSmmlvVigencia(vigencia: SmmlvVigencia): Promise<void> {
  const actorUid = auth.currentUser?.uid ?? '';
  if (!actorUid) throw new Error('Sesión autenticada requerida.');
  const yearId = String(vigencia.year);
  try {
    await setDoc(doc(db, 'smmlv_vigencias', yearId), {
      year: Number(vigencia.year),
      valor_cop: Number(vigencia.valor_cop),
      decreto_referencia: vigencia.decreto_referencia.trim(),
      vigente: Boolean(vigencia.vigente),
      updatedBy: actorUid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `smmlv_vigencias/${yearId}`);
    throw err;
  }
}

export async function upsertNormativeVersion(nv: NormativeVersion): Promise<void> {
  const id = sanitizeDocId(nv.id, 'norm');
  try {
    await setDoc(
      doc(db, 'normative_versions', id),
      stripUndefined({
        ...nv,
        id,
        updatedAt: serverTimestamp(),
      }),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `normative_versions/${id}`);
    throw err;
  }
}

export async function batchUpsertProjects(
  projects: Project[],
  existingIds: Set<string>,
): Promise<void> {
  const actorUid = auth.currentUser?.uid ?? '';
  if (!actorUid) throw new Error('Sesión autenticada requerida.');
  const batch = writeBatch(db);
  for (const p of projects) {
    const id = sanitizeDocId(p.id, 'proj');
    const isCreate = !existingIds.has(id);
    const docRef = doc(db, 'projects', id);
    const payload = projectToFirestore({ ...p, id }, actorUid, isCreate);
    if (isCreate) {
      batch.set(docRef, payload);
    } else {
      batch.set(docRef, payload, { merge: true });
    }
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'projects/batch');
    throw err;
  }
}

// =========================================================================
// IMMUTABLE HASH-CHAINED AUDIT LOG
// =========================================================================

export async function appendAuditEntry(
  input: {
    actor: UserProfile;
    accion: string;
    resultado: 'PERMITIDO' | 'BLOQUEADO';
    detalle: string;
    proyecto_id?: string;
    codigo_bpin?: string;
    cita_legal?: string;
    entityType?: string;
    entityId?: string;
  },
  existingLog?: AuditLogEntry[],
): Promise<AuditLogEntry> {
  const id = sanitizeDocId(`aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, 'aud');
  const timestamp = new Date().toISOString();

  let prevHash = 'GENESIS';
  if (existingLog && existingLog.length > 0) {
    const last = existingLog[existingLog.length - 1];
    if (last.entry_hash && /^[a-f0-9]{64}$/.test(last.entry_hash)) {
      prevHash = last.entry_hash;
    }
  } else {
    try {
      const snap = await getDocs(query(collection(db, 'audit_log'), orderBy('timestamp', 'asc')));
      if (!snap.empty) {
        const lastData = snap.docs[snap.docs.length - 1].data() as Record<string, unknown>;
        if (typeof lastData.entry_hash === 'string' && /^[a-f0-9]{64}$/.test(lastData.entry_hash)) {
          prevHash = lastData.entry_hash;
        }
      }
    } catch {
      prevHash = 'GENESIS';
    }
  }

  const entityType = input.entityType ?? (input.proyecto_id ? 'project' : 'system');
  const entityId = input.entityId ?? input.proyecto_id ?? 'system';
  const summary = `${input.accion} — ${input.detalle}`.slice(0, 1500);

  const entryHash = await computeAuditEntryHash({
    id,
    timestamp,
    actorUid: input.actor.uid,
    actorEmail: input.actor.email,
    actorRole: input.actor.role,
    action: input.accion,
    entityType,
    entityId,
    summary,
    resultado: input.resultado,
    prev_hash: prevHash,
  });

  const payload = stripUndefined({
    id,
    timestamp,
    actorUid: input.actor.uid,
    actorEmail: input.actor.email,
    actorRole: input.actor.role,
    action: input.accion,
    entityType,
    entityId,
    summary,
    rol: input.actor.role,
    usuario: input.actor.displayName || input.actor.email,
    proyecto_id: input.proyecto_id,
    codigo_bpin: input.codigo_bpin,
    accion: input.accion,
    resultado: input.resultado,
    detalle: input.detalle,
    cita_legal: input.cita_legal,
    prev_hash: prevHash,
    entry_hash: entryHash,
    createdAt: serverTimestamp(),
  });

  try {
    await setDoc(doc(db, 'audit_log', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `audit_log/${id}`);
    throw err;
  }

  return {
    id,
    timestamp,
    rol: input.actor.role,
    usuario: input.actor.displayName || input.actor.email,
    actorUid: input.actor.uid,
    actorEmail: input.actor.email,
    proyecto_id: input.proyecto_id,
    codigo_bpin: input.codigo_bpin,
    accion: input.accion,
    resultado: input.resultado,
    detalle: input.detalle,
    cita_legal: input.cita_legal,
    prev_hash: prevHash,
    entry_hash: entryHash,
  };
}

export interface AuditChainVerification {
  valid: boolean;
  checkedCount: number;
  brokenAtId?: string;
  reason?: string;
}

export async function verifyAuditChain(entries: AuditLogEntry[]): Promise<AuditChainVerification> {
  if (entries.length === 0) {
    return { valid: true, checkedCount: 0 };
  }

  const ordered = [...entries].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  let expectedPrev = 'GENESIS';

  for (const entry of ordered) {
    if (!entry.entry_hash || !entry.prev_hash) {
      return {
        valid: false,
        checkedCount: ordered.length,
        brokenAtId: entry.id,
        reason: `Entrada ${entry.id} sin campos hash (prev_hash/entry_hash).`,
      };
    }

    if (entry.prev_hash !== expectedPrev) {
      return {
        valid: false,
        checkedCount: ordered.length,
        brokenAtId: entry.id,
        reason: `Ruptura de cadena en ${entry.id}: prev_hash no coincide con entry_hash anterior.`,
      };
    }

    const summary = `${entry.accion} — ${entry.detalle}`.slice(0, 1500);
    const computed = await computeAuditEntryHash({
      id: entry.id,
      timestamp: entry.timestamp,
      actorUid: entry.actorUid ?? '',
      actorEmail: entry.actorEmail ?? '',
      actorRole: entry.rol,
      action: entry.accion,
      entityType: entry.proyecto_id ? 'project' : 'system',
      entityId: entry.proyecto_id ?? 'system',
      summary,
      resultado: entry.resultado,
      prev_hash: entry.prev_hash,
    });

    if (computed !== entry.entry_hash) {
      return {
        valid: false,
        checkedCount: ordered.length,
        brokenAtId: entry.id,
        reason: `Hash alterado en ${entry.id}: el contenido no coincide con el digest SHA-256 registrado.`,
      };
    }

    expectedPrev = entry.entry_hash;
  }

  return { valid: true, checkedCount: ordered.length };
}
