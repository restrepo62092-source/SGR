import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { initializeApp, getApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { createServer as createViteServer } from 'vite';
import {
  exportToCsv,
  exportToXlsxBuffer,
  parseImportCsvOrXlsx,
  reconcileImportRows,
} from './src/shared/csvSchema.ts';
import {
  validateStateTransition,
} from './src/shared/evm.ts';
import {
  DEFAULT_SYSTEM_CONFIG,
  SEED_SMMLV_VIGENCIAS,
} from './src/shared/seed.ts';
import type {
  Project,
  ProjectStage,
  RagCitation,
  RagSearchResult,
  Role,
  SmmlvVigencia,
  SystemConfig,
} from './src/shared/types.ts';
import {
  LOCAL_CORPUS_DISCLAIMER,
  NORMATIVE_CUTOFF_DATE,
  runNormativeAssistant,
} from './server/gemini.ts';
import {
  getRagStatus,
  indexNormativeCorpus,
  searchRag,
} from './server/rag.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BOOTSTRAP_ADMIN_EMAIL = 'restrepo62092@gmail.com';
const VALID_ROLES: Role[] = [
  'SUPERVISOR',
  'INTERVENTOR',
  'APOYO_SUPERVISION',
  'ORDENADOR_GASTO',
  'AUDITOR_EXTERNO',
];

function loadFirebaseConfig(): { projectId: string; firestoreDatabaseId: string } {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as {
      projectId: string;
      firestoreDatabaseId?: string;
    };
    return {
      projectId: raw.projectId,
      firestoreDatabaseId: raw.firestoreDatabaseId || '(default)',
    };
  }
  return {
    projectId: process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || '',
    firestoreDatabaseId:
      process.env.FIREBASE_DATABASE_ID || process.env.VITE_FIREBASE_DATABASE_ID || '(default)',
  };
}

const fbConfig = loadFirebaseConfig();

// Initialize Firebase Admin for ID token verification only (Starter Tier compliant: no Admin Firestore / getUser / checkRevoked).
const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: fbConfig.projectId });
const adminAuth = getAuth(adminApp);

interface AuthenticatedCaller {
  uid: string;
  email: string;
  emailVerified: boolean;
  role: Role;
  active: boolean;
  idToken: string;
}

declare global {
  namespace Express {
    interface Request {
      caller?: AuthenticatedCaller;
    }
  }
}

async function resolveRoleFromFirestoreRest(
  uid: string,
  email: string,
  idToken: string,
): Promise<{ role: Role; active: boolean }> {
  const isBootstrap = email.trim().toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;
  const dbId = encodeURIComponent(fbConfig.firestoreDatabaseId);
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(fbConfig.projectId)}/databases/${dbId}/documents/users/${encodeURIComponent(uid)}`;

  try {
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (resp.ok) {
      const docJson = (await resp.json()) as {
        fields?: {
          role?: { stringValue?: string };
          active?: { booleanValue?: boolean };
        };
      };
      const rawRole = docJson.fields?.role?.stringValue as Role | undefined;
      const active = docJson.fields?.active?.booleanValue !== false;
      if (rawRole && VALID_ROLES.includes(rawRole)) {
        return { role: rawRole, active };
      }
    }
  } catch (err) {
    console.warn('No se pudo consultar perfil RBAC en Firestore REST:', err);
  }

  if (isBootstrap) {
    return { role: 'ORDENADOR_GASTO', active: true };
  }

  return { role: 'AUDITOR_EXTERNO', active: true };
}

async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  // Explicitly refuse to trust spoofable role/user headers.
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'Autenticación requerida. Envíe Authorization: Bearer <Firebase ID Token>.',
    });
    return;
  }

  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken) {
    res.status(401).json({ error: 'Token Bearer vacío.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    if (!decoded.email || decoded.email_verified !== true) {
      res.status(403).json({
        error: 'La cuenta debe tener correo electrónico verificado para operar en SGR-Control Pro.',
      });
      return;
    }

    const { role, active } = await resolveRoleFromFirestoreRest(
      decoded.uid,
      decoded.email,
      idToken,
    );

    if (!active) {
      res.status(403).json({
        error: 'La cuenta institucional se encuentra inactiva. Contacte al administrador.',
      });
      return;
    }

    req.caller = {
      uid: decoded.uid,
      email: decoded.email,
      emailVerified: true,
      role,
      active,
      idToken,
    };
    next();
  } catch (err) {
    console.warn('Fallo verificación de token Firebase:', err instanceof Error ? err.message : err);
    res.status(401).json({ error: 'Token de sesión inválido o expirado.' });
  }
}

function requireRoles(allowed: Role[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.caller) {
      res.status(401).json({ error: 'No autenticado.' });
      return;
    }
    if (!allowed.includes(req.caller.role)) {
      res.status(403).json({
        error: `Acceso denegado. Se requiere uno de los roles: ${allowed.join(', ')}.`,
      });
      return;
    }
    next();
  };
}

function mapRagToSharedResult(
  query: string,
  ragResult: Awaited<ReturnType<typeof searchRag>>,
): RagSearchResult {
  const citations: RagCitation[] = ragResult.citations.map((c) => ({
    chunk_id: c.chunkId,
    doc: c.doc,
    article: c.article ?? 'Referencia general',
    page: c.page,
    verbatim_quote: c.verbatim_quote,
    score: c.score,
    version: ragResult.normativeVersion,
    cutoff_date: NORMATIVE_CUTOFF_DATE,
    pending_2025: c.pending_2025,
    is_draft_warning: c.is_draft_warning,
  }));

  return {
    mode: ragResult.retrievalMode,
    query,
    version: ragResult.normativeVersion,
    cutoff_date: NORMATIVE_CUTOFF_DATE,
    total_chunks: ragResult.indexedChunks,
    citations,
    disclaimer: LOCAL_CORPUS_DISCLAIMER,
  };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '5mb' }));

  // Basic security headers (no wildcard CORS for authenticated API)
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Public health check (no secrets or PII)
  app.get('/api/health', (_req, res) => {
    const rag = getRagStatus();
    res.json({
      status: 'ok',
      service: 'SGR-Control Pro API',
      authMode: 'FIREBASE_ID_TOKEN',
      persistence: 'FIRESTORE',
      ragReady: rag.ready,
      normativeCutoff: NORMATIVE_CUTOFF_DATE,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  // Authenticated RAG status
  app.get('/api/rag/status', requireAuth, (_req, res) => {
    const status = getRagStatus();
    res.json({
      ...status,
      cutoff_date: NORMATIVE_CUTOFF_DATE,
      disclaimer: LOCAL_CORPUS_DISCLAIMER,
    });
  });

  // Re-index local normative corpus (ORDENADOR_GASTO only)
  app.post(
    '/api/rag/reindex',
    requireAuth,
    requireRoles(['ORDENADOR_GASTO']),
    async (req, res) => {
      try {
        const body = (req.body ?? {}) as { force?: boolean; normativeVersion?: string };
        const result = await indexNormativeCorpus({
          force: body.force !== false,
          normativeVersion:
            typeof body.normativeVersion === 'string' && body.normativeVersion.trim()
              ? body.normativeVersion.trim().slice(0, 60)
              : undefined,
        });
        res.json({
          ...result,
          cutoff_date: NORMATIVE_CUTOFF_DATE,
          disclaimer: LOCAL_CORPUS_DISCLAIMER,
        });
      } catch (err) {
        console.error('Error reindexando corpus RAG:', err);
        res.status(500).json({ error: 'No fue posible reindexar el corpus normativo.' });
      }
    },
  );

  // Local RAG search
  app.post('/api/rag/search', requireAuth, async (req, res) => {
    try {
      const body = (req.body ?? {}) as { query?: string; topK?: number };
      const q = typeof body.query === 'string' ? body.query.trim() : '';
      if (!q) {
        res.status(400).json({ error: 'Debe proporcionar el parámetro query.' });
        return;
      }
      const topK = Math.min(Math.max(Number(body.topK ?? 6) || 6, 1), 12);
      const rawResult = await searchRag(q, topK);
      res.json(mapRagToSharedResult(q, rawResult));
    } catch (err) {
      console.error('Error en búsqueda RAG:', err);
      res.status(500).json({ error: 'Error ejecutando la consulta en el corpus normativo.' });
    }
  });

  // Grounded Normative Assistant (Gemini + local RAG)
  app.post('/api/assistant', requireAuth, async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        question?: string;
        projectSnapshot?: Record<string, unknown> | null;
        strictMode?: boolean;
      };
      const question = typeof body.question === 'string' ? body.question.trim() : '';
      if (!question || question.length > 2000) {
        res.status(400).json({ error: 'La pregunta debe tener entre 1 y 2000 caracteres.' });
        return;
      }

      const result = await runNormativeAssistant({
        question,
        role: req.caller!.role,
        projectSnapshot: body.projectSnapshot ?? null,
        strictMode: Boolean(body.strictMode),
      });
      res.json(result);
    } catch (err) {
      const status = (err as Error & { status?: number }).status ?? 500;
      const message =
        err instanceof Error ? err.message : 'Error interno en el asistente normativo.';
      res.status(status).json({ error: message });
    }
  });

  // Server-side hard gate transition validator
  app.post('/api/transitions/validate', requireAuth, (req, res) => {
    const body = (req.body ?? {}) as {
      project?: Project;
      targetStage?: ProjectStage;
      config?: SystemConfig;
      smmlvVigencias?: SmmlvVigencia[];
    };
    if (!body.project || !body.targetStage) {
      res.status(400).json({ error: 'Se requieren project y targetStage.' });
      return;
    }

    const config = body.config ?? DEFAULT_SYSTEM_CONFIG;
    const smmlvVigencias = body.smmlvVigencias ?? SEED_SMMLV_VIGENCIAS;
    const result = validateStateTransition(body.project, body.targetStage, config, smmlvVigencias);

    res.json({
      ...result,
      validatedByRole: req.caller!.role,
      validatedAt: new Date().toISOString(),
    });
  });

  // Export SSEC/GESPROY fixed 22-column CSV or XLSX
  app.post('/api/export/ssec', requireAuth, (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        format?: 'csv' | 'xlsx';
        projects?: Project[];
        config?: SystemConfig;
        smmlvVigencias?: SmmlvVigencia[];
      };
      const format = body.format === 'xlsx' ? 'xlsx' : 'csv';
      const projects = Array.isArray(body.projects) ? body.projects : [];
      const config = body.config ?? DEFAULT_SYSTEM_CONFIG;
      const smmlvVigencias = body.smmlvVigencias ?? SEED_SMMLV_VIGENCIAS;

      if (format === 'xlsx') {
        const buffer = exportToXlsxBuffer(projects, config, smmlvVigencias);
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        );
        res.setHeader(
          'Content-Disposition',
          'attachment; filename="corte_mensual_ssec_gesproy.xlsx"',
        );
        res.send(buffer);
        return;
      }

      const csv = exportToCsv(projects, config, smmlvVigencias);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="corte_mensual_ssec_gesproy.csv"',
      );
      res.send(csv);
    } catch (err) {
      console.error('Error exportando SSEC:', err);
      res.status(500).json({ error: 'No fue posible generar el archivo de exportación SSEC.' });
    }
  });

  // Import & reconcile fixed 22-column CSV or XLSX (restricted roles)
  app.post(
    '/api/import/ssec',
    requireAuth,
    requireRoles(['ORDENADOR_GASTO', 'SUPERVISOR', 'APOYO_SUPERVISION']),
    (req, res) => {
      try {
        const body = (req.body ?? {}) as {
          format?: 'csv' | 'xlsx';
          text?: string;
          base64?: string;
          existingProjects?: Project[];
          config?: SystemConfig;
          smmlvVigencias?: SmmlvVigencia[];
        };

        const parsed =
          body.format === 'xlsx'
            ? parseImportCsvOrXlsx({ format: 'xlsx', base64: String(body.base64 ?? '') })
            : parseImportCsvOrXlsx({ format: 'csv', text: String(body.text ?? '') });

        const config = body.config ?? DEFAULT_SYSTEM_CONFIG;
        const smmlvVigencias = body.smmlvVigencias ?? SEED_SMMLV_VIGENCIAS;
        const existingProjects = Array.isArray(body.existingProjects) ? body.existingProjects : [];

        const reconciled = reconcileImportRows(
          parsed.rows,
          existingProjects,
          config,
          smmlvVigencias,
        );

        res.json({
          projects: reconciled.projects,
          report: {
            ...reconciled.report,
            warnings: [...parsed.warnings, ...reconciled.report.warnings],
            errors: [...parsed.errors, ...reconciled.report.errors],
          },
        });
      } catch (err) {
        console.error('Error importando SSEC:', err);
        res.status(400).json({
          error:
            err instanceof Error
              ? err.message
              : 'No fue posible procesar el archivo de importación.',
        });
      }
    },
  );

  // Unknown API route handler
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint API no encontrado.' });
  });

  // Frontend serving (Vite middleware in dev, static dist in prod)
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Warm up local RAG index asynchronously so the first query is fast
  indexNormativeCorpus({ force: false })
    .then((info) => {
      console.log(
        `[RAG] Índice local listo: ${info.indexedDocs} docs, ${info.indexedChunks} fragmentos (embeddings: ${info.embeddingAvailable}).`,
      );
    })
    .catch((err) => {
      console.warn('[RAG] Advertencia al inicializar índice local:', err);
    });

  const port = Number(process.env.PORT ?? 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`SGR-Control Pro activo en http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Error fatal iniciando servidor:', err);
  process.exit(1);
});
