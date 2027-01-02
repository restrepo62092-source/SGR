import { SSEC_HEADERS } from '../shared/csvSchema';

export interface ManualTable {
  headers: string[];
  rows: string[][];
}

export interface ManualSection {
  id: string;
  number: string;
  title: string;
  summary: string;
  paragraphs?: string[];
  bullets?: string[];
  callout?: {
    kind: 'info' | 'warn';
    title: string;
    body: string;
  };
  table?: ManualTable;
  secondaryHeading?: string;
  secondaryTable?: ManualTable;
}

export const MANUAL_META = {
  title: 'Manual de Uso Institucional — SGR-Control Pro',
  subtitle:
    'Guía operativa, normativa y de Valor Ganado (EVM) para la gestión de proyectos SGR / PGN',
  version: '2.0',
  normativeCutoff: '15 de julio de 2025',
  documentDate: '2 de enero de 2027',
  audience:
    'Ordenadores del Gasto, Supervisores, Interventores, Apoyo a la Supervisión y Auditores Externos',
};

export const MANUAL_SECTIONS: ManualSection[] = [
  {
    id: 'proposito',
    number: '1',
    title: 'Propósito, alcance y advertencias normativas',
    summary:
      'SGR-Control Pro consolida el seguimiento técnico, financiero y jurídico de proyectos de inversión pública financiados con recursos del Sistema General de Regalías (SGR) y del Presupuesto General de la Nación (PGN), con énfasis en proyectos ambientales y forestales.',
    paragraphs: [
      'La plataforma combina un motor matemático de Gestión del Valor Ganado (EVM) anti-maquillaje contable con compuertas obligatorias de cumplimiento legal, segregación de funciones por rol, persistencia en Firestore, bitácora inmutable encadenada por SHA-256 y búsqueda documental (RAG) sobre el corpus local.',
      'Denominaciones vigentes: al haber vencido el plazo transitorio de migración el 30 de junio de 2026 (Decreto 1082 de 2015, Art. 2.2.6.1.8, mod. Decreto 1607 de 2024), el sistema utiliza PIIP (antes SUIFP/SUIFP-SGR), SSEC (antes SMSCE/GESPROY), SPGR y SECOP II.',
    ],
    callout: {
      kind: 'warn',
      title: 'Advertencias metodológicas obligatorias',
      body:
        '1) El asistente y el motor normativo operan con corte documental al 15 de julio de 2025 y NO mantienen sincronización en vivo con Diario Oficial ni SUIN-Juriscol. 2) El Manual Conceptual MGA (DNP, julio de 2015) se encuentra marcado como BORRADOR y se usa solo como referencia conceptual. 3) Los textos marcados como [PENDIENTE VERIFICACIÓN 2025] (reglas literales del Acuerdo Único CR 2025 sobre tope 80%, corte de 15 días, disparador PAC 30% y suspensión automática del reloj de prórroga) requieren cotejo oficial antes de adoptarse como causal sancionatoria definitiva. 4) Nunca se cita el derogado Decreto 1082 de 2015 Art. 2.2.4.1.1.6.1; rige el Decreto 1821 de 2020 Art. 1.2.1.2.22.',
    },
  },
  {
    id: 'acceso-roles',
    number: '2',
    title: 'Acceso institucional, roles y segregación de funciones (SoD)',
    summary:
      'El ingreso requiere cuenta Google con correo verificado mediante Firebase Authentication. Los permisos no dependen del navegador: se validan en el servidor y en las reglas de seguridad de Firestore.',
    bullets: [
      'Primera sesión: al ingresar por primera vez, el perfil queda registrado y sujeto a asignación o activación de rol por el Ordenador del Gasto administrador.',
      'No concurrencia: Supervisión e Interventoría no pueden duplicar funciones sobre las mismas obligaciones. Cuando existe interventoría externa, su concepto técnico prevalece.',
      'Prohibición de órdenes verbales: toda instrucción debe quedar por escrito; cualquier excepción operativa exige constancia escrita posterior registrada en la vista de Gobernanza.',
      'Cierre de sesión: utilice el botón "Salir" en la barra superior, especialmente en equipos compartidos.',
    ],
    table: {
      headers: ['Rol del sistema', 'Facultades operativas', 'Restricciones y bloqueo SoD'],
      rows: [
        [
          'Ordenador del Gasto',
          'Autoriza pagos, otrosíes, transiciones de etapa, tabla SMMLV, usuarios RBAC y parámetros en system_config.',
          'Bloqueado por concepto DESFAVORABLE vigente del Interventor. No puede editar ni borrar la bitácora SHA-256.',
        ],
        [
          'Interventor Externo',
          'Emite conceptos técnicos vinculantes (FAVORABLE / DESFAVORABLE) y registra observaciones de campo.',
          'No puede autorizar pagos ni modificar configuración. Su concepto desfavorable bloquea giros y otrosíes.',
        ],
        [
          'Supervisor Entidad',
          'Edita datos técnicos, registra contratos/otrosíes, formaliza transiciones permitidas y emite concepto cuando no hay interventoría.',
          'Indelegable. No puede suplantar al Ordenador del Gasto ni eliminar eventos de auditoría.',
        ],
        [
          'Apoyo a la Supervisión',
          'Consulta portafolio, simulador y evidencias; apoya el registro de información de seguimiento.',
          'Sin firma, sin emisión de conceptos vinculantes, sin aprobación de pagos ni transiciones.',
        ],
        [
          'Auditor Externo',
          'Solo lectura de portafolio, reportes exportados, trazabilidad y verificación de integridad SHA-256.',
          'Sin permisos de creación, edición, transición ni cambio de configuración.',
        ],
      ],
    },
  },
  {
    id: 'vistas-flujo',
    number: '3',
    title: 'Recorrido paso a paso por las vistas de la aplicación',
    summary:
      'La barra superior reúne el acceso al Manual de Uso, el Asistente Normativo, el selector de tema claro/oscuro, el indicador de rol activo y las 4 pestañas principales de trabajo.',
    bullets: [
      'Portafolio Ejecutivo: presenta el resumen agregado (BAC, EV, devengado, anticipo en tránsito, bloqueados, alertas PAC y reloj de 6 meses). Permite buscar por BPIN, nombre o entidad y filtrar por etapa, sector, semáforo o "Solo bloqueados". Desde cada fila puede abrir el proyecto en el Simulador EVM o en Gobernanza.',
      'Simulador EVM: permite ajustar avance planificado, avance físico real, costo devengado en obra, anticipo en tránsito, PAC comprometido y parámetros de prórroga (6 + hasta 12 meses y días suspendidos en trámite). Muestra la Curva S interactiva y recalcula métricas en tiempo real sin guardar hasta pulsar Guardar. También permite enviar una consulta precargada al Asistente Normativo.',
      'Gobernanza y Auditoría: centraliza la máquina de estados con compuertas validadas en servidor, el registro de conceptos vinculantes de interventoría/supervisión, órdenes verbales excepcionales, contratos individuales (controlando anticipo <= 50% por contrato), otrosíes/adiciones convertidos a SMMLV de cada vigencia (tope 50%), lista de chequeo ambiental (MADS/CAR, RUNAP/OMEC/POMCA/Ley 2.ª de 1959), cola FIFO de pagos y la verificación criptográfica SHA-256 de la bitácora.',
      'Configuración, CSV y RAG (administración completa solo para Ordenador del Gasto): activa o desactiva el modo estricto (strict_mode), parametriza el corte mensual SSEC (CALENDARIO o HABIL), el delimitador CSV (; o ,), los umbrales EVM, la tabla histórica de SMMLV por año, las cuentas/roles RBAC, la importación/exportación de 22 columnas y el buscador directo sobre el corpus documental local.',
      'Asistente Normativo (RAG): panel lateral que combina el snapshot del proyecto seleccionado con fragmentos recuperados del corpus documental local (PDFs institucionales y reglas SGR). Permite consultar fundamentos legales sin depender de memoria externa.',
    ],
  },
  {
    id: 'motor-evm',
    number: '4',
    title: 'Motor matemático EVM, separación del costo y semáforos',
    summary:
      'Para evitar falsos positivos financieros por anticipos amortizables o compras anticipadas en vivero/bodega, el motor separa estrictamente el costo real devengado del anticipo en tránsito.',
    paragraphs: [
      'Todos los índices de desempeño y pronóstico (CV, CPI, CSI, EAC 1–3, ETC, VAC, TCPI_BAC, TCPI_EAC y Δ_Fisico_Financiero) se calculan exclusivamente sobre ac_devengado_obra. El valor ac_anticipo_transito y la suma ac_total se exhiben aparte como indicadores fiduciarios informativos.',
    ],
    table: {
      headers: ['Indicador', 'Fórmula exacta', 'Regla de borde / nota'],
      rows: [
        ['PV (Valor Planificado)', 'pct_planificado × BAC', 'Si PV <= 0, SPI se reporta como N/A'],
        ['EV (Valor Ganado)', 'pct_fisico_real × BAC', 'Acotado entre 0 y BAC'],
        ['SV / CV', 'SV = EV - PV | CV = EV - ac_devengado', 'En COP; negativo indica retraso o sobrecosto'],
        ['SPI / CPI', 'SPI = EV / PV | CPI = EV / ac_devengado', 'Prevalece texto principal PMBOK 6.ª ed. §7.4.2.2'],
        ['CSI', 'CPI × SPI', 'Índice compuesto de costo-cronograma'],
        ['EAC₁ (Presupuestado)', 'ac_devengado + (BAC - EV)', 'Asume desempeño futuro según línea base'],
        ['EAC₂ (Típico)', 'BAC / CPI', 'N/A si CPI <= 0 o no disponible'],
        ['EAC₃ (Compuesto)', 'ac_devengado + ((BAC - EV) / CSI)', 'N/A si CSI <= 0 o no disponible'],
        ['ETC / VAC (Base EAC₂)', 'ETC = EAC₂ - ac_devengado | VAC = BAC - EAC₂', 'Pronóstico restante y variación al concluir'],
        ['TCPI_BAC', '(BAC - EV) / (BAC - ac_devengado)', 'Si BAC - ac_devengado <= 0: EXCEDIDO / N/A'],
        ['TCPI_EAC (Base EAC₂)', '(BAC - EV) / (EAC₂ - ac_devengado)', 'Si denominador <= 0 o EAC₂ es N/A: N/A'],
        ['Δ Físico–Financiero', 'pct_fisico_real - (ac_devengado / BAC × 100)', 'Expresado en puntos porcentuales (pp)'],
      ],
    },
    secondaryHeading: 'Matriz de semáforos sin zonas muertas (y efecto de strict_mode)',
    secondaryTable: {
      headers: ['Indicador', 'Verde', 'Amarillo', 'Rojo'],
      rows: [
        ['SPI', '>= 1.00', '0.90 a < 1.00', '< 0.90'],
        ['CPI', '>= 1.00', '0.90 a < 1.00', '< 0.90'],
        ['CSI', '> 0.90', '0.80 a 0.90', '< 0.80'],
        [
          'TCPI_BAC / TCPI_EAC',
          '<= 1.05 (ej. 1.02 = Verde; en strict_mode baja a <= 1.00)',
          '1.05 < TCPI <= 1.15 (1.00 < TCPI <= 1.15 en strict_mode)',
          '> 1.15',
        ],
        ['Δ Físico–Financiero', '>= -2.0 pp', '-5.0 pp a < -2.0 pp', '< -5.0 pp'],
      ],
    },
    callout: {
      kind: 'info',
      title: 'Banda de margen operativo en TCPI (1.00, 1.05]',
      body:
        'En modo normal, un TCPI de 1.02 se clasifica como VERDE (margen operativo viable), pero muestra aviso de que requiere sostener eficiencia superior a 1.00. Cuando se activa strict_mode, el techo verde baja a 1.00 y esa banda de margen se desactiva automáticamente (1.02 pasa a AMARILLO).',
    },
  },
  {
    id: 'gobernanza-compuertas',
    number: '5',
    title: 'Compuertas de transición, topes legales y bitácora SHA-256',
    summary:
      'Las transiciones de etapa son validadas de forma dura por el servidor antes de persistirse en Firestore. Cualquier intento bloqueado queda registrado en la bitácora inmutable.',
    table: {
      headers: ['Transición o control', 'Condición obligatoria', 'Efecto si se incumple'],
      rows: [
        [
          'VIABILIZACION → APROBACION',
          'Cuota presupuestal 80/20 cumplida (o habilitación 20% activa), viabilidad vigente (< 6 meses) y sin leyenda "Previo concepto DNP" bloqueante.',
          'Bloqueo duro en servidor con cita legal y registro de auditoría.',
        ],
        [
          'APROBACION → EJECUCION',
          'Sin concepto DESFAVORABLE vigente, sin bloqueo de leyenda DNP, apertura en SECOP II acreditada antes del plazo de 6 meses (o prórroga válida) y requisitos previos.',
          'Bloqueo duro de inicio de ejecución.',
        ],
        [
          'EJECUCION → CIERRE',
          'Sin anticipos en tránsito (ac_anticipo_transito = 0) sin amortizar ni cuentas pendientes.',
          'Bloqueo duro de cierre del proyecto.',
        ],
        [
          'Tope de anticipo (50%)',
          'Calculado sobre el valor individual de cada contrato (NO sobre el BAC total del proyecto).',
          'Alerta y bloqueo si el anticipo supera 50% del contrato (Ley 80/1993 Art. 40 Par.).',
        ],
        [
          'Tope de adiciones (50% SMMLV)',
          'Valor inicial del contrato y cada otrosí se convierten a SMMLV de su respectiva vigencia.',
          'Bloqueo si las adiciones acumuladas superan el 50% en SMMLV.',
        ],
        [
          'Reloj 6 meses + prórroga',
          '6 meses base desde fecha_publicacion_acto; admite hasta 12 meses adicionales (máx. 18 m) y registro de días suspendidos en trámite.',
          'Alerta de liberación automática y etiqueta [PENDIENTE VERIFICACIÓN 2025].',
        ],
        [
          'Disparador PAC > 30%',
          'Si el porcentaje de PAC no comprometido supera 30% (configurable en system_config).',
          'Activa alerta_pac_30 = SI y advertencia de medida preventiva SSEC.',
        ],
        [
          'Bitácora inmutable SHA-256',
          'Cada evento almacena el hash previo y el hash propio calculado sobre su contenido.',
          'El botón "Verificar cadena SHA-256" detecta inmediatamente cualquier alteración o salto.',
        ],
      ],
    },
  },
  {
    id: 'casos-semilla',
    number: '6',
    title: 'Casos semilla para verificación práctica',
    summary:
      'Al inicializar el espacio de trabajo se cargan 3 escenarios de referencia que permiten comprobar el motor matemático y las compuertas normativas.',
    table: {
      headers: ['Caso semilla', 'Datos clave', 'Comportamiento esperado en la app'],
      rows: [
        [
          'Proyecto A — Descalce EVM y prueba anti-maquillaje',
          'BAC $8.000M · PV 62.5% ($5.000M) · EV 40.0% ($3.200M) · ac_devengado $4.000M (50.0%).',
          'CPI = 0.800, SPI = 0.640, CSI = 0.512, TCPI_BAC = 1.200, EAC₂ = $10.000M, VAC = -$2.000M, Δ = -10.0 pp (ROJO). Al sumar $1.200M en anticipo/vivero, los índices devengados NO cambian.',
        ],
        [
          'Proyecto B — Riesgo ambiental y reloj 6 meses',
          'Reforestación protectora (BAC $12.000M). Trámite pendiente ante CAR y publicación de acto con retraso > 10 d.h.',
          'Alerta de plazo de liberación automática, retraso en publicación (15 d.h.), bloqueo por interventoría y alerta PAC > 30% según estado semilla.',
        ],
        [
          'Proyecto C — Conflicto técnico y cierre bienal',
          'Leyenda "Previo concepto DNP", solicitud de otrosí superior al 20% y cercanía al cierre bienal del 31 de marzo.',
          'Bloqueo de inicio por leyenda DNP, alerta jurídica de modificación >= 20% (Ley 80 Art. 16) y alerta de incorporación presupuestal (15 días para 31 de marzo).',
        ],
      ],
    },
  },
  {
    id: 'csv-xlsx',
    number: '7',
    title: 'Importación y exportación SSEC / GESPROY (22 columnas fijas)',
    summary:
      'Desde la pestaña "Configuración, CSV y RAG" puede exportar el portafolio en CSV (UTF-8 con BOM, delimitador ; o ,) o Excel (.xlsx), e importar archivos completos de 22 columnas.',
    paragraphs: [
      'Al importar, la aplicación crea proyectos nuevos para códigos BPIN inexistentes, actualiza los existentes y genera un reporte detallado de creados, actualizados, sin cambios y discrepancias. Por seguridad, la lectura de archivos Excel (.xlsx) está acotada a un máximo de 2 MB, 500 filas y 32 columnas, con fórmulas/HTML desactivados y filtrado de claves peligrosas.',
    ],
    table: {
      headers: ['#', 'Columna fija (orden obligatorio)', 'Regla / formato'],
      rows: [
        ['1', 'codigo_bpin', 'Identificador único del proyecto en PIIP'],
        ['2', 'nombre_proyecto', 'Denominación oficial aprobada'],
        ['3', 'entidad_ejecutora', 'Entidad ejecutora designada'],
        ['4', 'mes_corte', 'Periodo reportado (YYYY-MM)'],
        ['5', 'bac_cop', 'Presupuesto total BAC en COP'],
        ['6', 'pct_planificado', 'Avance planificado acumulado (0–100)'],
        ['7', 'pct_fisico_real', 'Avance físico real verificado (0–100)'],
        ['8', 'ev_cop', 'Valor ganado EV en COP'],
        ['9', 'ac_devengado_cop', 'Costo real devengado en obra/servicio (COP)'],
        ['10', 'ac_anticipo_cop', 'Anticipos en tránsito / bodega-vivero (COP)'],
        ['11', 'cpi', 'EV / ac_devengado_cop (3 dec. o N/A)'],
        ['12', 'spi', 'EV / PV (3 dec. o N/A)'],
        ['13', 'csi', 'CPI × SPI (3 dec. o N/A)'],
        ['14', 'tcpi_bac', '(BAC - EV) / (BAC - ac_devengado_cop) o EXCEDIDO / N/A'],
        ['15', 'tcpi_eac', '(BAC - EV) / (EAC₂ - ac_devengado_cop) o N/A'],
        ['16', 'eac_2_tipico', 'BAC / CPI en COP o N/A'],
        ['17', 'vac_cop', 'BAC - eac_2_tipico en COP o N/A'],
        ['18', 'delta_fisico_financiero', 'pct_fisico_real - (ac_devengado / BAC × 100) en pp'],
        ['19', 'estado_semaforo', 'VERDE | AMARILLO | ROJO'],
        ['20', 'bloqueo_interventoria', 'SI | NO'],
        ['21', 'alerta_pac_30', 'SI | NO'],
        ['22', 'observacion', 'Justificación ejecutiva, alertas o salvedades'],
      ],
    },
  },
  {
    id: 'plazos-soporte',
    number: '8',
    title: 'Plazos fatales de referencia y solución de problemas',
    summary:
      'Resumen rápido de los términos legales aplicados por el sistema y respuestas a situaciones operativas frecuentes.',
    table: {
      headers: ['Hito legal', 'Plazo y tipo de día', 'Fuente normativa principal'],
      rows: [
        ['Viabilidad y registro (general / MADS-CTeI-Paz)', '12 d.h. / 3 d.h.', 'Dec. 1821/2020 Art. 1.2.1.2.8'],
        ['Vigencia de viabilidad antes de aprobación', '6 meses calendario', 'Acuerdo Único CR Arts. 4.4.1–4.4.2'],
        ['Publicación del acto desde firma', '10 d.h.', 'Dec. 1821/2020 Art. 1.2.1.2.30'],
        ['Aceptación del ejecutor designado', '15 d.cal.', 'Acuerdo Único CR Art. 4.4.4'],
        ['Liberación automática (base + prórroga máx.)', '6 m base + hasta 12 m', 'Ley 2056/2020 Art. 37; Dec. 1821/2020 Art. 1.2.1.2.22; Acuerdo Único Art. 4.5.2.7'],
        ['Reporte mensual SSEC / GESPROY', 'Primeros 15 días (CALENDARIO por defecto / HABIL)', 'Dec. 1082/2015 Arts. 2.2.4.2.1.4 y 2.2.4.2.4.1 Par.'],
        ['Cierre presupuestal nuevo bienio (territoriales)', 'Hasta el 31 de marzo', 'Dec. 1821/2020 Arts. 2.1.1.7.3 y 2.1.1.8.5'],
        ['Liquidación bilateral / unilateral / residual', '4 m / 2 m / 2 años', 'Ley 1150/2007 Art. 11'],
        ['Cierre del proyecto de inversión SGR', '6 meses tras terminación física', 'Dec. 1082/2015 Art. 2.2.4.2.6.1'],
      ],
    },
    bullets: [
      'No puedo ingresar: confirme que su cuenta Google tenga correo verificado y que el Ordenador del Gasto haya dejado activo su perfil.',
      'Botón bloqueado o mensaje de permiso denegado: verifique su rol en la cabecera superior (por ejemplo, Apoyo a la Supervisión y Auditor Externo no pueden aprobar transiciones ni editar configuración).',
      'Transición rechazada por el servidor: revise el aviso en pantalla y la pestaña Gobernanza para identificar la compuerta activa (concepto desfavorable, leyenda DNP, reloj de 6 meses, cuota 80/20 o anticipo sin amortizar).',
      'Error al importar archivo .xlsx: compruebe que el archivo pese menos de 2 MB, tenga hasta 500 filas y conserve exactamente las 22 columnas en el orden indicado (o use CSV UTF-8).',
      'Asistente sin respuesta en línea: verifique que la clave del servicio de IA esté configurada en el servidor; aun sin modelo generativo, puede usar el buscador RAG local en la pestaña "Configuración, CSV y RAG" para consultar fragmentos exactos de los PDFs cargados.',
      'Seguridad recomendada antes de despliegue masivo: revise y ajuste las reglas de seguridad de Firestore según la estructura definitiva de roles de su entidad y tenga en cuenta las mitigaciones aplicadas a la dependencia xlsx@0.18.5.',
    ],
  },
];

export const MANUAL_SSEC_HEADER_LINE = SSEC_HEADERS.join(' | ');

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderHtmlTable(table: ManualTable): string {
  const head = table.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('');
  const body = table.rows
    .map(
      (row) =>
        `<tr>${row
          .map((cell, idx) => `<td class="${idx === 0 ? 'col-first' : ''}">${escapeHtml(cell)}</td>`)
          .join('')}</tr>`,
    )
    .join('');
  return `<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

export function generateManualHtml(): string {
  const toc = MANUAL_SECTIONS.map(
    (s) =>
      `<li><a href="#sec-${escapeHtml(s.id)}"><strong>${escapeHtml(s.number)}.</strong> ${escapeHtml(s.title)}</a></li>`,
  ).join('');

  const sectionsHtml = MANUAL_SECTIONS.map((s) => {
    const paragraphs = (s.paragraphs ?? []).map((p) => `<p>${escapeHtml(p)}</p>`).join('');
    const bullets = s.bullets?.length
      ? `<ul>${s.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>`
      : '';
    const callout = s.callout
      ? `<div class="callout callout-${s.callout.kind}"><strong>${escapeHtml(s.callout.title)}:</strong> ${escapeHtml(s.callout.body)}</div>`
      : '';
    const table = s.table ? renderHtmlTable(s.table) : '';
    const secondary = s.secondaryTable
      ? `${s.secondaryHeading ? `<h3>${escapeHtml(s.secondaryHeading)}</h3>` : ''}${renderHtmlTable(s.secondaryTable)}`
      : '';

    return `
      <section id="sec-${escapeHtml(s.id)}" class="section">
        <div class="section-head">
          <span class="sec-num">${escapeHtml(s.number)}</span>
          <h2>${escapeHtml(s.title)}</h2>
        </div>
        <p class="summary">${escapeHtml(s.summary)}</p>
        ${paragraphs}
        ${callout}
        ${table}
        ${secondary}
        ${bullets}
      </section>
    `;
  }).join('');

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(MANUAL_META.title)}</title>
  <style>
    :root { --navy: #0f172a; --blue: #1e3a8a; --border: #cbd5e1; --bg: #f8fafc; --text: #1e293b; --muted: #475569; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: "Segoe UI", system-ui, -apple-system, sans-serif; color: var(--text); background: #fff; line-height: 1.55; font-size: 13px; }
    .cover { background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%); color: #fff; padding: 48px 40px 40px; }
    .cover-kicker { font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase; opacity: 0.85; font-weight: 600; margin-bottom: 12px; }
    .cover h1 { margin: 0 0 10px; font-size: 28px; line-height: 1.2; letter-spacing: -0.02em; }
    .cover p { margin: 0 0 24px; max-width: 760px; font-size: 14px; opacity: 0.92; }
    .meta-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; border-top: 1px solid rgba(255,255,255,0.22); padding-top: 16px; }
    .meta-item { font-size: 11.5px; }
    .meta-item span { display: block; opacity: 0.72; text-transform: uppercase; letter-spacing: 0.06em; font-size: 10px; }
    .container { max-width: 960px; margin: 0 auto; padding: 28px 36px 56px; }
    .toc { background: var(--bg); border: 1px solid var(--border); border-radius: 8px; padding: 18px 22px; margin-bottom: 28px; }
    .toc h2 { margin: 0 0 10px; font-size: 13px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--blue); }
    .toc ol { margin: 0; padding-left: 0; list-style: none; display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 6px 20px; }
    .toc a { color: var(--navy); text-decoration: none; font-size: 12.5px; }
    .toc a:hover { color: var(--blue); text-decoration: underline; }
    .section { margin-bottom: 30px; page-break-inside: avoid; }
    .section-head { display: flex; align-items: center; gap: 10px; border-bottom: 2px solid var(--navy); padding-bottom: 6px; margin-bottom: 12px; }
    .sec-num { display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; border-radius: 4px; background: var(--blue); color: #fff; font-weight: 700; font-size: 12px; flex-shrink: 0; }
    h2 { margin: 0; font-size: 17px; color: var(--navy); }
    h3 { margin: 16px 0 8px; font-size: 13px; color: var(--blue); text-transform: uppercase; letter-spacing: 0.04em; }
    .summary { font-weight: 500; color: var(--navy); margin: 0 0 10px; }
    p { margin: 0 0 10px; }
    ul { margin: 10px 0 0; padding-left: 18px; }
    li { margin-bottom: 6px; }
    .callout { border-radius: 6px; padding: 12px 14px; margin: 12px 0; font-size: 12px; border-left: 4px solid; }
    .callout-warn { background: #fffbeb; border-color: #d97706; color: #78350f; }
    .callout-info { background: #eff6ff; border-color: #1e3a8a; color: #1e3a8a; }
    table { width: 100%; border-collapse: collapse; margin: 12px 0 6px; font-size: 11.5px; }
    th { background: var(--navy); color: #fff; text-align: left; padding: 7px 9px; font-weight: 600; border: 1px solid var(--navy); }
    td { padding: 7px 9px; border: 1px solid var(--border); vertical-align: top; }
    tr:nth-child(even) td { background: #f8fafc; }
    .col-first { font-weight: 600; color: var(--navy); }
    .header-line { background: #f1f5f9; border: 1px solid var(--border); border-radius: 6px; padding: 10px 12px; font-family: ui-monospace, Menlo, monospace; font-size: 10.5px; word-break: break-word; margin-top: 10px; }
    footer { border-top: 1px solid var(--border); margin-top: 32px; padding-top: 14px; font-size: 11px; color: var(--muted); display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
    @media print {
      body { font-size: 11px; }
      .cover { -webkit-print-color-adjust: exact; print-color-adjust: exact; padding: 28px 28px 24px; }
      th, .sec-num, .callout { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .container { padding: 20px 24px; }
      .toc { page-break-after: always; }
      .section { page-break-inside: auto; }
      tr { page-break-inside: avoid; }
    }
  </style>
</head>
<body>
  <header class="cover">
    <div class="cover-kicker">Documentación Institucional · República de Colombia · SGR / PGN</div>
    <h1>${escapeHtml(MANUAL_META.title)}</h1>
    <p>${escapeHtml(MANUAL_META.subtitle)}</p>
    <div class="meta-grid">
      <div class="meta-item"><span>Versión</span>${escapeHtml(MANUAL_META.version)}</div>
      <div class="meta-item"><span>Corte Normativo Local</span>${escapeHtml(MANUAL_META.normativeCutoff)}</div>
      <div class="meta-item"><span>Fecha de Emisión</span>${escapeHtml(MANUAL_META.documentDate)}</div>
      <div class="meta-item"><span>Destinatarios</span>${escapeHtml(MANUAL_META.audience)}</div>
    </div>
  </header>
  <main class="container">
    <nav class="toc">
      <h2>Índice de contenido</h2>
      <ol>${toc}</ol>
    </nav>
    ${sectionsHtml}
    <div class="section">
      <h3>Encabezado exacto de las 22 columnas (referencia rápida)</h3>
      <div class="header-line">${escapeHtml(MANUAL_SSEC_HEADER_LINE)}</div>
    </div>
    <footer>
      <span>SGR-Control Pro · Manual de Uso v${escapeHtml(MANUAL_META.version)}</span>
      <span>Sin sincronización en vivo con Diario Oficial / SUIN-Juriscol · Corte documental ${escapeHtml(MANUAL_META.normativeCutoff)}</span>
    </footer>
  </main>
</body>
</html>`;
}

function renderMarkdownTable(table: ManualTable): string {
  const head = `| ${table.headers.join(' | ')} |`;
  const sep = `| ${table.headers.map(() => '---').join(' | ')} |`;
  const rows = table.rows.map((r) => `| ${r.map((c) => c.replace(/\|/g, '\\|')).join(' | ')} |`).join('\n');
  return `${head}\n${sep}\n${rows}`;
}

export function generateManualMarkdown(): string {
  const lines: string[] = [
    `# ${MANUAL_META.title}`,
    '',
    `> ${MANUAL_META.subtitle}`,
    `> **Versión:** ${MANUAL_META.version} · **Corte normativo local:** ${MANUAL_META.normativeCutoff} · **Fecha de emisión:** ${MANUAL_META.documentDate}`,
    `> **Destinatarios:** ${MANUAL_META.audience}`,
    '',
    '## Índice',
    '',
    ...MANUAL_SECTIONS.map((s) => `${s.number}. [${s.title}](#${s.number}-${s.id})`),
    '',
    '---',
    '',
  ];

  for (const s of MANUAL_SECTIONS) {
    lines.push(`## ${s.number}. ${s.title}`, '', s.summary, '');
    for (const p of s.paragraphs ?? []) {
      lines.push(p, '');
    }
    if (s.callout) {
      lines.push(`> **${s.callout.title}:** ${s.callout.body}`, '');
    }
    if (s.table) {
      lines.push(renderMarkdownTable(s.table), '');
    }
    if (s.secondaryTable) {
      if (s.secondaryHeading) lines.push(`### ${s.secondaryHeading}`, '');
      lines.push(renderMarkdownTable(s.secondaryTable), '');
    }
    if (s.bullets?.length) {
      for (const b of s.bullets) lines.push(`- ${b}`);
      lines.push('');
    }
  }

  lines.push(
    '### Encabezado exacto de las 22 columnas',
    '',
    '```text',
    MANUAL_SSEC_HEADER_LINE,
    '```',
    '',
  );

  return lines.join('\n');
}

function triggerBlobDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadManualHtml(): void {
  const html = generateManualHtml();
  triggerBlobDownload(html, 'Manual_Uso_SGR-Control_Pro_v2.html', 'text/html;charset=utf-8');
}

export function downloadManualMarkdown(): void {
  const md = generateManualMarkdown();
  triggerBlobDownload(md, 'Manual_Uso_SGR-Control_Pro_v2.md', 'text/markdown;charset=utf-8');
}

export function printManualPdf(): void {
  const html = generateManualHtml();
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.srcdoc = html;

  const cleanup = () => {
    setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 1500);
  };

  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      cleanup();
    }
  };

  document.body.appendChild(iframe);
}
