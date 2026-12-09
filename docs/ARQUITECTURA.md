# NeoLend · Arquitectura

Plataforma FinTech de crédito digital: evalúa el riesgo con fuentes de datos alternativas, aprueba créditos chicos en segundos y gestiona la cartera en tiempo real.

**Repositorios**
- Backend (microservicios): https://github.com/menchaca-andres/exfin-backend
- Frontend (React + Vite): https://github.com/menchaca-andres/exfin-frontend

**Documentos de este directorio**

| Documento | Contenido |
|---|---|
| [CONTRATOS.md](CONTRATOS.md) | Contrato común: puertos, roles, usuarios, eventos, llamadas internas, variables del modelo |
| [SIMULADORES.md](SIMULADORES.md) | APIs externas simuladas (HU-02) |
| [CIRCUIT_BREAKER.md](CIRCUIT_BREAKER.md) | Estrategia del buró: estados, umbrales, limitador, caché y respaldo |
| [EVENT_SOURCING.md](EVENT_SOURCING.md) | Event store, eventos del crédito, proyección y snapshots |
| [DESPLIEGUE.md](DESPLIEGUE.md) | Despliegue activo-activo y residencia de datos biométricos |
| [adr/](adr/) | Decisiones de arquitectura (10 ADR) |
| [diagramas/](diagramas/) | Fuentes `.mmd` y PNG de todos los diagramas |

## Stack

| Pieza | Tecnología |
|---|---|
| Microservicios | Node.js 22 + TypeScript + Express + TypeORM, capas route → controller → service → repository → entity |
| Eventos | Redpanda (compatible con Kafka) con `kafkajs` |
| Bases | PostgreSQL 16, una base y un rol por servicio |
| Caché del buró | Redis 7 |
| Circuit breaker | `opossum` |
| Cifrado | AES-256-GCM en columnas + HMAC-SHA256 para búsqueda (`node:crypto`) |
| Firma | Ed25519 (`node:crypto`) |
| Frontend | React 18 + Vite + React Router |

## Servicios

| Servicio | Puerto | Base | HU | Dueño | Prefijo en el gateway |
|---|---|---|---|---|---|
| gateway | 3000 | — | HU-01 | I1 | `/api/*` |
| simuladores | 3010 | — (en memoria) | HU-02 | I1 | `/api/simuladores` |
| ms-solicitudes | 3001 | `solicitudes` | HU-03 | I2 | `/api/solicitudes` |
| ms-scoring | 3002 | `scoring` + Redis | HU-04, HU-05 | I3 | `/api/scoring` |
| ms-creditos | 3003 | `creditos` (event store) | HU-06 | I4 | `/api/creditos` |
| ms-desembolsos | 3004 | `desembolsos` | HU-07 | I4 | `/api/desembolsos` |
| ms-cobranza | 3005 | `cobranza` | HU-08 | I5 | `/api/cobranza` |
| ms-inversionistas | 3006 | `inversionistas` | HU-09 | I5 | `/api/inversionistas` |
| ms-fraude | 3007 | `fraude` | HU-10 | I2 | `/api/fraude` |
| ms-educacion | 3008 | `educacion` | HU-11 | I5 | `/api/educacion` |
| ms-auditoria | 3009 | `auditoria` (solo SELECT e INSERT) | HU-12 | I2 | `/api/auditoria` |

Infraestructura del compose: PostgreSQL :5432, Redis :6379, Redpanda :19092 (externo) / :9092 (interno), consola de Redpanda :8080.

## Eventos

Sobre común: `{ eventId, eventType, version: 1, occurredAt, correlationId, producer, payload }`. Clave de partición: el id del agregado (primer campo `*Id` del payload). Cada consumidor descarta los `eventId` ya procesados.

| Tópico | Particiones | Publica | Consume |
|---|---|---|---|
| `scoring.decision` | 1 (orden estricto para la cadena de hashes) | ms-scoring | ms-auditoria |
| `fraude.alerta` | 3 | ms-fraude | ms-creditos |
| `credito.aprobado` | 3 | ms-creditos | ms-desembolsos, ms-inversionistas |
| `credito.rechazado` | 3 | ms-creditos | ms-inversionistas |
| `credito.desembolsado` | 3 | ms-desembolsos | ms-creditos, ms-cobranza, ms-inversionistas |
| `desembolso.fallido` | 3 | ms-desembolsos | ms-creditos |
| `cobranza.pago_registrado` | 3 | ms-cobranza | ms-creditos, ms-inversionistas |
| `cobranza.cuota_vencida` | 3 | ms-cobranza | ms-creditos, ms-inversionistas |
| `cobranza.acuerdo_creado` | 3 | ms-cobranza | ms-creditos, ms-inversionistas |
| `credito.reestructurado` | 3 | ms-cobranza | ms-creditos, ms-inversionistas |
| `educacion.nivel` | 3 | ms-educacion | ms-scoring, ms-creditos |

Los payloads exactos están en [CONTRATOS.md](CONTRATOS.md#6-eventos).

## Flujo principal

```
Solicitante sube su CI → ms-solicitudes → OCR simulado + ms-fraude
   → ms-scoring: buró con circuit breaker, servicios públicos, billeteras, e-commerce
        → puntaje + contribuciones SHAP + versión del modelo
        → evento scoring.decision → ms-auditoria: guarda, encadena y firma
   → ms-creditos, con event sourcing:
        ≤ 500 USD y puntaje aprobado → aprobación automática
        > 500 USD → revisión manual con la evidencia precargada
   → credito.aprobado → ms-desembolsos: billetera, banco o corresponsal
   → credito.desembolsado → ms-cobranza: plan de cuotas y recordatorios
   → todos los eventos → ms-inversionistas: métricas de cartera
```

```mermaid
%% Flujo principal de una solicitud
sequenceDiagram
  autonumber
  actor S as Solicitante
  participant GW as Gateway
  participant SOL as ms-solicitudes
  participant SIM as Simuladores
  participant FRA as ms-fraude
  participant SCO as ms-scoring
  participant CRE as ms-creditos
  participant K as Kafka
  participant AUD as ms-auditoria
  participant DES as ms-desembolsos
  participant COB as ms-cobranza
  participant INV as ms-inversionistas

  S->>GW: POST /api/solicitudes (foto CI, monto, plazo)
  GW->>SOL: X-User-Id, X-User-Rol
  SOL->>SIM: POST /ocr/documento
  SIM-->>SOL: datos + vector biométrico
  SOL->>FRA: POST /internal/fraude/evaluar
  FRA-->>SOL: riesgo BAJO / MEDIO / ALTO
  SOL->>SCO: POST /internal/scoring/evaluar
  SCO->>SIM: buró SOAP (con breaker) + 3 fuentes en paralelo
  SCO-->>SOL: puntaje, SHAP, decisión
  SCO-)K: scoring.decision
  K-)AUD: guarda, encadena y firma
  SOL->>CRE: POST /internal/creditos/comandos/solicitar
  CRE-->>SOL: APROBADO / EN_REVISION / RECHAZADO
  CRE-)K: credito.aprobado
  K-)DES: desembolsa por el canal elegido
  DES->>SIM: POST /desembolso/:canal/transferir
  DES-)K: credito.desembolsado
  K-)COB: arma el plan de cuotas y los recordatorios
  K-)INV: actualiza la cartera del fondo
```

![flujo-principal](diagramas/flujo-principal.png)

*Fuente: [diagramas/flujo-principal.mmd](diagramas/flujo-principal.mmd) · PNG: [diagramas/flujo-principal.png](diagramas/flujo-principal.png)*

Las llamadas síncronas de ms-solicitudes a ms-fraude, ms-scoring y ms-creditos, y de ms-scoring a ms-educacion, van a rutas `/internal/*` con la cabecera `X-Internal-Key`; el gateway nunca las expone. Todo lo que pasa después de la decisión de crédito es asíncrono por Kafka.

## C4 · Nivel 1: contexto

```mermaid
%% C4 nivel 1 · Contexto del sistema NeoLend
flowchart TB
  classDef persona fill:#08427b,stroke:#052e56,color:#fff
  classDef sistema fill:#1168bd,stroke:#0b4884,color:#fff
  classDef externo fill:#8a8a8a,stroke:#6b6b6b,color:#fff

  sol["Solicitante<br/><i>[Persona]</i><br/>Pide crédito desde el celular<br/>subiendo solo su documento"]:::persona
  ana["Analista de riesgo<br/><i>[Persona]</i><br/>Revisa créditos > 500 USD<br/>con SHAP y alertas de fraude"]:::persona
  ges["Gestor de cobranza<br/><i>[Persona]</i><br/>Acuerdos, reestructuraciones<br/>y reporte de mora"]:::persona
  inv["Inversionista institucional<br/><i>[Persona]</i><br/>Ve TIR, morosidad, flujo<br/>y exposición de su fondo"]:::persona
  reg["Superintendencia de Bancos<br/><i>[Persona]</i><br/>Audita cada decisión<br/>firmada, mes a mes"]:::persona
  com["Comercio afiliado<br/><i>[Persona]</i><br/>Ofrece crédito NeoLend<br/>en el punto de venta"]:::persona

  neo["<b>Plataforma NeoLend</b><br/><i>[Sistema de software]</i><br/>Scoring con fuentes alternativas, aprobación<br/>automática, desembolso, cobranza, portal de<br/>inversionistas, fraude, educación y auditoría"]:::sistema

  buro["Buró de crédito<br/><i>[Mainframe IBM Z · SOAP]</i><br/>10 consultas/s, latencias de 8 a 15 s"]:::externo
  spub["Servicios públicos<br/><i>[Luz, agua, telefonía]</i>"]:::externo
  bill["Billeteras digitales<br/><i>[Movimientos y recargas]</i>"]:::externo
  ecom["E-commerce<br/><i>[Compras y devoluciones]</i>"]:::externo
  corr["Redes de corresponsales<br/><i>[Retiro en efectivo]</i>"]:::externo
  bancos["Bancos<br/><i>[Transferencias]</i>"]:::externo
  msj["Mensajería<br/><i>[WhatsApp, SMS, correo]</i>"]:::externo

  sol -- "Solicita crédito, paga cuotas,<br/>hace cursos [HTTPS]" --> neo
  com -- "Inicia solicitudes en el<br/>punto de venta [HTTPS]" --> neo
  ana -- "Aprueba o rechaza,<br/>confirma alertas [HTTPS]" --> neo
  ges -- "Gestiona la cartera<br/>en mora [HTTPS]" --> neo
  inv -- "Consulta métricas<br/>en vivo [HTTPS/SSE]" --> neo
  reg -- "Verifica firmas y exporta<br/>el reporte mensual [HTTPS]" --> neo

  neo -- "Consulta historial y<br/>reporta mora [SOAP/XML]" --> buro
  neo -- "Historial de pagos [REST]" --> spub
  neo -- "Transacciones y desembolsos [REST]" --> bill
  neo -- "Historial de compras [REST]" --> ecom
  neo -- "Códigos de retiro [REST]" --> corr
  neo -- "Transferencias [REST]" --> bancos
  neo -- "Recordatorios y avisos [REST]" --> msj
```

![c4-contexto](diagramas/c4-contexto.png)

*Fuente: [diagramas/c4-contexto.mmd](diagramas/c4-contexto.mmd) · PNG: [diagramas/c4-contexto.png](diagramas/c4-contexto.png)*

## C4 · Nivel 2: contenedores

```mermaid
%% C4 nivel 2 · Contenedores de la plataforma NeoLend
flowchart LR
  classDef persona fill:#08427b,stroke:#052e56,color:#fff
  classDef app fill:#438dd5,stroke:#2e6295,color:#fff
  classDef ms fill:#1168bd,stroke:#0b4884,color:#fff
  classDef db fill:#2f6f4f,stroke:#1f4a35,color:#fff
  classDef bus fill:#b35c00,stroke:#7a3f00,color:#fff
  classDef externo fill:#8a8a8a,stroke:#6b6b6b,color:#fff

  usuarios["Usuarios por rol<br/>solicitante · analista · gestor<br/>inversionista · regulador · admin"]:::persona

  subgraph NEO["Plataforma NeoLend"]
    direction LR
    spa["Frontend<br/><i>[React + Vite]</i>"]:::app
    gw["API Gateway :3000<br/><i>[Express]</i><br/>JWT · X-User-Id / X-User-Rol<br/>bloquea /internal/*"]:::app

    subgraph SVC["Microservicios · Node 22 + TypeScript + TypeORM"]
      direction TB
      sol["ms-solicitudes :3001<br/>orquesta OCR, fraude,<br/>score y crédito"]:::ms
      sco["ms-scoring :3002<br/>regresión logística + SHAP<br/>blue/green · circuit breaker"]:::ms
      cre["ms-creditos :3003<br/>CQRS + Event Sourcing<br/>aprobación y revisión"]:::ms
      des["ms-desembolsos :3004<br/>multicanal, idempotente"]:::ms
      cob["ms-cobranza :3005<br/>cuotas, recordatorios, mora"]:::ms
      inv["ms-inversionistas :3006<br/>TIR, morosidad, flujo"]:::ms
      fra["ms-fraude :3007<br/>biometría + velocidad"]:::ms
      edu["ms-educacion :3008<br/>cursos, puntos, niveles"]:::ms
      aud["ms-auditoria :3009<br/>cadena de hashes + Ed25519"]:::ms
    end

    kafka[["Redpanda / Kafka<br/>11 tópicos"]]:::bus
    redis[("Redis<br/>caché del buró 24 h")]:::db

    subgraph PG["PostgreSQL · una base y un rol por servicio"]
      direction TB
      dsol[("solicitudes")]:::db
      dsco[("scoring")]:::db
      dcre[("creditos<br/>event store")]:::db
      ddes[("desembolsos")]:::db
      dcob[("cobranza")]:::db
      dinv[("inversionistas")]:::db
      dfra[("fraude")]:::db
      dedu[("educacion")]:::db
      daud[("auditoria<br/>solo SELECT/INSERT")]:::db
    end
  end

  sim["Simuladores :3010<br/><i>[Express, en memoria]</i><br/>buró SOAP · fuentes · OCR<br/>mensajería · desembolsos"]:::externo

  usuarios --> spa --> gw
  gw --> sol & sco & cre & des & cob & inv & fra & edu & aud & sim

  sol -- "/internal [HTTP]" --> fra
  sol -- "/internal [HTTP]" --> sco
  sol -- "/internal [HTTP]" --> cre
  sco -- "/internal [HTTP]" --> edu
  sol -- "OCR" --> sim
  sco -- "SOAP + REST" --> sim
  des -- "transferencias" --> sim
  cob -- "mensajes, reporte de mora" --> sim
  fra -- "semilla de identidades" --> sim

  sco & cre & des & cob & fra & edu -- "publican" --> kafka
  kafka -- "consumen" --> cre & des & cob & inv & aud & sco

  sco --- redis
  sol --- dsol
  sco --- dsco
  cre --- dcre
  des --- ddes
  cob --- dcob
  inv --- dinv
  fra --- dfra
  edu --- dedu
  aud --- daud
```

![c4-contenedores](diagramas/c4-contenedores.png)

*Fuente: [diagramas/c4-contenedores.mmd](diagramas/c4-contenedores.mmd) · PNG: [diagramas/c4-contenedores.png](diagramas/c4-contenedores.png)*

**Aislamiento de datos.** Cada servicio se conecta con su propio rol (`svc_<servicio>`) a su propia base; `PUBLIC` no tiene `CONNECT` en ninguna. Ningún servicio guarda FK hacia otra base: solo el `uuid` con índice. El rol de `auditoria` solo tiene `SELECT` e `INSERT`; las migraciones las corre `auditoria_migrator`.

## Pipeline de scoring

```mermaid
%% Pipeline de scoring: del documento a la auditoría firmada
flowchart TD
  classDef paso fill:#1168bd,stroke:#0b4884,color:#fff
  classDef decision fill:#f59e0b,stroke:#b45309,color:#111
  classDef proteccion fill:#b35c00,stroke:#7a3f00,color:#fff
  classDef fin fill:#2f6f4f,stroke:#1f4a35,color:#fff
  classDef malo fill:#b91c1c,stroke:#7f1d1d,color:#fff
  classDef sla fill:#fff7d6,stroke:#b45309,color:#111

  sla1["Objetivo: el 95 % en menos de 60 s de punta a punta"]:::sla
  sla2["Objetivo: aprobación automática ≤ 500 USD en menos de 90 s"]:::sla

  A["Solicitante sube la foto del documento,<br/>monto y plazo"]:::paso --> B["OCR local<br/>documento, nombres, vector biométrico 128-d"]:::paso
  B --> C["ms-fraude<br/>biometría vs. identidades robadas<br/>+ reglas de velocidad · menos de 2 s"]:::paso
  C --> D{"¿Riesgo ALTO?"}:::decision
  D -- "sí" --> X["Solicitud bloqueada<br/>para un analista"]:::malo
  D -- "no" --> E["ms-scoring: recolección en paralelo"]:::paso

  E --> F1["Servicios públicos"]:::paso
  E --> F2["Billeteras"]:::paso
  E --> F3["E-commerce"]:::paso
  E --> L

  subgraph BURO["Buró protegido"]
    L["Limitador<br/>10 consultas/s"]:::proteccion --> K{"¿Caché Redis<br/>vigente (24 h)?"}:::decision
    K -- "sí" --> KOK["Usa la caché<br/>buro = CACHE_FRESH"]:::proteccion
    K -- "no" --> CB{"Circuit breaker"}:::decision
    CB -- "cerrado / semiabierto" --> SOAP["Consulta SOAP<br/>timeout 20 s"]:::proteccion
    SOAP -- "ok" --> GUARDA["Guarda en caché<br/>buro = OK"]:::proteccion
    SOAP -- "falla / timeout" --> CB
    CB -- "abierto" --> VIEJA{"¿Caché vencida?"}:::decision
    VIEJA -- "sí" --> KV["Usa caché vieja<br/>buro = CACHE_STALE"]:::proteccion
    VIEJA -- "no" --> FB["Sin buró: peso de respaldo<br/>buro = FALLBACK_SIN_BURO<br/>→ revisión manual"]:::malo
  end

  F1 & F2 & F3 & KOK & GUARDA & KV & FB --> V["Arma las 10 variables del modelo<br/>+ nivelEducacion de ms-educacion"]:::paso
  V --> M{"Modelo activo<br/>BLUE o GREEN"}:::decision
  M --> R["Regresión logística<br/>puntaje 300-850 y probabilidad de incumplimiento"]:::paso
  R --> S["SHAP exacto: peso × (valor − promedio)"]:::paso
  S --> DEC{"Decisión"}:::decision
  DEC --> EV["Publica scoring.decision"]:::paso
  EV --> AUD["ms-auditoria: guarda, encadena el hash<br/>y firma con Ed25519"]:::fin
  DEC -- "APROBADO y ≤ 500 USD" --> AUTO["ms-creditos: aprobación automática"]:::fin
  DEC -- "> 500 USD, sin buró o fraude MEDIO" --> MAN["Bandeja del analista<br/>con SHAP, fuentes y alertas"]:::decision
  DEC -- "RECHAZADO" --> REJ["Crédito rechazado"]:::malo

  sla1 -.- E
  sla2 -.- AUTO
```

![flujo-scoring](diagramas/flujo-scoring.png)

*Fuente: [diagramas/flujo-scoring.mmd](diagramas/flujo-scoring.mmd) · PNG: [diagramas/flujo-scoring.png](diagramas/flujo-scoring.png)*

| Tramo | Presupuesto de tiempo |
|---|---|
| OCR local | menos de 1 s |
| ms-fraude | menos de 2 s |
| Fuentes alternativas, en paralelo | menos de 1 s |
| Buró: caché, o SOAP con timeout | 0 s con caché; 20 s como máximo sin ella |
| Modelo + SHAP | menos de 50 ms |
| **Peor caso con buró lento** | **~25 s, dentro de los 60 s del 95 %** |

El timeout de 20 s del breaker es lo que garantiza el objetivo: aunque el buró tarde 15 s, o no responda, el score sale antes de los 60 s. La aprobación automática agrega solo la escritura del evento en ms-creditos, así que también entra en los 90 s.

## Seguridad y cumplimiento

| Requisito | Cómo se cumple |
|---|---|
| AES-256 en datos financieros | `cifradoTransformer` (AES-256-GCM, IV aleatorio, tag de autenticación) en documento, nombres, cuentas, datos de fuentes y vectores. Clave por servicio. [ADR-0005](adr/0005-cifrado-aes-256-gcm-y-hmac.md) |
| Búsqueda sin descifrar | `documentoHash` = HMAC-SHA256 con clave compartida |
| Logs inmutables por 10 años | ms-auditoria: tabla de solo inserción, cadena de hashes y firma Ed25519. [ADR-0006](adr/0006-firma-ed25519-y-cadena-de-hashes.md) |
| Biometría dentro del país | OCR y ms-fraude en centros de datos locales; los eventos nunca llevan el vector. [ADR-0007](adr/0007-residencia-de-datos-biometricos.md) |
| Modelo explicable y sin sesgo | Regresión logística + SHAP exacto; sexo, edad y zona fuera del modelo. [ADR-0008](adr/0008-modelo-explicable-shap-sin-variables-protegidas.md) |
| Continuidad ante desastres | Activo-activo en dos regiones. [DESPLIEGUE.md](DESPLIEGUE.md) |
