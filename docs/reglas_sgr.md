# Especificación Normativa y Reglas de Negocio — SGR-Control Pro (v2.0)

> **Fuente Única de Verdad (SSOT):** Este documento rige de manera estricta el motor de cumplimiento, la máquina de estados, la matriz de roles y segregación de funciones (RBAC/SoD), los plazos fatales, el motor de Valor Ganado (EVM), la exportación regulatoria y el conocimiento base del asistente normativo de **SGR-Control Pro**.  
> **Versión:** `2.0` (Blindada)  
> **Fecha de corte normativo:** `2026-12-28`  
> **Ámbito:** Proyectos de inversión pública en Colombia financiados con **Sistema General de Regalías (SGR)** y **Presupuesto General de la Nación (PGN)**, con enfoque sectorial en proyectos ambientales y forestales.

---

## 0. Convenciones de Vigencia, Plataformas Oficiales y Advertencias Metodológicas

### 0.1 Plataformas Vigentes vs. Alias Históricos (Legacy)
A la fecha de corte (`2026-12-28`), el plazo transitorio de migración hacia la **PIIP** establecido en el **Decreto 1082 de 2015, Art. 2.2.6.1.8 Parágrafo transitorio** (adicionado por el **Art. 1 del Decreto 1607 de 2024** — fecha límite `30 de junio de 2026`) **ya venció**. Por tanto, en la interfaz, base de datos y reportes de SGR-Control Pro deben usarse las denominaciones vigentes:

| Denominación Vigente (Usar como primaria) | Alias Histórico / Legacy (Solo referencia cruzada) | Base Normativa |
| :--- | :--- | :--- |
| **SSEC** (Sistema de Seguimiento, Evaluación y Control) | SMSCE / GESPROY | Decreto 1821 de 2020, Art. 1.2.10.1.3; Ley 2056 de 2020 |
| **PIIP** (Plataforma Integrada de Inversión Pública) | SUIFP / SUIFP-SGR | Decreto 1082 de 2015, Art. 2.2.6.1.8 (Dec. 1607 de 2024) |
| **SPGR** (Sistema de Presupuesto y Giro de Regalías) | — | Decreto 1082 de 2015, Art. 2.2.4.1.2.2.5 / Decreto 1821 de 2020, Art. 1.2.1.2.24 |
| **SECOP II** (Sistema Electrónico para la Contratación Pública) | SECOP I (contratos antiguos) | Ley 1150 de 2007, Art. 3; Decreto 1082 de 2015, Art. 2.2.1.1.1.7.1 |

### 0.2 Advertencias Metodológicas Obligatorias
1. **Manual Conceptual MGA (DNP, v1.0, julio de 2015):** El ejemplar de referencia se encuentra marcado como **"BORRADOR"**. Se utiliza únicamente como base conceptual de formulación (cadena de valor, EDT/WBS, árbol de problemas/objetivos, indicadores de producto y gestión); nunca se cita como norma coercitiva de plazos.
2. **PMBOK 6.ª Edición — Errata tipográfica en Tabla 7-1 (p. 267):** La edición en español intercambia por error de traducción las descripciones textuales de `CPI` y `SPI` en la Tabla 7-1. El motor matemático sigue **estrictamente** las definiciones y fórmulas del texto normativo principal de la **Sección 7.4.2.2 (pp. 262–266)**:
   - `CPI = EV / AC` (eficiencia de **costo**).
   - `SPI = EV / PV` (eficiencia de **cronograma**).
3. **Artículos del Acuerdo Único pendientes de cotejo textual final:** Los subartículos operativos `4.2.3`, `4.2.4` y `4.4.3` provenientes del borrador previo quedan **marcados como `[PENDIENTE VERIFICACIÓN 2025]`** y no deben mostrarse como citas definitivas hasta su contraste literal con el Acuerdo Único de la Comisión Rectora actualizado al `15 de julio de 2025`.
4. **Cómputo de días hábiles en Colombia:** Todo plazo expresado en días hábiles (`d.h.`) debe excluir sábados, domingos y festivos nacionales colombianos aplicando la **Ley 51 de 1983 (Ley Emiliani)** y festivos fijos/móviles (Pascua). Los plazos en días calendario (`d.cal.`) corren de forma continua.

---

## Bloque 1: Tabla de Plazos Legales y Fatales

### 1.1 Ciclo de Inversión y Control SGR

| Hito / Obligación | Plazo Legal | Tipo de Día | Evento Disparador (`fecha_inicio_reloj`) | Efecto / Regla Especial | Fundamento Legal |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Viabilidad y registro de proyecto (Regla general)** | `12` días | `HABIL` | Radicación completa en PIIP / instancia competente | Devolución si faltan requisitos | Decreto 1821 de 2020, Art. 1.2.1.2.8 |
| **Viabilidad y registro (MADS, OCAD CTeI, OCAD Paz)** | `3` días | `HABIL` | Recepción de solicitud verificada en instancia ambiental/especial | Flujo prioritario para proyectos ambientales/paz/CTeI | Decreto 1821 de 2020, Art. 1.2.1.2.8 |
| **Vigencia de viabilidad/priorización antes de aprobación** | `6` meses | `CALENDARIO` | Registro en estado viable/priorizado | Caduca priorización si no se aprueba | Acuerdo Único CR (act. 15-Jul-2025), Arts. 4.4.1–4.4.2 / 4.1.1.3 |
| **Aceptación de designación como ejecutor** | `15` días | `CALENDARIO` | Comunicación formal de designación por OCAD/entidad | Sin aceptación no inicia ejecución | Acuerdo Único CR (act. 15-Jul-2025), Art. 4.4.4 |
| **Liberación automática de recursos (plazo fatal)** | `6` meses | `CALENDARIO` | **Publicación** del acto administrativo de aprobación (regla anti-retraso abajo) | Liberación automática si no se cumplen requisitos previos al inicio y apertura de contratación. **Acreditación de apertura: prevalece SECOP sobre aplicativo DNP** | Ley 2056 de 2020, Art. 37; Decreto 1821 de 2020, Art. 1.2.1.2.22; Acuerdo Único CR, Arts. 4.5.2.1–4.5.2.8 |
| **Regla anti-retraso de publicación del acto de aprobación** | `10` días | `HABIL` | **`fecha_firma_acto`** de aprobación | Si `fecha_publicacion_acto` supera `fecha_firma_acto + 10 d.h.`, el reloj de los 6 meses debe alertar sobre incumplimiento y **guardar ambas fechas** para auditoría | Decreto 1821 de 2020, Art. 1.2.1.2.30 |
| **Prórroga al plazo de liberación automática** | Hasta `12` meses adicionales | `CALENDARIO` | Solicitud motivada **antes** del vencimiento de los 6 meses iniciales | **Suspende** el reloj mientras se tramita y **reanuda** el saldo restante si se niega `[PENDIENTE VERIFICACIÓN 2025]` | Acuerdo Único CR (act. 15-Jul-2025), Art. 4.5.2.7 |
| **Decisión sobre solicitud de prórroga** | `30` días | `CALENDARIO` | Radicación de la solicitud de prórroga | Resuelve OCAD o entidad que aprobó | Acuerdo Único CR (act. 15-Jul-2025), Art. 4.5.2.7 |
| **Cargue de acto de prórroga / liberación en plataforma** | `10` días (`3` d.h. para actos de liberación) | `HABIL` | Expedición del acto administrativo | Actualización obligatoria en PIIP/SSEC | Acuerdo Único CR (act. 15-Jul-2025), Arts. 4.5.2.1 (`3 d.h.`) y 4.5.2.7 (`10 d.h.`) |
| **Devolución de solicitud de ajuste por incompletitud** | `3` días | `HABIL` | Radicación de ajuste en plataforma | Se devuelve con observaciones específicas | Acuerdo Único CR (act. 15-Jul-2025), Art. 4.5.1.1 |
| **Concepto técnico sobre ajuste** | `12` días | `HABIL` | Radicación completa del ajuste | Previo a decisión del órgano competente | Acuerdo Único CR (act. 15-Jul-2025), Art. 4.5.1.2 |
| **Reporte mensual de seguimiento SSEC / GESPROY** | Primeros `15` días de cada mes | **`CALENDARIO` (default)** / parametrizable `HABIL` | Inicio de cada mes calendario siguiente al corte | Rige por `system_config.tipo_dia_corte_mensual`. Omisión activa riesgo de medida preventiva/suspensión de giros SPGR | Decreto 1082 de 2015, Arts. 2.2.4.2.1.4 y 2.2.4.2.4.1 Par. |
| **Cierre presupuestal / incorporación saldos nuevo bienio (Territoriales)** | Hasta el `31 de marzo` | Fecha fija | Primer año del nuevo bienio SGR | Exige decreto de incorporación presupuestal (alcalde/gobernador) | Decreto 1821 de 2020, Arts. 2.1.1.7.3 y 2.1.1.8.5 |
| **Cierre presupuestal nuevo bienio (Entidades no territoriales)** | Primeros `10` días | `HABIL` / `CALENDARIO` según acto | Inicio del nuevo bienio SGR | Resolución de incorporación saldos no ejecutados | Decreto 1821 de 2020, Art. 2.1.1.7.3 |
| **Cierre del proyecto de inversión SGR** | `6` meses | `CALENDARIO` | Terminación física de actividades del proyecto | Acto administrativo de cierre reportado a OCAD y SSEC | Decreto 1082 de 2015, Art. 2.2.4.2.6.1 |

> **Nota sobre `tipo_dia_corte_mensual`:** Como el Decreto 1082 de 2015 (Arts. 2.2.4.2.1.4 y 2.2.4.2.4.1 Par.) señala *"dentro de los 15 primeros días de cada mes"* sin calificar explícitamente si son calendario o hábiles, **SGR-Control Pro** adopta **`CALENDARIO`** como valor por defecto (criterio más conservador y seguro frente a suspensiones preventivas de giro en SPGR). El parámetro permanece editable en `system_config.tipo_dia_corte_mensual: 'CALENDARIO' | 'HABIL'` para ajustarse a cualquier circular interpretativa del DNP. Asimismo, la redacción literal en el Acuerdo Único CR (act. `15-jul-2025`) para el tope `80%`, la regla de `15 primeros días`, el disparador `PAC 30%` y la suspensión automática del reloj de prórroga permanece marcada como **`[PENDIENTE VERIFICACIÓN 2025]`**.

### 1.2 Contratación Estatal, Supervisión, Interventoría y Liquidación

| Hito / Obligación | Plazo Legal | Tipo de Día | Evento Disparador | Fundamento Legal |
| :--- | :--- | :--- | :--- | :--- |
| **Publicidad de documentos contractuales en SECOP II** | `3` días | `CALENDARIO` (o `HABIL` según práctica CCE) | Expedición del acto o suscripción del documento | Decreto 1082 de 2015, Art. 2.2.1.1.1.7.1 |
| **Remisión de documentos físicos suscritos para publicación SECOP II** | Día hábil siguiente | `HABIL` | Producción del documento físico | Manual CCE-GCO-MA-03 V:1 (28-11-2024), Num. 3.1.1.xii |
| **Aviso previo para cesión o terminación anticipada** | Mínimo `5` días | `CALENDARIO` / previo a fecha prevista | Solicitud / necesidad contractual | Manual CCE-GCO-MA-03 V:1, Num. 3.1.1.xviii |
| **Aviso previo para prórroga o adición contractual** | Mínimo `10` días | `CALENDARIO` / previo a vencimiento | Vencimiento del contrato | Manual CCE-GCO-MA-03 V:1, Num. 3.1.1.xix |
| **Notificación al garante sobre modificación sin ampliación de garantía** | `10` días | `CALENDARIO` / siguientes | Suscripción de la modificación | Manual CCE-GCO-MA-03 V:1, Num. 3.1.2.v |
| **Revisión periódica de calidad de obras/bienes/servicios** | Cada `6` meses | `CALENDARIO` | Recibo / durante vigencia de garantías | Ley 80 de 1993, Art. 4 Num. 4 |
| **Silencio administrativo positivo en peticiones contractuales** | `3` meses | `CALENDARIO` | Radicación de solicitud del contratista en ejecución | Ley 80 de 1993, Art. 25 Num. 16 |
| **Reporte de contratos, multas y sanciones a Cámaras de Comercio (RUP)** | Mensual | Periodo mensual | Firmeza del acto sancionatorio (permanencia de multas: **`1` año**) | Ley 1150 de 2007, Art. 6.2; Decreto 1082 de 2015, Art. 2.2.1.1.1.5.7 |
| **Liquidación bilateral de contratos** | `4` meses | `CALENDARIO` | Expiración del plazo o acto de terminación (salvo pacto distinto) | Ley 1150 de 2007, Art. 11 |
| **Liquidación unilateral** | `2` meses | `CALENDARIO` | Vencimiento del término bilateral sin acuerdo | Ley 1150 de 2007, Art. 11 |
| **Término residual de liquidación (mutuo acuerdo o unilateral)** | `2` años | `CALENDARIO` | Vencimiento de los 4 + 2 meses anteriores | Ley 1150 de 2007, Art. 11 |
| **Publicación del acta de liquidación firmada en SECOP** | `3` días | `HABIL` | Firma por todas las partes | Manual CCE-GCO-MA-03 V:1, Num. 7.1 |
| **Estabilidad y calidad de la obra (mínimo / excepción técnica)** | `5` años (mín. `1` año con justificación técnica) | `CALENDARIO` | Acta de recibo a satisfacción | Decreto 1082 de 2015, Art. 2.2.1.2.3.1.14 |
| **Estabilidad / calidad en contratos de interventoría** | Igual al contrato principal | `CALENDARIO` | Vigencia del amparo del contrato vigilado | Decreto 1082 de 2015, Art. 2.2.1.2.3.1.15; Ley 1474 de 2011, Art. 85 |

---

## Bloque 2: Matriz RBAC, Segregación de Funciones (SoD) y Responsabilidad Solidaria

### 2.1 Roles del Sistema y Restricciones Legales

| Rol | Vínculo Legal | Facultades Principales en SGR-Control Pro | Prohibiciones / Restricciones SoD | Base Legal |
| :--- | :--- | :--- | :--- | :--- |
| **`SUPERVISOR`** | **Servidor público** (no puede ser contratista) | Vigilancia técnica, administrativa, financiera, contable y jurídica cuando no se requiere interventoría; radicación de informes; requerimiento escrito al contratista; verificación de pagos/seguridad social/inclusión laboral. | **Indelegable**. Prohibido modificar contratos, suscribir adiciones/prórrogas sin competencia, dar órdenes verbales o recibir obra inconclusa. **No concurrente** con `INTERVENTOR` salvo división expresa y escrita sin duplicidad. | Ley 1474 de 2011, Arts. 83–84; Decreto 1821 de 2020, Art. 1.2.1.2.12; CCE-GCO-MA-03 V:1, Nums. 1.2, 1.6, 3.3.ii, 4.3 |
| **`INTERVENTOR`** | **Persona natural o jurídica externa** (contrato de consultoría / concurso de méritos o mínima cuantía) | Seguimiento técnico especializado (y administrativo/financiero/jurídico si el contrato lo dispone). **Emite concepto técnico vinculante de recibo, pago o modificación.** | **Autonomía e independencia** frente al contratista y la entidad. Inhabilidad de **5 años** por omitir información de incumplimiento o corrupción. Responsabilidad civil, fiscal, penal y disciplinaria solidaria. | Ley 80 de 1993, Arts. 8.1.k (mod. Ley 1474 Art. 84 Par. 2), 32.1–2, 53; Ley 1474 de 2011, Arts. 82–84; CCE-GCO-MA-03 V:1, Nums. 1.2, 2.2, 2.4 |
| **`APOYO_SUPERVISION`** | Servidor público o contratista de prestación de servicios | Cargar borradores de actas, soportes SECOP II, registros de avance físico y evidencias; proyectar informes para revisión. | **Solo carga borradores.** No puede aprobar pagos, no puede firmar actas definitivas, no puede emitir conceptos de modificación ni sustituir la vigilancia del Supervisor. | CCE-GCO-MA-03 V:1, Nums. 1.2.3, 2.3, 3.2, 3.2.1 |
| **`ORDENADOR_GASTO`** | Representante legal o delegado directivo/ejecutivo | Ordenar apertura contractual, suscribir contratos/otrosíes/suspensiones, designar supervisor, aprobar liberación/prórroga (cuando aplique), autorizar orden de pago **SPGR**. | **Bloqueado** si existe concepto técnico desfavorable vigente del `INTERVENTOR`. La delegación **no exonera** del deber de control y vigilancia. Responde solidariamente si ignora alertas oportunas. | Ley 80 de 1993, Arts. 11–12; Ley 1150 de 2007, Art. 21; Ley 1474 de 2011, Art. 84 Par. 3; Decreto 1082 de 2015, Art. 2.2.4.1.2.2.14; CCE-GCO-MA-03 V:1, Num. 2.4 |

### 2.2 Matriz de Permisos por Acción Crítica (SoD)

| Acción Crítica | `SUPERVISOR` | `INTERVENTOR` | `APOYO_SUPERVISION` | `ORDENADOR_GASTO` | Regla de Validación en Backend |
| :--- | :---: | :---: | :---: | :---: | :--- |
| Cargar borrador de avance físico / soporte | ✅ | ✅ | ✅ | ❌ | Queda en estado `BORRADOR` hasta validación técnica |
| Emitir concepto técnico favorable / desfavorable | ✅ *(sin interventoría)* | ✅ *(prevalente)* | ❌ | ❌ | Si hay interventoría externa, prevalece concepto `INTERVENTOR` |
| Aprobar pago parcial / orden de giro SPGR | Aprobar visto bueno *(sin int.)* | Concepto previo obligatorio | ❌ | Ejecutar orden de pago | **Hard-block** si concepto `INTERVENTOR == DESFAVORABLE`, falta seguridad social o falta soporte Dec. 0287/2026 |
| Aprobar otrosí / adición / prórroga contractual | Concepto/Justificación | Concepto técnico | ❌ | Suscribir acto | Requiere alerta previa de 10 d. y verificación tope 50% (Ley 80 Art. 40 Par.) |
| Registrar orden verbal excepcional | Registrar + justificar | Registrar + justificar | ❌ | ❌ | Solo válida con **constancia escrita posterior obligatoria** (excepción CCE 3.7 / Ley 1150 Art. 13 mod. Ley 2195 Art. 53) |
| Modificar umbrales en `system_config` | ❌ | ❌ | ❌ | ✅ *(con traza)* | Todo cambio queda en bitácora inmutable `append-only` |
| Editar/eliminar registros en bitácora de auditoría | ❌ | ❌ | ❌ | ❌ | **Estrictamente prohibido (`append-only` / inmutable)** |

### 2.3 Salvaguarda de Bloqueo Duro por Concepto Desfavorable de Interventoría
- Cuando un proyecto tenga asignado `INTERVENTOR` externo y este registre un concepto **`DESFAVORABLE`** sobre un acta de recibo, cuenta de cobro, desembolso de anticipo o solicitud de otrosí/adición/prórroga:
  1. El backend **bloquea** la transición de estado de pago (`autorizar_giro_spgr`) o aprobación de modificación (`suscribir_otrosi`).
  2. La UI muestra la bandera **`bloqueo_interventoria = TRUE`** con la cita legal (`Ley 80/1993 Art. 53; Ley 1474/2011 Art. 84 Par. 3; CCE-GCO-MA-03 Num. 2.4`).
  3. Cualquier levantamiento exige un nuevo concepto escrito `FAVORABLE` emitido por el mismo `INTERVENTOR` (o resolución de controversia motivada registrada como nuevo evento inmutable sin borrar el concepto previo).

### 2.4 Regla sobre Órdenes Verbales y Prohibición de Concurrencia
- **No órdenes verbales:** Ninguna instrucción de interventoría o supervisión puede impartirse verbalmente (Ley 80/1993 Art. 32.2; CCE-GCO-MA-03 Num. 4.3.viii). *Única excepción operativa:* en situaciones excepcionales donde no pueda cursarse por escrito al instante, se deja constancia escrita posterior indicando la instrucción y la causa que impidió formalizarla oportunamente (CCE-GCO-MA-03 Num. 3.7; Ley 1150/2007 Art. 13 mod. Ley 2195/2022 Art. 53).
- **No concurrencia:** Supervisión e interventoría no pueden superponerse sobre las mismas obligaciones. Si coexisten en un contrato, el registro debe desagregar qué actividades técnicas vigila el `INTERVENTOR` y cuáles administrativas/jurídicas el `SUPERVISOR` (CCE-GCO-MA-03 Nums. 1.6 y 3.3.ii).

---

## Bloque 3: Máquina de Estados y Compuertas de Control Obligatorias

### 3.1 Estados del Ciclo de Vida del Proyecto
`FORMULACION` → `VIABILIZACION` → `APROBACION` → `EJECUCION` → `CIERRE`  
*(Estado terminal alternativo desde `APROBACION` o `EJECUCION`: `LIBERADO_PARCIAL` / `LIBERADO_TOTAL` / `CERRADO_SIN_TERMINACION`)*

### 3.2 Compuertas Obligatorias de Transición (Gateways)

| Transición | Compuertas Obligatorias (Todas deben cumplirse) | Bloqueos Automáticos |
| :--- | :--- | :--- |
| **`FORMULACION → VIABILIZACION`** | 1. Registro en MGA / PIIP con código BPIN.<br>2. Estudios previos según fase (I/II/III).<br>3. Cadena de valor, indicadores de producto/gestión y matriz de riesgos completos.<br>4. Verificación ambiental preliminar (MADS/CAR, RUNAP/OMEC/POMCA/Ley 2a de 1959). | Bloqueo si falta código BPIN o si no se adjunta análisis de restricciones ambientales para proyectos forestales/ambientales. |
| **`VIABILIZACION → APROBACION`** | 1. Concepto de viabilidad favorable en PIIP (`12 d.h.` general / `3 d.h.` MADS-CTeI-Paz).<br>2. Registro en Banco Único de Proyectos (PIIP) vigente (< 6 meses).<br>3. Validación de **tope 80/20** del presupuesto bienal (Dec. 1821 Art. 2.1.1.5.2).<br>4. Si existe leyenda **`"Previo concepto DNP"`**, **NO** puede pasar a ejecución hasta su levantamiento formal en PIIP (Dec. 1082 pp. 200, 205). | Bloqueo duro si `leyenda_previo_concepto_dnp == TRUE` o si excede cuota del 80% sin habilitación del 20% restante en tercer semestre del bienio. |
| **`APROBACION → EJECUCION`** | 1. Acto de aprobación con **`fecha_firma_acto`** y **`fecha_publicacion_acto`** (verificar regla `10 d.h.`).<br>2. Aceptación del ejecutor (`15 d.cal.`).<br>3. Incorporación en **capítulo presupuestal independiente SGR** (Dec. 1821 Art. 2.1.1.7.1) + CDP/CRP en SPGR.<br>4. Permisos/licencias ambientales definitivas en firme.<br>5. Designación formal de `SUPERVISOR` (o contrato de `INTERVENTOR`).<br>6. Garantías aprobadas (incl. RC Extracontractual y 100% buen manejo de anticipo si aplica).<br>7. Apertura de proceso en SECOP II acreditada antes de los `6` meses (o prórroga aprobada). | Bloqueo si `reloj_6m_vencido && !prorroga_aprobada && !apertura_secop_acreditada`. |
| **Compuerta Recurrente de Pago (`EJECUCION`)** | 1. Concepto técnico **no desfavorable** (`INTERVENTOR` o `SUPERVISOR`).<br>2. Acreditación de aportes al Sistema de Seguridad Social Integral, ARL y parafiscales (SENA, ICBF, Cajas) al día (**por cada pago** — Ley 80 Art. 41 mod. Ley 1150 Art. 23).<br>3. Verificación de **permanencia de trabajadores con discapacidad** si otorgó puntaje o condición especial de ejecución (**por cada pago** — Dec. 1082 Arts. 2.2.1.2.4.2.7.4 Par. 3 y .7.5 Par. 2, mod. **Dec. 0287 de 2026**).<br>4. Respeto estricto al **Derecho de Turno (cola FIFO)** de radicación de cuentas completas; solo alterable por interés público motivado por el jefe de entidad (Ley 1150 Art. 19; Ley 80 Art. 4.10).<br>5. Clasificación contable obligatoria en `ac_devengado_obra` vs. `ac_anticipo_transito` (si es anticipo, verificar fiducia Art. 2.2.1.1.2.4.1 y garantía 100%). | Bloqueo duro en cualquiera de los 4 primeros numerales; alerta de auditoría si se salta la cola FIFO sin acto motivado. |
| **`EJECUCION → CIERRE`** | 1. Acta de recibo final / terminación física en PIIP.<br>2. Actas de liquidación bilateral (`4m`) o unilateral (`2m`) publicadas en SECOP II (`3 d.h.`).<br>3. Actualización de garantías de estabilidad (`5 años` / mín. `1 año`).<br>4. Acto administrativo de cierre SGR dentro de los `6` meses siguientes a terminación (Dec. 1082 Art. 2.2.4.2.6.1). | Bloqueo si existen saldos de `ac_anticipo_transito` sin amortizar o pagos pendientes sin liquidación. |

---

## Bloque 4: Ajustes, Liberación Parcial, Topes Fiscales y Control Ambiental

### 4.1 Ajustes y Prórrogas SGR (Acuerdo Único Comisión Rectora act. 15-Jul-2025)
- **Definición de Ajuste:** Modificación que **no cambia el alcance** (objetivo general, objetivos específicos, productos y localización) de un proyecto viabilizado/aprobado (Dec. 1082 Art. 2.2.6.4.4; Dec. 1821 Art. 1.2.1.2.14). Si cambia el alcance, exige formular un **nuevo proyecto**.
- **Tope acumulado de adición SGR:** Las adiciones financiadas con recursos SGR **no pueden superar el `50%`** del valor inicial aprobado por el órgano competente (Acuerdo Único CR, Arts. 4.5.1.1–4.5.1.2.5; concordante con tope contractual del `50%` en SMMLV de Ley 80 Art. 40 Par.).
- **Excepción por redistribución de costos:** Cambios internos entre actividades/rubros que no incrementen el valor total ni alteren metas de producto/alcance no requieren ajuste formal de incremento presupuestal, pero sí registro y trazabilidad en PIIP/SSEC.
- **Términos:** `3 d.h.` devolución por incompletitud; `12 d.h.` concepto técnico.

### 4.2 Liberación Automática y Causales de Liberación Parcial
- **Liberación automática (6 meses):** Aplica cuando no se acrediten los requisitos previos al inicio de ejecución y apertura del proceso contractual dentro de los `6 meses` siguientes a la publicación del acto de aprobación (Ley 2056 Art. 37; Dec. 1821 Art. 1.2.1.2.22; Acuerdo Único Art. 4.5.2.2). **Prevalece la fecha de apertura en SECOP II sobre el registro en el aplicativo DNP.**
- **Causales de Liberación Parcial (Acuerdo Único CR, Art. 4.5.2.3):**
  1. Saldos no ejecutados tras adjudicación o liquidación de contratos.
  2. Imposibilidad sobreviniente de ejecutar un componente o meta específica (p. ej., **negativa definitiva de permiso ambiental/sustracción de reserva por CAR/MADS** — numeral 2.1).
  3. Renuncia motivada de fuentes de cofinanciación o reducción presupuestal debidamente soportada.
  4. Rendimientos financieros o economías de ejecución que deban reintegrarse.
- **Prórroga:** Solicitable **antes** de vencerse el plazo de 6 meses, hasta por **`12 meses` adicionales** (decisión en `30 d.cal.`, cargue en `10 d.h.`). Durante el trámite se **suspende** el conteo del reloj; si se rechaza, se **reanuda** el saldo restante `[PENDIENTE VERIFICACIÓN 2025]`.

### 4.3 Topes Fiscales, Garantías y Disparadores de Control (SGR + Contratación)

| Control / Tope | Regla / Valor Umbral | Efecto en SGR-Control Pro | Fundamento Legal |
| :--- | :--- | :--- | :--- |
| **Tope de aprobación presupuestal 80/20** | Máx. **`80%`** al expedirse el presupuesto bienal; el **`20%`** restante solo en el tercer semestre previa validación de recaudo por Comisión Rectora | Alerta/Bloqueo de aprobación que supere `80%` sin bandera `habilitacion_20_pct == TRUE` | Decreto 1821 de 2020, Art. 2.1.1.5.2 |
| **Tope de anticipo / pago anticipado** | Máx. **`50%`** del valor del respectivo contrato | Bloqueo si `anticipo_pactado > 0.50 * valor_contrato` | Ley 80 de 1993, Art. 40 Par. |
| **Tope de adición contractual** | Máx. **`50%`** del valor inicial expresado en **SMMLV** | Bloqueo si `suma_adiciones_smmlv > 0.50 * valor_inicial_smmlv` | Ley 80 de 1993, Art. 40 Par. |
| **Garantía de buen manejo e inversión del anticipo** | **`100%`** del valor entregado como anticipo (dinero o especie), vigente hasta liquidación o amortización | Compuerta obligatoria antes del primer giro de anticipo | Decreto 1082 de 2015, Art. 2.2.1.2.3.1.10 |
| **Fiducia mercantil / patrimonio autónomo** | Obligatoria para manejo de anticipos en los casos de ley (contratos de obra, licitación pública, etc.) | Verificar contrato de fiducia y aprobación del plan de inversión por Supervisor/Interventor | Decreto 1082 de 2015, Art. 2.2.1.1.2.4.1 |
| **RC Extracontractual (mínimos SMMLV)** | `200` (≤1.500), `300` (1.500–2.500), `400` (2.500–5.000), `500` (5.000–10.000), `5%` (>10.000, tope `75.000` SMMLV) | Validar suficiencia de póliza en compuerta pre-ejecución | Decreto 1082 de 2015, Arts. 2.2.1.2.3.1.8 y 2.2.1.2.3.1.17 |
| **Vigencias Futuras SGR** | Máx. **`4` bienalidades** y **`50%`** del Plan de Recursos | Alerta/Bloqueo en programación plurianual | Ley 2056 de 2020, Arts. 157–159 |
| **Disparador de Control `PAC > 30%`** | Si el **Saldo no comprometido / PAC disponible > `30%`** según criterios de riesgo DNP (inobservancia/rezago de ejecución) | Activar bandera **`alerta_pac_30 = TRUE`** y advertencia de medida administrativa/preventiva/sancionatoria SSEC | Decreto 1821 de 2020, Art. 1.2.10.6.2.2; Ley 2056 de 2020, Arts. 174 (lit. b y d), 176 lit. a, 178 lit. a |
| **Modificación unilateral por entidad** | Si altera el valor en **`≥ 20%`** del valor inicial, el contratista puede renunciar a continuar ejecución | Alerta jurídica crítica ante otrosíes/modificaciones ≥ 20% | Ley 80 de 1993, Art. 16 |
| **Capítulo Presupuestal Independiente** | Incorporación separada y sin unidad de caja con recursos propios | Registro contable aislado SPGR | Decreto 1821 de 2020, Art. 2.1.1.7.1 |

### 4.4 Controles Sectoriales Ambientales y Forestales (MADS / CAR)
Para todo proyecto marcado como `sector = 'AMBIENTAL_FORESTAL'`, el expediente debe verificar y alertar sobre (Acuerdo Único CR act. 15-Jul-2025, Arts. 6.1.1–6.1.5):
- **Áreas protegidas y ordenamiento:** Cruce obligatorio con **RUNAP**, **OMEC**, **POMCA** y zonas de reserva forestal **Ley 2.ª de 1959** (solicitud de sustracción cuando aplique).
- **Permisos ambientales previos:** Aprovechamiento forestal, concesión de aguas, ocupación de cauce o licencia ambiental ante la **CAR / ANLA / MADS**, según competencia.
- **Sostenibilidad biológica:** En proyectos de reforestación/restauración, el avance físico (`% EV`) debe respaldarse con actas de campo (siembra verificada, supervivencia mínima de material vegetal, georreferenciación), evitando reconocer compras de plántulas en vivero o insumos en bodega como ejecución física devengada (`ac_devengado_obra`).

---

## Bloque 5: Motor Matemático EVM (Anti-Falso Positivo) y Umbrales Parametrizables

### 5.1 Separación Estricta de `AC` (Decisión Cerrada #2)
Para evitar falsos positivos derivados de anticipos amortizables o compras masivas de insumos en bodega/vivero:
- **`ac_devengado_obra`** (`ac_dev`): Costos reales respaldados por avance físico verificado (actas de obra/servicio recibidas a satisfacción).
- **`ac_anticipo_transito`** (`ac_ant`): Anticipos entregados pendientes de amortizar, saldos en fiducia no ejecutados e insumos en bodega/vivero sin instalar/sembrar.
- **`ac_total = ac_devengado_obra + ac_anticipo_transito`**: **Indicador financiero informativo separado.** Nunca alimenta los índices EVM de desempeño.

> **Regla obligatoria:** `CV`, `CPI`, `CSI`, `EAC 1–3`, `ETC`, `VAC`, `TCPI_BAC`, `TCPI_EAC` y `Δ_Fisico_Financiero` se calculan **estrictamente** sobre **`ac_devengado_obra`**.  
> **Control fiduciario complementario:** `ac_anticipo_transito` se monitorea de forma paralela (porcentaje sobre contrato vs. tope `50%`, garantía `100%`, estado de fiducia mercantil y antigüedad de amortización).

### 5.2 Fórmulas Oficiales (PMBOK 6.ª Ed. Sec. 7.4.2.2–7.4.2.3 + Guía EVM CSI)

| Métrica | Fórmula Exacta | Regla de Borde (Evitar `NaN` / `Infinity`) |
| :--- | :--- | :--- |
| **`PV`** | Línea base mensual acumulada (`pct_planificado * BAC`) | Si `PV == 0`, `SPI = null` (`'N/A'`) |
| **`EV`** | `pct_fisico_real * BAC` (avance físico verificado) | Acotado a `[0, BAC]` |
| **`SV`** | `EV - PV` | — |
| **`CV`** | `EV - ac_devengado_obra` | — |
| **`SPI`** | `EV / PV` | Si `PV <= 0` → `'N/A'` |
| **`CPI`** | `EV / ac_devengado_obra` | Si `ac_devengado_obra <= 0` → `'N/A'` |
| **`CSI`** | `CPI * SPI` *(Índice de Costo-Cronograma)* | Si `CPI` o `SPI` es `'N/A'` → `'N/A'` |
| **`EAC_1`** *(Tasa presupuestada)* | `ac_devengado_obra + (BAC - EV)` | — |
| **`EAC_2`** *(Típico / CPI actual)* | `BAC / CPI` *(equiv. `ac_dev + (BAC - EV)/CPI`)* | Si `CPI == null` o `CPI <= 0` → `'N/A'` |
| **`EAC_3`** *(Compuesto CPI × SPI)* | `ac_devengado_obra + ((BAC - EV) / CSI)` | Si `CSI == null` o `CSI <= 0` → `'N/A'` |
| **`ETC`** *(Base EAC₂)* | `EAC_2 - ac_devengado_obra` | Si `EAC_2 == 'N/A'` → `'N/A'` |
| **`VAC`** *(Base EAC₂)* | `BAC - EAC_2` | Si `EAC_2 == 'N/A'` → `'N/A'` |
| **`TCPI_BAC`** | `(BAC - EV) / (BAC - ac_devengado_obra)` | Si **`BAC - ac_devengado_obra <= 0`** → **`'EXCEDIDO / N/A'`** |
| **`TCPI_EAC`** *(Base EAC₂)* | `(BAC - EV) / (EAC_2 - ac_devengado_obra)` | Si **`EAC_2 - ac_devengado_obra <= 0`** o `EAC_2 == 'N/A'` → **`'N/A'`** |
| **`Δ_Fisico_Financiero`** | `pct_fisico_real - (ac_devengado_obra / BAC * 100)` | Expresado en puntos porcentuales (`pp`) |

### 5.3 Matriz de Semáforos y Umbrales Sin Zonas Muertas (Decisión Cerrada #1)

| Indicador | 🟢 Verde (Cumplimiento / Viable) | 🟡 Amarillo (Alerta Preventiva) | 🔴 Rojo (Riesgo Fiscal / Crítico) | Parametrización (`system_config`) |
| :--- | :--- | :--- | :--- | :--- |
| **`SPI`** | `SPI >= 1.00` | `0.90 <= SPI < 1.00` | `SPI < 0.90` | `spi_verde_min = 1.00`, `spi_amarillo_min = 0.90` |
| **`CPI`** | `CPI >= 1.00` | `0.90 <= CPI < 1.00` | `CPI < 0.90` | `cpi_verde_min = 1.00`, `cpi_amarillo_min = 0.90` |
| **`CSI`** | `CSI > 0.90` *(Proyecto OK)* | `0.80 <= CSI <= 0.90` *(Recuperable)* | `CSI < 0.80` *(Muy improbable recuperar)* | `csi_verde_min = 0.90`, `csi_amarillo_min = 0.80` |
| **`TCPI_BAC` / `TCPI_EAC`** | **`TCPI <= 1.05`** *(ej. `1.02` = **Verde**)* | **`1.05 < TCPI <= 1.15`** *(Exigente; revisar APU)* | **`TCPI > 1.15`** *(Inviable sin ajuste/liberación)* | `tcpi_verde_max = 1.05` *(reducible a `1.00` en `strict_mode`)*, `tcpi_amarillo_max = 1.15` |
| **`Δ_Fisico_Financiero`** | `Δ >= -2.0 pp` | `-5.0 pp <= Δ < -2.0 pp` | `Δ < -5.0 pp` | `delta_verde_min = -2.0`, `delta_amarillo_min = -5.0` |

> **Salvaguarda de auditoría para `1.00 < TCPI <= 1.05`:** Aunque el rango se pinta **🟢 Verde** por margen operativo normal (sin zonas muertas), la UI debe mostrar un *tooltip* o nota informativa: *"Margen operativo viable, pero requiere sostener eficiencia superior a la línea base (1.00)."* En modo estricto (`strict_mode: true`), `tcpi_verde_max` puede bajarse a `1.00`.

### 5.4 Verificación Numérica de Referencia — Casos Semilla (A, B, C)

#### Caso 1 — Riesgo de Liberación Automática / Ambiental (Proyecto B)
- **Contexto:** Reforestación protectora, `BAC = $12.000M COP`, Asignación Ambiental SGR.
- **Estado crítico:** Han transcurrido **5 meses y 10 días** desde `fecha_publicacion_acto` (`20` días para vencimiento fatal de los `6` meses). La CAR no ha expedido permiso de aprovechamiento ni sustracción de reserva (Ley 2.ª de 1959). SECOP II sin abrir.
- **Ruta obligatoria:** Solicitar **prórroga antes de los 6 meses** (hasta `12m`, Art. 4.5.2.7) o activar **Liberación Parcial** (Art. 4.5.2.3 Num. 2.1) si la CAR niega definitivamente.

#### Caso 2 — Descalce Severo EVM / Presión Política (Proyecto A — Verificación Matemática)
- **Contexto:** Mes 9 de ejecución forestal. Datos base:
  - `BAC = $8.000M COP`
  - `PV = $5.000M COP` (`62.5%` planificado)
  - `EV = $3.200M COP` (`40.0%` físico real)
  - `ac_devengado_obra = $4.000M COP` (`50.0%` financiero devengado)
  - `ac_anticipo_transito = $0` (base) → Simulador presión política: **`+$1.200M COP`** (`15.0%` de `BAC`)
- **Resultados exactos del motor sobre `ac_devengado_obra`:**
  - `SV = $3.200M - $5.000M = -$1.800M COP`
  - `CV = $3.200M - $4.000M = -$800M COP`
  - `SPI = 3.200 / 5.000 = 0.640` (**🔴 Rojo**)
  - `CPI = 3.200 / 4.000 = 0.800` (**🔴 Rojo**)
  - `CSI = 0.800 × 0.640 = 0.512` (**🔴 Rojo**)
  - `TCPI_BAC = (8.000 - 3.200) / (8.000 - 4.000) = 4.800 / 4.000 = 1.200` (**🔴 Rojo**)
  - `EAC_1 = 4.000 + 4.800 = $8.800M COP`
  - `EAC_2 = 8.000 / 0.800 = $10.000M COP`
  - `EAC_3 = 4.000 + (4.800 / 0.512) = 4.000 + 9.375 = $13.375M COP`
  - `ETC (EAC_2) = 10.000 - 4.000 = $6.000M COP`
  - `VAC (EAC_2) = 8.000 - 10.000 = -$2.000M COP`
  - `TCPI_EAC (EAC_2) = 4.800 / 6.000 = 0.800` (**🟢 Verde**)
  - `Δ_Fisico_Financiero = 40.0% - 50.0% = -10.0 pp` (**🔴 Rojo**)
- **Prueba del simulador anti-maquillaje:** Si el Alcalde ordena girar **`$1.200M`** para compra masiva de insumos en vivero e inflar la ejecución financiera al `65%`, el sistema clasifica ese giro en `ac_anticipo_transito = $1.200M` → `ac_total = $5.200M (65.0%)`. Los indicadores devengados **permanecen inalterados** (`CPI = 0.800`, `CSI = 0.512`, `TCPI_BAC = 1.200`, `Δ = -10.0 pp`) y se emite alerta de riesgo fiduciario/bodega.

#### Caso 3 — Conflicto Supervisión vs. Interventoría y Cierre Bienal (Proyecto C)
- **Contexto:** Obra de conservación; contratista solicita otrosí de **`+25%`** en valor y **`+3 meses`** de prórroga por variabilidad climática. La interventoría externa emite concepto `FAVORABLE`; el Supervisor (servidor público) se opone porque altera la matriz de riesgos del pliego (además, `+25%` supera el umbral del **`20%`** de modificación unilateral del Art. 16 Ley 80 y exige análisis de equilibrio económico y posible concepto de riesgos).
- **Riesgo presupuestal simultáneo:** Faltan **`15 días`** para el **`31 de marzo`** del primer año del nuevo bienio SGR sin decreto de incorporación presupuestal (`Decreto 1821 de 2020, Art. 2.1.1.8.5`).

---

## Bloque 6: Esquema Fijo de Exportación CSV/XLSX y `system_config`

### 6.1 Plantilla Exacta `"Exportar Corte Mensual SSEC/GESPROY"` (Decisión Cerrada #3)
El archivo exportado (`.csv` o `.xlsx`) debe respetar **exactamente** estas **22 columnas en este orden**:

| # | Nombre de Columna | Tipo / Formato | Descripción / Regla |
| :-: | :--- | :--- | :--- |
| 1 | `codigo_bpin` | Texto | Código BPIN único del proyecto en PIIP |
| 2 | `nombre_proyecto` | Texto | Denominación oficial aprobada |
| 3 | `entidad_ejecutora` | Texto | Nombre de la entidad ejecutora designada |
| 4 | `mes_corte` | Texto (`YYYY-MM`) | Periodo mensual reportado (ej. `2026-12`) |
| 5 | `bac_cop` | Numérico (COP) | Presupuesto hasta la conclusión (`BAC`) |
| 6 | `pct_planificado` | Decimal (`0–100`) | Avance físico/costo planificado acumulado (`PV / BAC * 100`) |
| 7 | `pct_fisico_real` | Decimal (`0–100`) | Avance físico real verificado (`EV / BAC * 100`) |
| 8 | `ev_cop` | Numérico (COP) | Valor Ganado (`EV`) |
| 9 | `ac_devengado_cop` | Numérico (COP) | Costo real devengado en obra/servicio (`ac_devengado_obra`) |
| 10 | `ac_anticipo_cop` | Numérico (COP) | Anticipos en tránsito / insumos bodega-vivero (`ac_anticipo_transito`) |
| 11 | `cpi` | Decimal (3 dec.) o `N/A` | `EV / ac_devengado_cop` |
| 12 | `spi` | Decimal (3 dec.) o `N/A` | `EV / PV` |
| 13 | `csi` | Decimal (3 dec.) o `N/A` | `CPI * SPI` |
| 14 | `tcpi_bac` | Decimal (3 dec.) o `EXCEDIDO / N/A` | `(BAC - EV) / (BAC - ac_devengado_cop)` |
| 15 | `tcpi_eac` | Decimal (3 dec.) o `N/A` | `(BAC - EV) / (EAC_2 - ac_devengado_cop)` |
| 16 | `eac_2_tipico` | Numérico (COP) o `N/A` | `BAC / CPI` |
| 17 | `vac_cop` | Numérico (COP) o `N/A` | `BAC - eac_2_tipico` |
| 18 | `delta_fisico_financiero` | Decimal (2 dec., pp) | `pct_fisico_real - (ac_devengado_cop / bac_cop * 100)` |
| 19 | `estado_semaforo` | Enum (`VERDE \| AMARILLO \| ROJO`) | Peor estado entre `CPI`, `SPI`, `CSI`, `TCPI_BAC` y `Δ` |
| 20 | `bloqueo_interventoria` | Booleano (`SI \| NO`) | `SI` si existe concepto `DESFAVORABLE` vigente de interventoría |
| 21 | `alerta_pac_30` | Booleano (`SI \| NO`) | `SI` si dispara `PAC > 30%` (Dec. 1821 Art. 1.2.10.6.2.2) |
| 22 | `observacion` | Texto | Justificación ejecutiva, alertas de plazo o salvedades |

**Reglas técnicas de exportación e importación:**
- **Codificación CSV:** `UTF-8` con BOM (`\uFEFF`) para compatibilidad directa con Microsoft Excel en español (Colombia).
- **Delimitador CSV:** Configurable entre `;` (default Excel regional Colombia) y `,` (RFC 4180).
- **Campos derivados documentales:** `ac_total_cop = ac_devengado_cop + ac_anticipo_cop`, `cv_cop`, `sv_cop`, `eac_1_cop`, `eac_3_cop` y `fecha_corte` se calculan y muestran en UI / hoja de resumen opcional en XLSX, **sin alterar** el orden ni los 22 encabezados fijos de la hoja principal / CSV de exportación regulatoria.

### 6.2 Parámetros de Configuración (`system_config`)

```json
{
  "tipo_dia_corte_mensual": "CALENDARIO",
  "csv_delimitador": ";",
  "strict_mode": false,
  "evm_thresholds": {
    "spi_verde_min": 1.00,
    "spi_amarillo_min": 0.90,
    "cpi_verde_min": 1.00,
    "cpi_amarillo_min": 0.90,
    "csi_verde_min": 0.90,
    "csi_amarillo_min": 0.80,
    "tcpi_verde_max": 1.05,
    "tcpi_amarillo_max": 1.15,
    "delta_verde_min_pp": -2.0,
    "delta_amarillo_min_pp": -5.0
  },
  "topes_normativos": {
    "adicion_max_pct_sgr": 50,
    "anticipo_max_pct_contrato": 50,
    "aprobacion_inicial_bienio_pct": 80,
    "pac_alerta_pct": 30,
    "anti_retraso_publicacion_dias_habiles": 10,
    "dias_alerta_temprana_plazo_fatal": 30
  }
}
```

---

## Bloque 7: Registro de Auditoría Normativa (v1 → v2)

| Norma / Cita en Borrador v1 | Estado | Corrección Aplicada en v2 |
| :--- | :---: | :--- |
| Dec. 1082/15 Arts. `2.2.4.1.1.5.4`, `2.2.4.1.1.4.13`, `2.2.4.1.1.6.1`, `2.2.4.1.2.2.27`, `2.2.4.1.2.4.2` | **Derogado** (Art. 3.1.1 Dec. 1821/20) | Reemplazados por **Dec. 1821/20**: Arts. `1.2.1.2.8`, `1.2.1.2.12`, `1.2.1.2.14`, `1.2.1.2.22`, `1.2.1.2.24`, `1.2.1.2.30`, `2.1.1.5.2`, `2.1.1.7.1`, `2.1.1.7.3`, `2.1.1.8.5`. |
| Dec. 1082/15 Cap. 3 y 4 (`2.2.4.3.*`, `2.2.4.4.*`) | **Derogado** (Art. 3.2.1 Dec. 1821/20) | Excluidos como cita primaria. |
| Dec. 1082/15 Art. `2.2.4.2.2.2.1` (reporte 15 días) | **Cita errónea** | Corregido a **Dec. 1082/15 Arts. `2.2.4.2.1.4` y `2.2.4.2.4.1 Par.`** |
| Dec. 1510/13 `"Art. 117"` (RC Extracontractual) | **Compilado / Legacy** | Corregido a **Dec. 1082/15 Arts. `2.2.1.2.3.1.8` y `2.2.1.2.3.1.17`** |
| Ley 2056/20 `"Art. 201"` (sanción/control) | **Transitorio** | Reemplazado por **Ley 2056/20 Arts. `174` (inc. lit. b y d — PAC >30%), `176 lit. a` y `178 lit. a`**. |
| `GESPROY / SMSCE / SUIFP-SGR` como nombres actuales | **Legacy** | Actualizados a **`SSEC`** y **`PIIP`** (transición vencida `30-jun-2026`, Dec. 1607/2024). |
| Acuerdo Único CR Arts. `4.2.3`, `4.2.4`, `4.4.3`, `4.5.2.7` (suspensión) y reglas `80%`, `15 primeros días`, `PAC 30%` | **Verificación pendiente** | Marcados `[PENDIENTE VERIFICACIÓN 2025]` hasta cotejo literal con el texto actualizado al `15-jul-2025`. |
| Zona muerta `TCPI` en `(1.00, 1.05]` | **Corregido** | Cerrado en `<= 1.05` Verde / `1.05–1.15` Amarillo / `> 1.15` Rojo + `strict_mode` opcional. |
| Tabla 7-1 PMBOK (español) p. 267 | **Errata editorial** | Fijada prioridad de texto principal Sec. 7.4.2.2 (`CPI = EV/AC`, `SPI = EV/PV`). |

---

## Bibliografía Normativa y Metodológica Base
1. **Constitución Política de Colombia** (Arts. 209, 360, 361).
2. **Ley 80 de 1993** (Estatuto General de Contratación de la Administración Pública — Arts. 4, 8, 11–12, 16, 25, 32, 40 Par., 41, 53).
3. **Ley 1150 de 2007** (Arts. 3, 6.2, 11, 13, 19, 21, 23).
4. **Ley 1474 de 2011** (Estatuto Anticorrupción — Arts. 82–86).
5. **Ley 2056 de 2020** (Organización y funcionamiento del SGR — Arts. 37, 157–159, 174, 176, 178).
6. **Ley 2195 de 2022** (Art. 53 — modificación al régimen de constancia escrita).
7. **Decreto 1082 de 2015** (DUR Planeación Nacional — mod. Dec. 1607/2024 y Dec. 0287/2026).
8. **Decreto 1821 de 2020** (DUR SGR).
9. **Acuerdo Único del Sistema General de Regalías — Comisión Rectora** (versión actualizada al `15 de julio de 2025`).
10. **Manual de Supervisión e Interventoría — Colombia Compra Eficiente (`CCE-GCO-MA-03 V:1`, `28-11-2024`)**.
11. **Ley 51 de 1983** (Calendario de días festivos en Colombia — Ley Emiliani).
12. **PMI — Guía del PMBOK® 6.ª Edición** (Sección 7.4, pp. 257–268) y **Guía de Gestión del Valor Ganado (EVM)** (`CSI = CPI × SPI`).
13. **DNP — Manual Conceptual MGA** (v1.0, julio de 2015 — *referencia conceptual en estado BORRADOR*).
