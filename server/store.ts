import fs from 'node:fs';
import path from 'node:path';
import type { AppState, AuditLogEntry } from '../src/shared/types.ts';
import { DEFAULT_SYSTEM_CONFIG, SEED_AUDIT_LOG, SEED_PROJECTS } from '../src/shared/seed.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'sgr-store.json');

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function assertSafePath(target: string): void {
  const resolved = path.resolve(target);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Acceso fuera del directorio de datos no permitido.');
  }
}

export function createSeedState(): AppState {
  return {
    config: structuredClone(DEFAULT_SYSTEM_CONFIG),
    projects: structuredClone(SEED_PROJECTS),
    auditLog: structuredClone(SEED_AUDIT_LOG),
  };
}

export function saveState(state: AppState): void {
  ensureDataDir();
  assertSafePath(STORE_PATH);
  const tmpPath = path.resolve(DATA_DIR, `sgr-store.${process.pid}.${Date.now()}.tmp`);
  assertSafePath(tmpPath);
  const serialized = JSON.stringify(state, null, 2);
  fs.writeFileSync(tmpPath, serialized, { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, STORE_PATH);
}

export function loadState(): AppState {
  ensureDataDir();
  assertSafePath(STORE_PATH);
  if (!fs.existsSync(STORE_PATH)) {
    const seed = createSeedState();
    saveState(seed);
    return seed;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AppState>;
    if (!parsed || !parsed.config || !Array.isArray(parsed.projects) || !Array.isArray(parsed.auditLog)) {
      const seed = createSeedState();
      saveState(seed);
      return seed;
    }
    return {
      config: parsed.config,
      projects: parsed.projects,
      auditLog: parsed.auditLog,
    };
  } catch {
    const seed = createSeedState();
    saveState(seed);
    return seed;
  }
}

export function resetState(): AppState {
  const seed = createSeedState();
  saveState(seed);
  return seed;
}

export function appendAudit(
  state: AppState,
  entry: Omit<AuditLogEntry, 'id' | 'timestamp'>,
): AuditLogEntry {
  const record: AuditLogEntry = {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  };
  state.auditLog = [record, ...state.auditLog];
  return record;
}
