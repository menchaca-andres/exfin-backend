# NeoLend · Contrato común del equipo

Todo lo de este archivo está en código en `packages/shared` (`@neolend/shared`). **Importa desde ahí; no copies tipos ni constantes.**
Cuando este archivo y el backlog no coinciden, **manda este archivo** (es lo que ya existe en el repo).

```ts
import {
  TOPICS, EventBus, type ScoringDecisionPayload,          // eventos
  cifradoTransformer, cifradoJsonTransformer, hashBusqueda, numericTransformer, // datos
  USUARIOS_DEMO, PERFILES_SOLICITANTE, FONDOS_DEMO, CURSOS_DEMO, segmentoPorMonto, // catálogo
  VARIABLES_MODELO, type VariableModelo,                   // scoring
  requireInternalKey, llamarInterno,                       // llamadas internas
  extractUserContext, requireRoles,                        // auth
} from '@neolend/shared';
```

---

## 1. Servicios, puertos y bases

| Servicio | Puerto | Base / rol | Dueño | Prefijo en el gateway |
|---|---|---|---|---|
| gateway | **3000** | sin base | I1 | `/api/*` |
| simuladores | 3010 | sin base | I1 | `/api/simuladores` |
| ms-solicitudes | 3001 | `solicitudes` / `svc_solicitudes` | I2 | `/api/solicitudes` |
| ms-scoring | 3002 | `scoring` / `svc_scoring` + Redis 6379 | I3 | `/api/scoring` |
| ms-creditos | 3003 | `creditos` / `svc_creditos` | I4 | `/api/creditos` |
| ms-desembolsos | 3004 | `desembolsos` / `svc_desembolsos` | I4 | `/api/desembolsos` |
| ms-cobranza | 3005 | `cobranza` / `svc_cobranza` | I5 | `/api/cobranza` |
| ms-inversionistas | 3006 | `inversionistas` / `svc_inversionistas` | I5 | `/api/inversionistas` |
| ms-fraude | 3007 | `fraude` / `svc_fraude` | I2 | `/api/fraude` |
| ms-educacion | 3008 | `educacion` / `svc_educacion` | I5 | `/api/educacion` |
| ms-auditoria | 3009 | `auditoria` / `svc_auditoria` (solo SELECT e INSERT; migra `auditoria_migrator`) | I2 | `/api/auditoria` |

- **El gateway está en el 3000, no en el 8080**: el 8080 es la consola de Redpanda.
- El gateway quita el prefijo: `GET /api/creditos/bandeja` llega a ms-creditos como `GET /bandeja`.
- `GET /health` de cada servicio es público. Todo lo demás pide JWT.

## 2. Roles, cabeceras y usuarios de la demo

Roles: `SOLICITANTE`, `ANALISTA`, `GESTOR_COBRANZA`, `INVERSIONISTA`, `REGULADOR`, `ADMIN`.

El gateway valida el JWT y reenvía:

| Cabecera | Valor |
|---|---|
| `X-User-Id` | uuid del usuario. **Es el `solicitanteId` en todos los servicios.** |
| `X-User-Rol` | uno de los roles |
| `X-User-Email` | correo |
| `X-Fondo-Id` | solo para `INVERSIONISTA`: uuid de su fondo |

En cada servicio, `extractUserContext` (ya montado en `app.ts`) deja eso en `req.user`. Protege rutas con `requireRoles('ANALISTA', 'ADMIN')`.

Para SSE (`EventSource`), el gateway acepta el token también como `?token=`.

### Usuarios (contraseña de todos: `neolend123`)

| Email | Rol | Id | Extra |
|---|---|---|---|
| solicitante@neolend.io | SOLICITANTE | `a1000000-0000-4000-8000-000000000001` | genérico |
| analista@neolend.io | ANALISTA | `a1000000-0000-4000-8000-000000000002` | |
| cobranza@neolend.io | GESTOR_COBRANZA | `a1000000-0000-4000-8000-000000000003` | |
| inversionista@neolend.io | INVERSIONISTA | `a1000000-0000-4000-8000-000000000004` | fondo 1 |
| regulador@neolend.io | REGULADOR | `a1000000-0000-4000-8000-000000000005` | |
| admin@neolend.io | ADMIN | `a1000000-0000-4000-8000-000000000006` | |
| inversionista2@neolend.io | INVERSIONISTA | `a1000000-0000-4000-8000-000000000007` | fondo 2 |
| inversionista3@neolend.io | INVERSIONISTA | `a1000000-0000-4000-8000-000000000008` | fondo 3 |
| buenpagador@neolend.io | SOLICITANTE | `a2000000-0000-4000-8000-000000000001` | perfil `BUEN_PAGADOR` |
| sinhistorial@neolend.io | SOLICITANTE | `a2000000-0000-4000-8000-000000000002` | perfil `SIN_HISTORIAL` |
| moroso@neolend.io | SOLICITANTE | `a2000000-0000-4000-8000-000000000003` | perfil `MOROSO` |
| identidadrobada@neolend.io | SOLICITANTE | `a2000000-0000-4000-8000-000000000004` | perfil `IDENTIDAD_ROBADA` |
| montoalto@neolend.io | SOLICITANTE | `a2000000-0000-4000-8000-000000000005` | perfil `MONTO_ALTO` |

El login (`POST /api/auth/login`) devuelve `user.perfilDemo` para los solicitantes de perfil: el frontend puede preseleccionar el perfil al subir el documento.

### Perfiles de solicitantes (`PERFILES_SOLICITANTE`)

| Perfil | Documento | Resultado esperado | Monto sugerido |
|---|---|---|---|
| `BUEN_PAGADOR` | 4789123 | Aprobación automática hasta 500 USD | 300 |
| `SIN_HISTORIAL` | 9012345 | Aprueba con puntaje medio gracias a las fuentes alternativas | 150 |
| `MOROSO` | 5566778 | Rechazo | 400 |
| `IDENTIDAD_ROBADA` | 6677889 | Fraude alto, bloqueado | 450 |
| `MONTO_ALTO` | 3344556 | Más de 500 USD, va a revisión manual | 2500 |

### Fondos (`FONDOS_DEMO`)

| Id | Nombre | Usuario |
|---|---|---|
| `f0000000-0000-4000-8000-000000000001` | Fondo Andino Ventures | inversionista@ |
| `f0000000-0000-4000-8000-000000000002` | Latam Credit Partners | inversionista2@ |
| `f0000000-0000-4000-8000-000000000003` | Fondo Inclusión Pyme Bolivia | inversionista3@ |

ms-creditos asigna el fondo al aprobar, rotando entre los 3.

### Cursos (`CURSOS_DEMO`)

| Id | Título | Puntos | Insignia |
|---|---|---|---|
| `c0000000-0000-4000-8000-000000000001` | Presupuesto personal en 10 minutos | 100 | PRESUPUESTO |
| `c0000000-0000-4000-8000-000000000002` | Ahorro y fondo de emergencia | 150 | AHORRADOR |
| `c0000000-0000-4000-8000-000000000003` | Crédito responsable: tasas, cuotas y mora | 200 | CREDITO_RESPONSABLE |

## 3. Reglas compartidas

- **Dinero:** USD, `numeric(14,2)` con `numericTransformer`:
  `@Column('numeric', { precision: 14, scale: 2, transformer: numericTransformer }) monto!: number;`
- **Ids:** `uuid`. Nunca una FK hacia otra base: solo el `uuid` con índice.
- **Datos sensibles siempre cifrados** (documento, nombres, cuentas de destino, datos de las fuentes, vectores biométricos):
  `@Column('text', { transformer: cifradoTransformer }) documento!: string;`
  `@Column('text', { transformer: cifradoJsonTransformer }) vectorBiometrico!: number[];`
- **Búsqueda por documento:** columna `documentoHash` `char(64)` con índice, con `hashBusqueda(documento)`. La clave HMAC es la misma en todos los servicios, así que el mismo documento da el mismo hash en todos.
- **Claves:** `CIFRADO_CLAVE` (una por servicio) y `CIFRADO_CLAVE_HMAC` (compartida), 32 bytes en base64. Ya están en el compose. Si corres tu servicio local fuera de Docker, expórtalas (ver `.env.example`); si faltan, **el servicio no arranca** (lo valida `index.ts`).
- **Errores:** `{ code, message, details }` con `AppError` y `errorHandler`. Validación con Zod (`validateBody`, `validateQuery`, `validateParams`).
- **Eventos:** solo con `EventBus` de shared.

## 4. Variables del modelo de scoring (`VARIABLES_MODELO`)

Nadie inventa otros nombres. Tipo: `VariableModelo`; vector completo: `VariablesEntrada`.

| Variable | Fuente | Qué es |
|---|---|---|
| `puntualidadServicios` | servicios públicos | % de facturas pagadas a tiempo en 12 meses |
| `mesesHistorialServicios` | servicios públicos | meses con servicios a su nombre |
| `recargasMovilesMes` | billeteras | recargas promedio por mes |
| `transaccionesBilleteraMes` | billeteras | movimientos promedio por mes |
| `saldoPromedioBilletera` | billeteras | saldo promedio en USD |
| `comprasEcommerce12m` | e-commerce | compras en 12 meses |
| `tasaDevoluciones` | e-commerce | % de compras devueltas o con contracargo |
| `deudaBuroVigente` | buró | deuda vigente en USD |
| `atrasosBuro12m` | buró | atrasos en 12 meses |
| `nivelEducacion` | ms-educacion | nivel de educación financiera, de 0 a 5 |

Sexo, edad y zona **no son variables del modelo**: van en `metadataDemografica`, solo para el reporte de sesgo.

## 5. Llamadas síncronas entre servicios

Rutas `/internal/*` con cabecera `X-Internal-Key` (`INTERNAL_API_KEY` del compose). **El gateway responde 404 a cualquier `/internal`**: solo se llaman dentro de la red de Docker.

Servidor: `router.use('/internal', requireInternalKey, internalRouter);`
Cliente: `await llamarInterno<EvaluarFraudeRespuesta>(\`${process.env.FRAUDE_URL}/internal/fraude/evaluar\`, { body })`

| Llama | A | Endpoint | Tipos en shared |
|---|---|---|---|
| ms-solicitudes | ms-fraude | `POST /internal/fraude/evaluar` | `EvaluarFraudeSolicitud` → `EvaluarFraudeRespuesta` `{ riesgo: 'BAJO'\|'MEDIO'\|'ALTO', motivos }` |
| ms-solicitudes | ms-scoring | `POST /internal/scoring/evaluar` | `EvaluarScoringSolicitud` → `EvaluarScoringRespuesta` `{ evaluacionId, puntaje, probabilidadIncumplimiento, decision, shap, modeloVersion, fuentes: { buro } }` |
| ms-solicitudes | ms-creditos | `POST /internal/creditos/comandos/solicitar` | `SolicitarCreditoComando` → `SolicitarCreditoRespuesta` `{ creditoId, estado }` |
| ms-scoring | ms-educacion | `GET /internal/educacion/:solicitanteId/nivel` | → `NivelEducacionRespuesta` `{ nivel, bonificacionTasaPct }` |

- `decision` usa `ResultadoScoring`: `'APROBADO' | 'REVISION_MANUAL' | 'RECHAZADO'`.
- `fuentes.buro` usa `EstadoBuro`: `'OK' | 'CACHE_FRESH' | 'CACHE_STALE' | 'FALLBACK_SIN_BURO'`.
- `SolicitarCreditoComando` trae `solicitudIniciadaEn` (ISO) para medir los 90 s de aprobación automática.

## 6. Eventos

### Sobre (`EventEnvelope`)

```ts
{ eventId, eventType, version: 1, occurredAt, correlationId, producer, payload }
```

- Publicar: `eventBus.publish(TOPICS.CREDITO_APROBADO, payload)`. **Clave de partición por defecto:** el primer campo de `payload` que termina en `Id` (por eso conviene que el id del agregado vaya primero, p. ej. `creditoId`).
- Consumir: `eventBus.subscribe(groupId, topics, handler, { registro })`. **Descarta solo los `eventId` ya procesados.** Por defecto usa un registro en memoria; para que sobreviva a reinicios, pasa un `RegistroProcesados` propio respaldado por una tabla `evento_procesado (eventId uuid PK)` de tu base.
- Los eventos **nunca llevan** el documento, el nombre ni el vector biométrico en claro. Para identificar a alguien se usa `documentoHash` o `solicitanteId`.

### Tópicos (`TOPICS`, creados por `infra/redpanda/init-topics.sh`)

| Tópico | Payload (en `events/types.ts`) | Publica | Consume |
|---|---|---|---|
| `scoring.decision` | `ScoringDecisionPayload` `{ evaluacionId, solicitudId, solicitanteId, documentoHash, modeloVersion, modeloSlot, variablesEntrada, pesosModelo, intercepto, shapValues, puntaje, probabilidadIncumplimiento, resultado, buroEstado, metadataDemografica?, latenciaMs }` | ms-scoring | ms-auditoria |
| `fraude.alerta` | `FraudeAlertaPayload` `{ alertaId, solicitudId, solicitanteId, documentoHash, riesgo, motivos, similitudBiometrica }` | ms-fraude | ms-creditos |
| `credito.aprobado` | `CreditoAprobadoPayload` `{ creditoId, solicitudId, solicitanteId, fondoId, montoUsd, plazoMeses, tasaAnualBase, bonificacionTasa, tasaAnualFinal, puntajeScore, aprobacionAutomatica, aprobadoPor, segmento, canalDesembolso, cuentaDestino, tiempoTotalMs }` | ms-creditos | ms-desembolsos, ms-inversionistas |
| `credito.rechazado` | `CreditoRechazadoPayload` `{ creditoId, solicitudId, solicitanteId, motivo, revisadoPor? }` | ms-creditos | ms-inversionistas |
| `credito.desembolsado` | `CreditoDesembolsadoPayload` `{ desembolsoId, creditoId, …, canal, referenciaUnica, codigoRetiro?, codigoVenceEn? }` | ms-desembolsos | ms-creditos, ms-cobranza, ms-inversionistas |
| `desembolso.fallido` | `DesembolsoFallidoPayload` `{ desembolsoId, creditoId, canal, intentos, motivo }` | ms-desembolsos | ms-creditos |
| `cobranza.pago_registrado` | `CobranzaPagoRegistradoPayload` `{ creditoId, cuotaId, montoPagadoUsd, saldoRestanteUsd }` | ms-cobranza | ms-creditos, ms-inversionistas |
| `cobranza.cuota_vencida` | `CobranzaCuotaVencidaPayload` `{ creditoId, cuotaId, numeroCuota, diasMora, montoVencidoUsd, reportadoBuro }` | ms-cobranza | ms-creditos, ms-inversionistas |
| `cobranza.acuerdo_creado` | `CobranzaAcuerdoCreadoPayload` `{ creditoId, acuerdoId, tipo: 'ACUERDO_PAGO'\|'REESTRUCTURACION', gestorId, detalle }` | ms-cobranza | ms-creditos, ms-inversionistas |
| `credito.reestructurado` | `CreditoReestructuradoPayload` `{ creditoId, acuerdoId, nuevoPlazoMeses, nuevaTasaAnual, gestorId }` | ms-cobranza | ms-creditos, ms-inversionistas |
| `educacion.nivel` | `EducacionNivelPayload` `{ solicitanteId, nivel, puntos, bonificacionTasa, cursosCompletados }` | ms-educacion | ms-scoring, ms-creditos |

**Equivalencias con el backlog** (los nombres de la izquierda son los que valen):

| En el repo | En el backlog |
|---|---|
| `cobranza.pago_registrado` | `cuota.pagada` |
| `cobranza.cuota_vencida` | `credito.en_mora` |
| `cobranza.acuerdo_creado` + `credito.reestructurado` | `cobranza.acuerdo` con `tipo` |
| sobre `{ eventId, eventType, occurredAt, producer, payload }` | `{ eventoId, tipo, ocurridoEn, origen, datos }` |
| `resultado: 'APROBADO'\|'REVISION_MANUAL'\|'RECHAZADO'` | `decision: 'APROBAR'\|'REVISAR'\|'RECHAZAR'` |
| `buroEstado: 'OK'\|'CACHE_FRESH'\|'CACHE_STALE'\|'FALLBACK_SIN_BURO'` | `'OK'\|'CACHE'\|'CACHE_VIEJA'\|'NO_DISPONIBLE'` |

- `scoring.decision` tiene **1 partición** (las demás, 3): ms-auditoria encadena los hashes en orden y con varias particiones el orden entre registros se pierde.
- **Segmentos** (`segmentoPorMonto`): `MICRO` hasta 200 USD, `PEQUENO` hasta 500 USD, `MEDIANO` más de 500. Los asigna ms-creditos al aprobar.
- **Aprobación automática:** hasta `LIMITE_APROBACION_AUTOMATICA_USD` (500).

## 7. Pendientes para cada dueño

- **I4 (ms-creditos):** el consumidor plantilla no se suscribe a `fraude.alerta`, `credito.desembolsado`, `desembolso.fallido`, `cobranza.pago_registrado` ni `cobranza.cuota_vencida`; agrégalos en `event.consumer.ts`.
- **I5 (ms-inversionistas):** al consumidor plantilla le faltan `credito.rechazado`, `cobranza.acuerdo_creado` y `credito.reestructurado`.
- **I2 (ms-auditoria):** las funciones Ed25519 (`signEd25519`, `verifyEd25519`, `sha256Hex`, `canonicalJson`) ya están en shared desde la estructura inicial; úsalas o haz las tuyas, como prefieras.
