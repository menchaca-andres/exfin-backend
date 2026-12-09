# NeoLend Financial Corp. — Backend Monorepo (`exfin-backend`)

Microservices backend for the NeoLend Digital Credit FinTech platform (Node.js 22 + TypeScript + Express + TypeORM + PostgreSQL + Redpanda/Kafka + Redis).

## Architecture Overview

- **Database per Service**: 9 isolated PostgreSQL databases with dedicated roles (`svc_*`). `PUBLIC` connect is revoked on every database. `svc_auditoria` has strictly `SELECT` and `INSERT` privileges (append-only regulatory ledger).
- **Event Bus**: Redpanda (Kafka-compatible) via `@neolend/shared` (`EventBus` + typed `TOPICS` & `EventEnvelope`). `scoring.decision` uses 1 partition to guarantee strict hash-chain ordering in `ms-auditoria`.
- **Security**: AES-256-GCM en columnas (`cifradoTransformer`, `cifradoJsonTransformer`) + HMAC-SHA256 para buscar (`hashBusqueda`), claves `CIFRADO_CLAVE` / `CIFRADO_CLAVE_HMAC` (ver `.env.example`). JWT en el `gateway`, que reenvía `X-User-Id`, `X-User-Rol`, `X-User-Email`, `X-Fondo-Id`. Rutas `/internal/*` entre servicios con `X-Internal-Key`, nunca expuestas por el gateway.
- **Documentación (HU-13)**: [`docs/ARQUITECTURA.md`](docs/ARQUITECTURA.md) (índice, C4, flujo de scoring) · [`docs/CONTRATOS.md`](docs/CONTRATOS.md) · [`docs/SIMULADORES.md`](docs/SIMULADORES.md) · [`docs/CIRCUIT_BREAKER.md`](docs/CIRCUIT_BREAKER.md) · [`docs/EVENT_SOURCING.md`](docs/EVENT_SOURCING.md) · [`docs/DESPLIEGUE.md`](docs/DESPLIEGUE.md) · [`docs/adr/`](docs/adr/README.md). PNG de los diagramas: `sh docs/diagramas/render.sh`.
- **Service Layering**: `routes → controllers → services → repositories → entities`, plus `events/producers`, `events/consumers`, and `migrations`.

## Service Map

| Service | Port | Database / Role | Gateway Prefix | HU | Owner |
|---|---|---|---|---|---|
| `gateway` | `3000` | — | `/api/*` | HU-01 | I1 |
| `simuladores` | `3010` | — | `/api/simuladores` | HU-02 | I1 |
| `ms-solicitudes` | `3001` | `solicitudes` / `svc_solicitudes` | `/api/solicitudes` | HU-03 | I2 |
| `ms-scoring` | `3002` | `scoring` / `svc_scoring` + Redis | `/api/scoring` | HU-04, HU-05 | I3 |
| `ms-creditos` | `3003` | `creditos` / `svc_creditos` | `/api/creditos` | HU-06 | I4 |
| `ms-desembolsos` | `3004` | `desembolsos` / `svc_desembolsos` | `/api/desembolsos` | HU-07 | I4 |
| `ms-cobranza` | `3005` | `cobranza` / `svc_cobranza` | `/api/cobranza` | HU-08 | I5 |
| `ms-inversionistas` | `3006` | `inversionistas` / `svc_inversionistas` | `/api/inversionistas` | HU-09 | I5 |
| `ms-fraude` | `3007` | `fraude` / `svc_fraude` | `/api/fraude` | HU-10 | I2 |
| `ms-educacion` | `3008` | `educacion` / `svc_educacion` | `/api/educacion` | HU-11 | I5 |
| `ms-auditoria` | `3009` | `auditoria` / `svc_auditoria` (INSERT/SELECT) | `/api/auditoria` | HU-12 | I2 |

## Quick Start

```bash
cp .env.example .env

# Option A: Full stack with Docker Compose
docker compose up --build -d

# Option B: Infra in Docker + your service locally
docker compose up -d postgres redis redpanda redpanda-init redpanda-console
npm install
npm run build:shared
npm run dev:gateway
npm run dev:scoring   # replace with your service
```

- Gateway health: `http://localhost:3000/api/health`
- Redpanda Console: `http://localhost:8080`

## Seed Users (Password: `neolend123`)

La lista completa, con ids fijos, perfiles, fondos y cursos, está en [`docs/CONTRATOS.md`](docs/CONTRATOS.md) y en `packages/shared/src/catalogo-demo.ts`.

- Un usuario por rol: `solicitante@`, `analista@`, `cobranza@`, `inversionista@`, `regulador@`, `admin@` (todos `@neolend.io`)
- Inversionistas de los otros fondos: `inversionista2@`, `inversionista3@`
- Un solicitante por perfil de la demo: `buenpagador@`, `sinhistorial@`, `moroso@`, `identidadrobada@`, `montoalto@`

## Tests

```bash
npm test --workspace=@neolend/shared   # pruebas del cifrado AES-256-GCM
```
