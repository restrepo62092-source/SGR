# Especificación de Seguridad — SGR-Control Pro (Nivel Institucional)

## 1. Arquitectura de Identidad y Autorización
- **Proveedor único:** Firebase Authentication (Google Sign-In mediante `signInWithPopup` en cliente).
- **Verificación de correo obligatoria:** Toda regla de Firestore y todo endpoint `/api/*` exige `email_verified === true`.
- **Verificación de servidor:** El backend Express (`server.ts`) elimina completamente la confianza en las cabeceras HTTP falsificables `x-sgr-role` y `x-sgr-user`, así como el respaldo inseguro a `ORDENADOR_GASTO`. Todos los endpoints protegidos (`/api/assistant`, `/api/rag/search`, `/api/rag/reindex`, `/api/export`, `/api/import`) verifican el token `Authorization: Bearer <Firebase ID Token>` usando `firebase-admin` `verifyIdToken(token)` (sin `checkRevoked`, compatible sin IAM adicional).
- **Almacenamiento de tokens:** El token de sesión se mantiene únicamente en memoria en el cliente; nunca se guarda en `localStorage` ni `sessionStorage`.
- **Administrador bootstrap:** `restrepo62092@gmail.com` con correo verificado y documento en `/admins/{uid}` (sin *custom claims*).

## 2. Matriz RBAC y Segregación de Funciones (SoD)
| Rol | Lectura Portafolio / Normas | Edición Proyectos / Contratos | Concepto Interventoría | Aprobación / Transición de Estado | Gestión de Usuarios / Normas / SMMLV | Audit Log |
|---|---|---|---|---|---|---|
| `ORDENADOR_GASTO` | Sí | Sí | No (SoD) | Sí (sujeto a compuertas duras) | Sí (si también es Admin) | Lectura + Append |
| `SUPERVISOR_TECNICO` | Sí | Parcial (avance físico, contratos asignados) | Sí (emite/levanta bloqueo) | No | No | Lectura + Append |
| `CONTRATISTA_EJECUTOR` | Sí (portafolio operativo) | No (solo lectura y propuesta de reporte) | No | No | No | Solo Append propio |
| `AUDITOR_EXTERNO` | Sí (solo lectura) | No | No | No | No | Lectura |

## 3. Reglas de Integridad en Firestore (`firestore.rules`)
- **Acceso por defecto:** Denegado (`match /{document=**} { allow read, write: if false; }`).
- **Validación estricta de esquemas:** `hasAll` y `hasOnly` en `create`, `affectedKeys().hasOnly(...)` en `update`, rangos `.size()`, expresiones regulares y tipos validados exactamente igual que en `firebase-blueprint.json`.
- **Campos inmutables:** `id`, `createdAt`, `createdBy`, `codigo_bpin`, `actorUid`, `entry_hash`, `prev_hash`.
- **Trazabilidad forense inmutable:** `/audit_log/{entryId}` es estrictamente *append-only* (`allow update, delete: if false;`) con encadenamiento criptográfico SHA-256 (`prev_hash` → `entry_hash`).
- **Consultas acotadas:** Todas las lecturas en cliente usan `limit(...)` explícito.

## 4. Mitigación de Riesgos en Endpoints y Archivos
- **CORS:** Sin comodín `*` en endpoints autenticados; origen reflejado estrictamente contra la lista permitida o mismo origen.
- **Importación CSV/XLSX:** Límite de 2 MB, máximo 500 filas y 32 columnas, sanitización contra *prototype pollution* (`__proto__`, `constructor`, `prototype`), validación y reconciliación de las 22 columnas fijas.
- **Confinamiento de rutas:** El indexador RAG resuelve rutas únicamente dentro de `/docs` y `/public/assets/aistudio` validando `resolvedPath.startsWith(baseDir + path.sep)`.
- **No exposición de llaves privadas:** `GEMINI_API_KEY` permanece exclusivamente en el servidor (`process.env`).
