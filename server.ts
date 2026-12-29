import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { createServer as createViteServer } from 'vite';
import type {
  ConceptoRecord,
  EnvironmentalChecklist,
  OrdenVerbalRecord,
  PaymentChecks,
  Project,
  ProjectStage,
  Role,
  SystemConfig,
} from './src/shared/types.ts';
import { evaluateCompliance, evaluateEvm } from './src/shared/evm.ts';
import {
  exportToCsv,
  exportToXlsxBuffer,
  parseImportCsvOrXlsx,
} from './src/shared/csvSchema.ts';
import { appendAudit, loadState, resetState, saveState } from './server/store.ts';
import { queryNormativeAssistant } from './server/gemini.ts';

const VALID_ROLES: readonly Role[] = [
  'SUPERVISOR',
  'INTERVENTOR',
  'APOYO_SUPERVISION',
  'ORDENADOR_GASTO',
];

const VALID_STAGES: readonly ProjectStage[] = [
  'FORMULACION',
  'VIABILIZACION',
  'APROBACION',
  'EJECUCION',
  'CIERRE',
  'LIBERADO_PARCIAL',
  'LIBERADO_TOTAL',
  'CERRADO_SIN_TERMINACION',
];

const ALLOWED_TRANSITIONS: Record<ProjectStage, ProjectStage[]> = {
  FORMULACION: ['VIABILIZACION'],
  VIABILIZACION: ['APROBACION', 'FORMULACION'],
  APROBACION: ['EJECUCION', 'LIBERADO_PARCIAL', 'LIBERADO_TOTAL'],
  EJECUCION: ['CIERRE', 'LIBERADO_PARCIAL', 'CERRADO_SIN_TERMINACION'],
  CIERRE: [],
  LIBERADO_PARCIAL: ['EJECUCION', 'CIERRE', 'CERRADO_SIN_TERMINACION'],
  LIBERADO_TOTAL: [],
  CERRADO_SIN_TERMINACION: [],
};

const ROLE_DEFAULT_USERS: Record<Role, string> = {
  SUPERVISOR: 'Supervisión Técnica Entidad',
  INTERVENTOR: 'Interventoría Externa Independiente',
  APOYO_SUPERVISION: 'Apoyo a la Supervisión',
  ORDENADOR_GASTO: 'Ordenador del Gasto',
};

interface AuthContext {
  role: Role;
  user: string;
}

function extractAuth(req: Request): AuthContext | null {
  const rawRole = req.header('x-sgr-role')?.trim();
  const role: Role = rawRole ? (rawRole as Role) : 'ORDENADOR_GASTO';
  if (!VALID_ROLES.includes(role)) {
    return null;
  }
  const rawUser = req.header('x-sgr-user')?.trim();
  const user = rawUser && rawUser.length <= 120 ? rawUser : ROLE_DEFAULT_USERS[role];
  return { role, user };
}

function requireAuth(req: Request, res: Response): AuthContext | null {
  const auth = extractAuth(req);
  if (!auth) {
    res.status(403).json({
      error: 'Rol no válido. Se requiere un rol RBAC autorizado en la cabecera x-sgr-role.',
    });
    return null;
  }
  return auth;
}

function sanitizeText(value: unknown, maxLen = 1000): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function toFiniteNumber(value: unknown, fallback: number, min?: number, max?: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  let result = num;
  if (min !== undefined) result = Math.max(min, result);
  if (max !== undefined) result = Math.min(max, result);
  return result;
}

function normalizeProjectPatch(
  project: Project,
  body: Record<string, unknown>,
  role: Role,
): { ok: true; updated: Project; changedFields: string[] } | { ok: false; message: string } {
  const changedFields: string[] = [];

  if (role === 'APOYO_SUPERVISION') {
    const allowedKeys = new Set(['observacion']);
    const incomingKeys = Object.keys(body);
    const forbiddenKeys = incomingKeys.filter((k) => !allowedKeys.has(k));
    if (forbiddenKeys.length > 0) {
      return {
        ok: false,
        message: `El rol APOYO_SUPERVISION solo puede registrar borradores/notas en "observacion" (campos denegados: ${forbiddenKeys.join(', ')}).`,
      };
    }
    if (typeof body.observacion === 'string') {
      project.observacion = sanitizeText(body.observacion, 1500);
      changedFields.push('observacion');
    }
    return { ok: true, updated: project, changedFields };
  }

  if (role === 'INTERVENTOR') {
    const allowedKeys = new Set(['observacion', 'environmental', 'pct_fisico_real']);
    const incomingKeys = Object.keys(body);
    const forbiddenKeys = incomingKeys.filter((k) => !allowedKeys.has(k));
    if (forbiddenKeys.length > 0) {
      return {
        ok: false,
        message: `El rol INTERVENTOR solo puede actualizar dictámenes, checklist ambiental, avance físico verificado u observaciones (denegado: ${forbiddenKeys.join(', ')}).`,
      };
    }
  }

  // Campos técnicos, EVM y normativos permitidos para SUPERVISOR / ORDENADOR_GASTO (y subconjunto INTERVENTOR)
  if (typeof body.observacion === 'string') {
    project.observacion = sanitizeText(body.observacion, 1500);
    changedFields.push('observacion');
  }
  if (body.pct_fisico_real !== undefined) {
    project.pct_fisico_real = toFiniteNumber(body.pct_fisico_real, project.pct_fisico_real, 0, 100);
    changedFields.push('pct_fisico_real');
  }

  if (role === 'SUPERVISOR' || role === 'ORDENADOR_GASTO') {
    if (body.pct_planificado !== undefined) {
      project.pct_planificado = toFiniteNumber(body.pct_planificado, project.pct_planificado, 0, 100);
      changedFields.push('pct_planificado');
    }
    if (body.ac_devengado_obra !== undefined) {
      project.ac_devengado_obra = toFiniteNumber(body.ac_devengado_obra, project.ac_devengado_obra, 0);
      changedFields.push('ac_devengado_obra');
    }
    if (body.ac_anticipo_transito !== undefined) {
      project.ac_anticipo_transito = toFiniteNumber(
        body.ac_anticipo_transito,
        project.ac_anticipo_transito,
        0,
      );
      changedFields.push('ac_anticipo_transito');
    }
    if (body.bac_cop !== undefined) {
      project.bac_cop = toFiniteNumber(body.bac_cop, project.bac_cop, 1);
      changedFields.push('bac_cop');
    }
    if (body.pac_comprometido_pct !== undefined) {
      project.pac_comprometido_pct = toFiniteNumber(
        body.pac_comprometido_pct,
        project.pac_comprometido_pct,
        0,
        100,
      );
      changedFields.push('pac_comprometido_pct');
    }
    if (body.bienio_pct_aprobado !== undefined) {
      project.bienio_pct_aprobado = toFiniteNumber(
        body.bienio_pct_aprobado,
        project.bienio_pct_aprobado,
        0,
        100,
      );
      changedFields.push('bienio_pct_aprobado');
    }
    if (body.adicion_solicitada_pct !== undefined) {
      project.adicion_solicitada_pct = toFiniteNumber(
        body.adicion_solicitada_pct,
        project.adicion_solicitada_pct,
        0,
        200,
      );
      changedFields.push('adicion_solicitada_pct');
    }
    if (body.adicion_acumulada_pct !== undefined) {
      project.adicion_acumulada_pct = toFiniteNumber(
        body.adicion_acumulada_pct,
        project.adicion_acumulada_pct,
        0,
        200,
      );
      changedFields.push('adicion_acumulada_pct');
    }
    if (body.prorroga_solicitada_meses !== undefined) {
      project.prorroga_solicitada_meses = toFiniteNumber(
        body.prorroga_solicitada_meses,
        project.prorroga_solicitada_meses,
        0,
        60,
      );
      changedFields.push('prorroga_solicitada_meses');
    }
    if (body.rce_contratada_smmlv !== undefined) {
      project.rce_contratada_smmlv = toFiniteNumber(
        body.rce_contratada_smmlv,
        project.rce_contratada_smmlv,
        0,
      );
      changedFields.push('rce_contratada_smmlv');
    }
    if (body.valor_contrato_smmlv !== undefined) {
      project.valor_contrato_smmlv = toFiniteNumber(
        body.valor_contrato_smmlv,
        project.valor_contrato_smmlv,
        0,
      );
      changedFields.push('valor_contrato_smmlv');
    }
    const boolFields = [
      'leyenda_previo_concepto_dnp',
      'apertura_secop_acreditada',
      'prorroga_6m_en_tramite',
      'prorroga_6m_aprobada',
      'recurso_incorporado_decreto',
      'tercer_semestre_comision_rectora_ok',
      'capitulo_independiente_sgr',
      'tiene_justificacion_estabilidad',
    ] as const;
    for (const key of boolFields) {
      if (typeof body[key] === 'boolean') {
        project[key] = body[key];
        changedFields.push(key);
      }
    }
    if (typeof body.fecha_corte === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.fecha_corte)) {
      project.fecha_corte = body.fecha_corte;
      changedFields.push('fecha_corte');
    }
    if (typeof body.mes_corte === 'string' && /^\d{4}-\d{2}$/.test(body.mes_corte)) {
      project.mes_corte = body.mes_corte;
      changedFields.push('mes_corte');
    }
    if (body.pagos_checks && typeof body.pagos_checks === 'object') {
      const incoming = body.pagos_checks as Partial<PaymentChecks>;
      const checkKeys: (keyof PaymentChecks)[] = [
        'seguridad_social_arl_parafiscales',
        'permanencia_discapacidad_dec0287',
        'fiducia_mercantil_anticipo',
        'garantia_anticipo_100',
        'poliza_rce_vigente',
      ];
      for (const k of checkKeys) {
        if (typeof incoming[k] === 'boolean') {
          project.pagos_checks[k] = incoming[k];
          changedFields.push(`pagos_checks.${k}`);
        }
      }
    }
  }

  if (body.environmental && typeof body.environmental === 'object') {
    const incoming = body.environmental as Partial<EnvironmentalChecklist>;
    const envBoolKeys: Exclude<keyof EnvironmentalChecklist, 'observacion_ambiental'>[] = [
      'aplica_sector_ambiental',
      'cruce_runap_omec_verificado',
      'alineacion_pomca_verificada',
      'restriccion_ley_2_1959_despejada',
      'permisos_car_anla_mads_vigentes',
      'evidencia_prendimiento_supervivencia',
      'sin_contabilizar_vivero_como_ev',
    ];
    for (const k of envBoolKeys) {
      if (typeof incoming[k] === 'boolean') {
        project.environmental[k] = incoming[k];
        changedFields.push(`environmental.${k}`);
      }
    }
    if (typeof incoming.observacion_ambiental === 'string') {
      project.environmental.observacion_ambiental = sanitizeText(incoming.observacion_ambiental, 800);
      changedFields.push('environmental.observacion_ambiental');
    }
  }

  return { ok: true, updated: project, changedFields };
}

function enrichProject(project: Project, config: SystemConfig) {
  const evm = evaluateEvm(project, config);
  const compliance = evaluateCompliance(project, config, evm);
  return { project, evm, compliance };
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '5mb' }));

  // ── Estado completo ───────────────────────────────────────────────
  app.get('/api/state', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return;
    const state = loadState();
    res.json({
      config: state.config,
      projects: state.projects,
      auditLog: state.auditLog,
      evaluations: Object.fromEntries(
        state.projects.map((p) => [p.id, enrichProject(p, state.config)]),
      ),
    });
  });

  // ── Proyectos ─────────────────────────────────────────────────────
  app.get('/api/projects', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return;
    const state = loadState();
    res.json({ projects: state.projects });
  });

  app.get('/api/projects/:id', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return;
    const state = loadState();
    const project = state.projects.find((p) => p.id === req.params.id);
    if (!project) {
      res.status(404).json({ error: 'Proyecto no encontrado.' });
      return;
    }
    res.json(enrichProject(project, state.config));
  });

  app.patch('/api/projects/:id', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return;
    const state = loadState();
    const idx = state.projects.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Proyecto no encontrado.' });
      return;
    }
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const project = structuredClone(state.projects[idx]);

    const result = normalizeProjectPatch(project, body, auth.role);
    if (!result.ok) {
      appendAudit(state, {
        rol: auth.role,
        usuario: auth.user,
        proyecto_id: project.id,
        codigo_bpin: project.codigo_bpin,
        accion: 'ACTUALIZAR_PROYECTO_DENEGADO',
        resultado: 'BLOQUEADO',
        detalle: result.message,
        cita_legal: 'Ley 1474/2011 Arts. 82–85; CCE-GCO-MA-03 v1 (SoD/RBAC)',
      });
      saveState(state);
      res.status(403).json({ error: result.message, auditLog: state.auditLog });
      return;
    }

    state.projects[idx] = result.updated;
    appendAudit(state, {
      rol: auth.role,
      usuario: auth.user,
      proyecto_id: project.id,
      codigo_bpin: project.codigo_bpin,
      accion: 'ACTUALIZAR_PROYECTO',
      resultado: 'PERMITIDO',
      detalle:
        result.changedFields.length > 0
          ? `Campos actualizados: ${result.changedFields.join(', ')}.`
          : 'Sin cambios efectivos en el registro.',
      cita_legal: 'Dec. 1082/2015 Art. 2.2.4.2.1.4; Art. 2.2.6.5.4',
    });
    saveState(state);
    res.json({
      ...enrichProject(result.updated, state.config),
      auditLog: state.auditLog,
    });
  });

  // ── Concepto vinculante (Interventoría / Supervisión) ─────────────
  app.post('/api/projects/:id/concepto', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return;
    const state = loadState();
    const project = state.projects.find((p) => p.id === req.params.id);
    if (!project) {
      res.status(404).json({ error: 'Proyecto no encontrado.' });
      return;
    }

    if (auth.role !== 'INTERVENTOR' && auth.role !== 'SUPERVISOR') {
      const msg = `El rol ${auth.role} no está facultado para emitir conceptos técnicos de supervisión o interventoría (Segregación de Funciones).`;
      appendAudit(state, {
        rol: auth.role,
        usuario: auth.user,
        proyecto_id: project.id,
        codigo_bpin: project.codigo_bpin,
        accion: 'EMITIR_CONCEPTO',
        resultado: 'BLOQUEADO',
        detalle: msg,
        cita_legal: 'Ley 1474/2011 Arts. 82–85; Ley 80/1993 Art. 53',
      });
      saveState(state);
      res.status(403).json({ error: msg, auditLog: state.auditLog });
      return;
    }

    const decision = req.body?.decision;
    if (decision !== 'FAVORABLE' && decision !== 'DESFAVORABLE') {
      res.status(400).json({ error: 'La decisión debe ser FAVORABLE o DESFAVORABLE.' });
      return;
    }
    const motivo = sanitizeText(req.body?.motivo, 1000);
    if (motivo.length < 10) {
      res.status(400).json({ error: 'El motivo del concepto debe tener al menos 10 caracteres.' });
      return;
    }
    const soporteRef = sanitizeText(req.body?.soporte_ref, 120) || 'ACTA-SGR-PENDIENTE';

    const record: ConceptoRecord = {
      id: `conc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      autor_rol: auth.role,
      autor_nombre: auth.user,
      decision,
      motivo,
      soporte_ref: soporteRef,
    };

    // Append-only histórico de conceptos
    project.conceptos.push(record);
    appendAudit(state, {
      rol: auth.role,
      usuario: auth.user,
      proyecto_id: project.id,
      codigo_bpin: project.codigo_bpin,
      accion: `CONCEPTO_${auth.role}_${decision}`,
      resultado: 'PERMITIDO',
      detalle: `Soporte ${soporteRef}. ${motivo}`,
      cita_legal: 'Ley 80/1993 Art. 53; Ley 1474/2011 Arts. 82–85; CCE-GCO-MA-03 v1',
    });
    saveState(state);
    res.status(201).json({
      concepto: record,
      ...enrichProject(project, state.config),
      auditLog: state.auditLog,
    });
  });

  // ── Órdenes verbales formalizadas (Ley 1150 Art. 13 mod. Ley 2195 Art. 53) ──
  app.post('/api/projects/:id/orden-verbal', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return;
    const state = loadState();
    const project = state.projects.find((p) => p.id === req.params.id);
    if (!project) {
      res.status(404).json({ error: 'Proyecto no encontrado.' });
      return;
    }

    if (auth.role !== 'INTERVENTOR' && auth.role !== 'SUPERVISOR') {
      const msg = `El rol ${auth.role} no puede formalizar órdenes verbales de supervisión/interventoría.`;
      appendAudit(state, {
        rol: auth.role,
        usuario: auth.user,
        proyecto_id: project.id,
        codigo_bpin: project.codigo_bpin,
        accion: 'FORMALIZAR_ORDEN_VERBAL',
        resultado: 'BLOQUEADO',
        detalle: msg,
        cita_legal: 'Ley 1150/2007 Art. 13 (mod. Ley 2195/2022 Art. 53)',
      });
      saveState(state);
      res.status(403).json({ error: msg, auditLog: state.auditLog });
      return;
    }

    const descripcion = sanitizeText(req.body?.descripcion, 800);
    const justificacion = sanitizeText(req.body?.justificacion_excepcion, 800);
    const fechaInstruccion =
      typeof req.body?.fecha_instruccion === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(req.body.fecha_instruccion)
        ? req.body.fecha_instruccion
        : state.config.fecha_referencia_sistema;

    if (descripcion.length < 10 || justificacion.length < 10) {
      res.status(400).json({
        error: 'Se requiere descripción y justificación de excepcionalidad (mínimo 10 caracteres cada una).',
      });
      return;
    }

    const orden: OrdenVerbalRecord = {
      id: `ov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      fecha_instruccion: fechaInstruccion,
      emitida_por: auth.role,
      descripcion,
      justificacion_excepcion: justificacion,
      formalizada_por: auth.user,
    };

    project.ordenes_verbales.push(orden);
    appendAudit(state, {
      rol: auth.role,
      usuario: auth.user,
      proyecto_id: project.id,
      codigo_bpin: project.codigo_bpin,
      accion: 'FORMALIZAR_ORDEN_VERBAL',
      resultado: 'PERMITIDO',
      detalle: `Orden instruida el ${fechaInstruccion} formalizada por escrito: ${descripcion}`,
      cita_legal: 'Ley 1150/2007 Art. 13 (mod. Ley 2195/2022 Art. 53); Ley 80/1993 Art. 32',
    });
    saveState(state);
    res.status(201).json({
      orden,
      ...enrichProject(project, state.config),
      auditLog: state.auditLog,
    });
  });

  // ── Acciones críticas con candados duros RBAC + normativos ────────
  app.post('/api/projects/:id/action', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return;
    const state = loadState();
    const project = state.projects.find((p) => p.id === req.params.id);
    if (!project) {
      res.status(404).json({ error: 'Proyecto no encontrado.' });
      return;
    }

    const action = req.body?.action;
    const validActions = ['APROBAR_PAGO', 'SUSCRIBIR_OTROSI', 'PAGAR_FIFO'];
    if (typeof action !== 'string' || !validActions.includes(action)) {
      res.status(400).json({ error: 'Acción no reconocida.' });
      return;
    }

    if (auth.role !== 'ORDENADOR_GASTO') {
      const msg = `Acceso denegado: la acción ${action} corresponde exclusivamente al ORDENADOR_GASTO (rol actual: ${auth.role}).`;
      appendAudit(state, {
        rol: auth.role,
        usuario: auth.user,
        proyecto_id: project.id,
        codigo_bpin: project.codigo_bpin,
        accion: action,
        resultado: 'BLOQUEADO',
        detalle: msg,
        cita_legal: 'Ley 80/1993 Art. 11; Dec. 1082/2015 Art. 2.2.4.1.2.2.27 (RBAC/SoD)',
      });
      saveState(state);
      res.status(403).json({ error: msg, auditLog: state.auditLog });
      return;
    }

    const { evm, compliance } = enrichProject(project, state.config);

    if (action === 'APROBAR_PAGO') {
      if (compliance.razones_bloqueo_pago.length > 0) {
        const msg = `Pago bloqueado por candado normativo: ${compliance.razones_bloqueo_pago.join(' | ')}`;
        appendAudit(state, {
          rol: auth.role,
          usuario: auth.user,
          proyecto_id: project.id,
          codigo_bpin: project.codigo_bpin,
          accion: 'APROBAR_PAGO',
          resultado: 'BLOQUEADO',
          detalle: msg,
          cita_legal: 'Ley 1150/2007 Art. 23; Dec. 1082/2015 Art. 2.2.1.2.4.2.7.4 Par. 3 (Dec. 0287/2026)',
        });
        saveState(state);
        res.status(409).json({
          error: msg,
          reasons: compliance.razones_bloqueo_pago,
          auditLog: state.auditLog,
        });
        return;
      }
      appendAudit(state, {
        rol: auth.role,
        usuario: auth.user,
        proyecto_id: project.id,
        codigo_bpin: project.codigo_bpin,
        accion: 'APROBAR_PAGO',
        resultado: 'PERMITIDO',
        detalle: 'Autorización de orden de pago verificada contra interventoría, seguridad social, inclusión laboral y garantías.',
        cita_legal: 'Ley 1150/2007 Art. 23; Dec. 1082/2015 Art. 2.2.4.1.2.2.27',
      });
      saveState(state);
      res.json({
        message: 'Aprobación de pago registrada con trazabilidad de cumplimiento.',
        project,
        evm,
        compliance,
        auditLog: state.auditLog,
      });
      return;
    }

    if (action === 'SUSCRIBIR_OTROSI') {
      if (compliance.razones_bloqueo_otrosi.length > 0) {
        const msg = `Otrosí/adición bloqueado por candado normativo: ${compliance.razones_bloqueo_otrosi.join(' | ')}`;
        appendAudit(state, {
          rol: auth.role,
          usuario: auth.user,
          proyecto_id: project.id,
          codigo_bpin: project.codigo_bpin,
          accion: 'SUSCRIBIR_OTROSI',
          resultado: 'BLOQUEADO',
          detalle: msg,
          cita_legal: 'Ley 80/1993 Art. 40; Ley 1474/2011 Arts. 82–85',
        });
        saveState(state);
        res.status(409).json({
          error: msg,
          reasons: compliance.razones_bloqueo_otrosi,
          auditLog: state.auditLog,
        });
        return;
      }
      appendAudit(state, {
        rol: auth.role,
        usuario: auth.user,
        proyecto_id: project.id,
        codigo_bpin: project.codigo_bpin,
        accion: 'SUSCRIBIR_OTROSI',
        resultado: 'PERMITIDO',
        detalle: `Solicitud de otrosí validada (adición solicitada: ${project.adicion_solicitada_pct}%, acumulada: ${project.adicion_acumulada_pct}%).`,
        cita_legal: 'Ley 80/1993 Art. 40; Dec. 1082/2015 Art. 2.2.1.2.3.1.18',
      });
      saveState(state);
      res.json({
        message: 'Otrosí validado y registrado en auditoría.',
        project,
        evm,
        compliance,
        auditLog: state.auditLog,
      });
      return;
    }

    // PAGAR_FIFO (Derecho de Turno — Ley 1150/2007 Art. 19)
    const paymentId = sanitizeText(req.body?.paymentId, 80);
    const payment = project.pagos_fifo.find((item) => item.id === paymentId);
    if (!payment) {
      res.status(404).json({ error: 'Radicado de pago no encontrado en la cola FIFO.' });
      return;
    }
    if (payment.estado === 'PAGADO') {
      res.status(409).json({ error: `El radicado ${payment.radicado} ya se encuentra pagado.` });
      return;
    }

    if (compliance.razones_bloqueo_pago.length > 0) {
      const msg = `Desembolso FIFO bloqueado para ${payment.radicado}: ${compliance.razones_bloqueo_pago.join(' | ')}`;
      appendAudit(state, {
        rol: auth.role,
        usuario: auth.user,
        proyecto_id: project.id,
        codigo_bpin: project.codigo_bpin,
        accion: 'PAGAR_FIFO',
        resultado: 'BLOQUEADO',
        detalle: msg,
        cita_legal: 'Ley 1150/2007 Arts. 19 y 23',
      });
      saveState(state);
      res.status(409).json({
        error: msg,
        reasons: compliance.razones_bloqueo_pago,
        auditLog: state.auditLog,
      });
      return;
    }

    // Verificar requisitos individuales del radicado
    const itemReasons: string[] = [];
    if (!payment.seguridad_social_ok) {
      itemReasons.push('Falta soporte de seguridad social/parafiscales (Ley 1150/2007 Art. 23).');
    }
    if (!payment.discapacidad_ok) {
      itemReasons.push('Falta permanencia de vinculación de personas con discapacidad (Dec. 0287/2026).');
    }
    if (payment.tipo_egreso === 'ANTICIPO_TRANSITO') {
      if (!payment.fiducia_mercantil_ok) {
        itemReasons.push('Falta fiducia mercantil / patrimonio autónomo para anticipo (Dec. 1082/2015 Art. 2.2.1.1.2.4.1).');
      }
      if (!payment.garantia_anticipo_100_ok) {
        itemReasons.push('Falta garantía de buen manejo del anticipo por el 100% (Dec. 1082/2015 Art. 2.2.1.2.3.1.10).');
      }
    }
    if (itemReasons.length > 0) {
      const msg = `Radicado ${payment.radicado} bloqueado por requisitos documentales: ${itemReasons.join(' ')}`;
      appendAudit(state, {
        rol: auth.role,
        usuario: auth.user,
        proyecto_id: project.id,
        codigo_bpin: project.codigo_bpin,
        accion: 'PAGAR_FIFO',
        resultado: 'BLOQUEADO',
        detalle: msg,
        cita_legal: 'Ley 1150/2007 Art. 19 (excepción por soportes incompletos)',
      });
      saveState(state);
      res.status(422).json({ error: msg, reasons: itemReasons, auditLog: state.auditLog });
      return;
    }

    // Verificar estricto orden FIFO entre radicados completos EN_COLA
    const earlierPending = project.pagos_fifo
      .filter((item) => item.estado === 'EN_COLA' && item.orden_turno < payment.orden_turno)
      .sort((a, b) => a.orden_turno - b.orden_turno);
    if (earlierPending.length > 0) {
      const msg = `Violación al Derecho de Turno (FIFO): no se puede pagar el turno #${payment.orden_turno} (${payment.radicado}) mientras exista el turno anterior #${earlierPending[0].orden_turno} (${earlierPending[0].radicado}) en cola.`;
      appendAudit(state, {
        rol: auth.role,
        usuario: auth.user,
        proyecto_id: project.id,
        codigo_bpin: project.codigo_bpin,
        accion: 'PAGAR_FIFO',
        resultado: 'BLOQUEADO',
        detalle: msg,
        cita_legal: 'Ley 1150/2007 Art. 19 (Derecho de Turno)',
      });
      saveState(state);
      res.status(409).json({ error: msg, auditLog: state.auditLog });
      return;
    }

    payment.estado = 'PAGADO';
    payment.motivo_bloqueo = undefined;
    appendAudit(state, {
      rol: auth.role,
      usuario: auth.user,
      proyecto_id: project.id,
      codigo_bpin: project.codigo_bpin,
      accion: 'PAGAR_FIFO',
      resultado: 'PERMITIDO',
      detalle: `Pago turno #${payment.orden_turno} (${payment.radicado}) autorizado a ${payment.contratista}.`,
      cita_legal: 'Ley 1150/2007 Arts. 19 y 23',
    });
    saveState(state);
    res.json({
      message: `Radicado ${payment.radicado} pagado respetando el orden FIFO.`,
      ...enrichProject(project, state.config),
      auditLog: state.auditLog,
    });
  });

  // ── Transiciones de máquina de estados ────────────────────────────
  app.post('/api/projects/:id/transition', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return;
    const state = loadState();
    const project = state.projects.find((p) => p.id === req.params.id);
    if (!project) {
      res.status(404).json({ error: 'Proyecto no encontrado.' });
      return;
    }

    if (auth.role !== 'ORDENADOR_GASTO') {
      const msg = `El rol ${auth.role} no puede autorizar transiciones de etapa del proyecto.`;
      appendAudit(state, {
        rol: auth.role,
        usuario: auth.user,
        proyecto_id: project.id,
        codigo_bpin: project.codigo_bpin,
        accion: 'TRANSICION_ETAPA',
        resultado: 'BLOQUEADO',
        detalle: msg,
        cita_legal: 'Dec. 1082/2015 Art. 2.2.4.1.1.6.1; Art. 2.2.6.4.3',
      });
      saveState(state);
      res.status(403).json({ error: msg, auditLog: state.auditLog });
      return;
    }

    const nextStage = req.body?.nextStage as ProjectStage;
    if (!VALID_STAGES.includes(nextStage)) {
      res.status(400).json({ error: 'Etapa de destino inválida.' });
      return;
    }

    const allowed = ALLOWED_TRANSITIONS[project.etapa] ?? [];
    if (!allowed.includes(nextStage)) {
      const msg = `Transición no permitida de ${project.etapa} a ${nextStage}.`;
      appendAudit(state, {
        rol: auth.role,
        usuario: auth.user,
        proyecto_id: project.id,
        codigo_bpin: project.codigo_bpin,
        accion: `TRANSICION_${project.etapa}_A_${nextStage}`,
        resultado: 'BLOQUEADO',
        detalle: msg,
      });
      saveState(state);
      res.status(409).json({ error: msg, auditLog: state.auditLog });
      return;
    }

    const { compliance } = enrichProject(project, state.config);
    if (nextStage === 'EJECUCION' && compliance.bloqueo_inicio_ejecucion) {
      const msg = `Inicio de EJECUCIÓN bloqueado: ${compliance.razones_bloqueo_ejecucion.join(' | ')}`;
      appendAudit(state, {
        rol: auth.role,
        usuario: auth.user,
        proyecto_id: project.id,
        codigo_bpin: project.codigo_bpin,
        accion: 'TRANSICION_A_EJECUCION',
        resultado: 'BLOQUEADO',
        detalle: msg,
        cita_legal: 'Dec. 1082/2015 Art. 2.2.4.1.1.6.1; Art. 2.2.6.7.4; Ley 2ª/1959',
      });
      saveState(state);
      res.status(409).json({
        error: msg,
        reasons: compliance.razones_bloqueo_ejecucion,
        auditLog: state.auditLog,
      });
      return;
    }

    const prevStage = project.etapa;
    project.etapa = nextStage;
    appendAudit(state, {
      rol: auth.role,
      usuario: auth.user,
      proyecto_id: project.id,
      codigo_bpin: project.codigo_bpin,
      accion: `TRANSICION_${prevStage}_A_${nextStage}`,
      resultado: 'PERMITIDO',
      detalle: `Etapa actualizada de ${prevStage} a ${nextStage}.`,
      cita_legal: 'Dec. 1082/2015 Art. 2.2.6.1.11 y Art. 2.2.4.1.1.6.1',
    });
    saveState(state);
    res.json({
      ...enrichProject(project, state.config),
      auditLog: state.auditLog,
    });
  });

  // ── Configuración global ──────────────────────────────────────────
  app.get('/api/config', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return;
    const state = loadState();
    res.json({ config: state.config });
  });

  app.patch('/api/config', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return;
    const state = loadState();

    if (auth.role !== 'ORDENADOR_GASTO') {
      const msg = `Solo ORDENADOR_GASTO puede modificar system_config (rol actual: ${auth.role}).`;
      appendAudit(state, {
        rol: auth.role,
        usuario: auth.user,
        accion: 'MODIFICAR_CONFIG',
        resultado: 'BLOQUEADO',
        detalle: msg,
      });
      saveState(state);
      res.status(403).json({ error: msg, auditLog: state.auditLog });
      return;
    }

    const body = req.body && typeof req.body === 'object' ? (req.body as Partial<SystemConfig>) : {};
    const cfg = state.config;

    if (body.tipo_dia_corte_mensual === 'CALENDARIO' || body.tipo_dia_corte_mensual === 'HABIL') {
      cfg.tipo_dia_corte_mensual = body.tipo_dia_corte_mensual;
    }
    if (typeof body.strict_mode === 'boolean') {
      cfg.strict_mode = body.strict_mode;
    }
    if (body.csv_delimitador === ';' || body.csv_delimitador === ',') {
      cfg.csv_delimitador = body.csv_delimitador;
    }
    if (typeof body.smmlv_cop === 'number' && Number.isFinite(body.smmlv_cop) && body.smmlv_cop > 0) {
      cfg.smmlv_cop = body.smmlv_cop;
    }
    if (
      typeof body.fecha_referencia_sistema === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(body.fecha_referencia_sistema)
    ) {
      cfg.fecha_referencia_sistema = body.fecha_referencia_sistema;
    }

    if (body.umbrales && typeof body.umbrales === 'object') {
      const u = body.umbrales;
      cfg.umbrales.spi_verde_min = toFiniteNumber(u.spi_verde_min, cfg.umbrales.spi_verde_min, 0.5, 1.5);
      cfg.umbrales.spi_amarillo_min = toFiniteNumber(u.spi_amarillo_min, cfg.umbrales.spi_amarillo_min, 0.5, cfg.umbrales.spi_verde_min);
      cfg.umbrales.cpi_verde_min = toFiniteNumber(u.cpi_verde_min, cfg.umbrales.cpi_verde_min, 0.5, 1.5);
      cfg.umbrales.cpi_amarillo_min = toFiniteNumber(u.cpi_amarillo_min, cfg.umbrales.cpi_amarillo_min, 0.5, cfg.umbrales.cpi_verde_min);
      cfg.umbrales.csi_verde_min = toFiniteNumber(u.csi_verde_min, cfg.umbrales.csi_verde_min, 0.5, 1.5);
      cfg.umbrales.csi_amarillo_min = toFiniteNumber(u.csi_amarillo_min, cfg.umbrales.csi_amarillo_min, 0.4, cfg.umbrales.csi_verde_min);
      cfg.umbrales.tcpi_verde_max = toFiniteNumber(u.tcpi_verde_max, cfg.umbrales.tcpi_verde_max, 0.9, 1.3);
      cfg.umbrales.tcpi_amarillo_max = toFiniteNumber(u.tcpi_amarillo_max, cfg.umbrales.tcpi_amarillo_max, cfg.umbrales.tcpi_verde_max, 1.5);
      cfg.umbrales.delta_verde_min_pp = toFiniteNumber(u.delta_verde_min_pp, cfg.umbrales.delta_verde_min_pp, -50, 50);
      cfg.umbrales.delta_amarillo_min_pp = toFiniteNumber(u.delta_amarillo_min_pp, cfg.umbrales.delta_amarillo_min_pp, -50, cfg.umbrales.delta_verde_min_pp);
    }

    if (body.topes && typeof body.topes === 'object') {
      const t = body.topes;
      cfg.topes.pac_alerta_pct = toFiniteNumber(t.pac_alerta_pct, cfg.topes.pac_alerta_pct, 1, 100);
      cfg.topes.bienal_techo_inicial_pct = toFiniteNumber(t.bienal_techo_inicial_pct, cfg.topes.bienal_techo_inicial_pct, 1, 100);
      cfg.topes.adicion_sgr_max_pct = toFiniteNumber(t.adicion_sgr_max_pct, cfg.topes.adicion_sgr_max_pct, 1, 100);
      cfg.topes.anticipo_max_pct = toFiniteNumber(t.anticipo_max_pct, cfg.topes.anticipo_max_pct, 1, 100);
      cfg.topes.modificacion_unilateral_pct = toFiniteNumber(t.modificacion_unilateral_pct, cfg.topes.modificacion_unilateral_pct, 1, 100);
      cfg.topes.vigencias_futuras_max_bienios = toFiniteNumber(t.vigencias_futuras_max_bienios, cfg.topes.vigencias_futuras_max_bienios, 1, 10);
      cfg.topes.vigencias_futuras_plan_max_pct = toFiniteNumber(t.vigencias_futuras_plan_max_pct, cfg.topes.vigencias_futuras_plan_max_pct, 1, 100);
      cfg.topes.dias_corte_mensual = toFiniteNumber(t.dias_corte_mensual, cfg.topes.dias_corte_mensual, 1, 28);
      cfg.topes.meses_liberacion_automatica = toFiniteNumber(t.meses_liberacion_automatica, cfg.topes.meses_liberacion_automatica, 1, 24);
      cfg.topes.dias_habiles_publicacion_acto = toFiniteNumber(t.dias_habiles_publicacion_acto, cfg.topes.dias_habiles_publicacion_acto, 1, 30);
    }

    appendAudit(state, {
      rol: auth.role,
      usuario: auth.user,
      accion: 'MODIFICAR_CONFIG',
      resultado: 'PERMITIDO',
      detalle: `Configuración actualizada (corte SSEC: ${cfg.tipo_dia_corte_mensual}, strict_mode: ${cfg.strict_mode ? 'SI' : 'NO'}, delimitador: "${cfg.csv_delimitador}").`,
      cita_legal: 'Dec. 1082/2015 Art. 2.2.4.2.1.4; sistema parametrizable',
    });
    saveState(state);
    res.json({
      config: state.config,
      evaluations: Object.fromEntries(
        state.projects.map((p) => [p.id, enrichProject(p, state.config)]),
      ),
      auditLog: state.auditLog,
    });
  });

  // ── Bitácora de auditoría APPEND-ONLY ─────────────────────────────
  app.get('/api/audit', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return;
    const state = loadState();
    res.json({ auditLog: state.auditLog });
  });

  const blockAuditMutation = (req: Request, res: Response) => {
    const auth = extractAuth(req) ?? { role: 'APOYO_SUPERVISION' as Role, user: 'Actor no identificado' };
    const state = loadState();
    const msg = `Operación ${req.method} ${req.originalUrl} bloqueada: la bitácora de auditoría es estrictamente inmutable (append-only).`;
    appendAudit(state, {
      rol: auth.role,
      usuario: auth.user,
      accion: 'INTENTO_MUTACION_AUDITORIA',
      resultado: 'BLOQUEADO',
      detalle: msg,
      cita_legal: 'Ley 1474/2011; Ley 1712/2014 (integridad de trazabilidad pública)',
    });
    saveState(state);
    res.status(403).json({ error: msg, auditLog: state.auditLog });
  };

  app.put('/api/audit', blockAuditMutation);
  app.patch('/api/audit', blockAuditMutation);
  app.delete('/api/audit', blockAuditMutation);
  app.put('/api/audit/:id', blockAuditMutation);
  app.patch('/api/audit/:id', blockAuditMutation);
  app.delete('/api/audit/:id', blockAuditMutation);

  // ── Exportación / Importación SSEC/GESPROY (22 columnas fijas) ────
  app.get('/api/export', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return;
    const state = loadState();
    const format = req.query.format === 'xlsx' ? 'xlsx' : 'csv';

    appendAudit(state, {
      rol: auth.role,
      usuario: auth.user,
      accion: `EXPORTAR_SSEC_${format.toUpperCase()}`,
      resultado: 'PERMITIDO',
      detalle: `Exportación de corte mensual SSEC/GESPROY (${state.projects.length} proyectos, 22 columnas fijas).`,
      cita_legal: 'Dec. 1082/2015 Art. 2.2.4.2.1.4',
    });
    saveState(state);

    if (format === 'xlsx') {
      const buffer = exportToXlsxBuffer(state.projects, state.config);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="corte_mensual_ssec_${state.config.fecha_referencia_sistema}.xlsx"`,
      );
      res.send(buffer);
      return;
    }

    const csv = exportToCsv(state.projects, state.config);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="corte_mensual_ssec_${state.config.fecha_referencia_sistema}.csv"`,
    );
    res.send(csv);
  });

  app.post('/api/import', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return;
    const state = loadState();

    if (auth.role !== 'ORDENADOR_GASTO') {
      const msg = `Solo ORDENADOR_GASTO puede importar cortes masivos SSEC/GESPROY (rol actual: ${auth.role}).`;
      appendAudit(state, {
        rol: auth.role,
        usuario: auth.user,
        accion: 'IMPORTAR_SSEC',
        resultado: 'BLOQUEADO',
        detalle: msg,
      });
      saveState(state);
      res.status(403).json({ error: msg, auditLog: state.auditLog });
      return;
    }

    const format = req.body?.format === 'xlsx' ? 'xlsx' : 'csv';
    const payload =
      format === 'xlsx'
        ? { format: 'xlsx' as const, base64: String(req.body?.base64 ?? '') }
        : { format: 'csv' as const, text: String(req.body?.text ?? '') };

    let parsedRows: ReturnType<typeof parseImportCsvOrXlsx>;
    try {
      parsedRows = parseImportCsvOrXlsx(payload);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Archivo inválido.';
      appendAudit(state, {
        rol: auth.role,
        usuario: auth.user,
        accion: 'IMPORTAR_SSEC',
        resultado: 'BLOQUEADO',
        detalle: `Importación rechazada: ${message}`,
      });
      saveState(state);
      res.status(400).json({ error: message, auditLog: state.auditLog });
      return;
    }

    if (parsedRows.errors.length > 0 && parsedRows.rows.length === 0) {
      const msg = parsedRows.errors.join(' | ');
      appendAudit(state, {
        rol: auth.role,
        usuario: auth.user,
        accion: 'IMPORTAR_SSEC',
        resultado: 'BLOQUEADO',
        detalle: `Importación rechazada: ${msg}`,
      });
      saveState(state);
      res.status(400).json({ error: msg, errors: parsedRows.errors, auditLog: state.auditLog });
      return;
    }

    let updatedCount = 0;
    const unmatched: string[] = [];
    for (const row of parsedRows.rows) {
      const existing = state.projects.find((p) => p.codigo_bpin === row.codigo_bpin);
      if (!existing) {
        unmatched.push(row.codigo_bpin);
        continue;
      }
      if (row.mes_corte && /^\d{4}-\d{2}$/.test(row.mes_corte)) existing.mes_corte = row.mes_corte;
      if (row.bac_cop !== undefined && row.bac_cop > 0) existing.bac_cop = row.bac_cop;
      if (row.pct_planificado !== undefined && row.pct_planificado >= 0 && row.pct_planificado <= 100) {
        existing.pct_planificado = row.pct_planificado;
      }
      if (row.pct_fisico_real !== undefined && row.pct_fisico_real >= 0 && row.pct_fisico_real <= 100) {
        existing.pct_fisico_real = row.pct_fisico_real;
      }
      if (row.ac_devengado_obra !== undefined && row.ac_devengado_obra >= 0) {
        existing.ac_devengado_obra = row.ac_devengado_obra;
      }
      if (row.ac_anticipo_transito !== undefined && row.ac_anticipo_transito >= 0) {
        existing.ac_anticipo_transito = row.ac_anticipo_transito;
      }
      if (row.observacion) existing.observacion = sanitizeText(row.observacion, 1500);
      updatedCount += 1;
    }

    appendAudit(state, {
      rol: auth.role,
      usuario: auth.user,
      accion: 'IMPORTAR_SSEC',
      resultado: 'PERMITIDO',
      detalle: `Importación ${format.toUpperCase()} procesada: ${updatedCount} proyectos actualizados${unmatched.length ? `, BPIN no encontrados: ${unmatched.join(', ')}` : ''}.`,
      cita_legal: 'Dec. 1082/2015 Art. 2.2.4.2.1.4',
    });
    saveState(state);

    res.json({
      updatedCount,
      unmatched,
      warnings: parsedRows.errors,
      projects: state.projects,
      evaluations: Object.fromEntries(
        state.projects.map((p) => [p.id, enrichProject(p, state.config)]),
      ),
      auditLog: state.auditLog,
    });
  });

  // ── Restablecer casos semilla ─────────────────────────────────────
  app.post('/api/reset', (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return;
    if (auth.role !== 'ORDENADOR_GASTO') {
      const state = loadState();
      const msg = `Solo ORDENADOR_GASTO puede restablecer los datos semilla (rol actual: ${auth.role}).`;
      appendAudit(state, {
        rol: auth.role,
        usuario: auth.user,
        accion: 'RESET_SEMILLA',
        resultado: 'BLOQUEADO',
        detalle: msg,
      });
      saveState(state);
      res.status(403).json({ error: msg, auditLog: state.auditLog });
      return;
    }

    const fresh = resetState();
    appendAudit(fresh, {
      rol: auth.role,
      usuario: auth.user,
      accion: 'RESET_SEMILLA',
      resultado: 'PERMITIDO',
      detalle: 'Portafolio, configuración y trazabilidad inicial restablecidos a los Casos Semilla A, B y C.',
    });
    saveState(fresh);
    res.json({
      config: fresh.config,
      projects: fresh.projects,
      auditLog: fresh.auditLog,
      evaluations: Object.fromEntries(
        fresh.projects.map((p) => [p.id, enrichProject(p, fresh.config)]),
      ),
    });
  });

  // ── Proxy Asistente Normativo (Gemini Interactions API) ───────────
  app.post('/api/assistant', async (req, res) => {
    const auth = requireAuth(req, res);
    if (!auth) return;
    const state = loadState();
    const question = sanitizeText(req.body?.question, 2000);
    const projectId = sanitizeText(req.body?.projectId, 80);
    const history = Array.isArray(req.body?.history)
      ? req.body.history
          .filter(
            (m: unknown): m is { role: 'user' | 'assistant'; content: string } =>
              typeof m === 'object' &&
              m !== null &&
              ((m as { role?: unknown }).role === 'user' || (m as { role?: unknown }).role === 'assistant') &&
              typeof (m as { content?: unknown }).content === 'string',
          )
          .slice(-6)
      : [];

    let projectContext = undefined;
    if (projectId) {
      const p = state.projects.find((item) => item.id === projectId);
      if (p) {
        const { evm, compliance } = enrichProject(p, state.config);
        projectContext = {
          codigo_bpin: p.codigo_bpin,
          nombre_proyecto: p.nombre_proyecto,
          etapa: p.etapa,
          estado_semaforo: evm.estado_semaforo,
          cpi: evm.cpi_texto,
          spi: evm.spi_texto,
          csi: evm.csi_texto,
          tcpi_bac: evm.tcpi_bac_texto,
          tcpi_eac: evm.tcpi_eac_texto,
          bloqueo_interventoria: compliance.bloqueo_interventoria,
          alerta_pac_30: compliance.alerta_pac_30,
          alertas_resumen: compliance.alertas.map((a) => `[${a.severidad}] ${a.titulo}`),
        };
      }
    }

    const result = await queryNormativeAssistant({
      question,
      history,
      projectContext,
    });

    if (!result.ok) {
      res.status(result.status).json({ error: result.message });
      return;
    }

    res.json({ answer: result.answer });
  });

  // ── Manejo global de errores ──────────────────────────────────────
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    const status = /JSON|entity too large/i.test(err.message) ? 400 : 500;
    res.status(status).json({
      error: status === 400 ? 'Solicitud inválida o cuerpo demasiado grande.' : 'Error interno del servidor.',
    });
  });

  // ── Frontend (Vite dev middleware o dist estático) ────────────────
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const indexPath = path.resolve(distDir, 'index.html');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build no encontrado.');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`SGR-Control Pro activo en http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Error al iniciar SGR-Control Pro:', err);
  process.exit(1);
});
