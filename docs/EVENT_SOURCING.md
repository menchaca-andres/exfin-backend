# Esquema de Event Sourcing de ms-creditos

ms-creditos (HU-06, implementa **I4**) guarda cada crédito como la secuencia de lo que le pasó, no como una fila que se sobrescribe. El estado actual sale de reproducir esos eventos. Así la Superintendencia puede ver el historial completo de cada crédito y su estado en cualquier fecha. Decisión en [ADR-0003](adr/0003-cqrs-event-sourcing-en-creditos.md).

> Este documento es el diseño acordado. Si la implementación de I4 usa otros nombres, mandan los de I4 y este archivo se actualiza.

## Comando → evento → proyección

```mermaid
%% CQRS + Event Sourcing en ms-creditos
flowchart LR
  classDef cmd fill:#1168bd,stroke:#0b4884,color:#fff
  classDef ev fill:#b35c00,stroke:#7a3f00,color:#fff
  classDef db fill:#2f6f4f,stroke:#1f4a35,color:#fff
  classDef q fill:#438dd5,stroke:#2e6295,color:#fff

  subgraph ESCRITURA["Lado de comandos"]
    C1["Comando<br/>SolicitarCredito · AprobarManualmente<br/>Rechazar · RegistrarDesembolso ..."]:::cmd
    H["Manejador del comando"]:::cmd
    AG["Agregado Credito<br/>snapshot + eventos posteriores<br/>valida invariantes"]:::cmd
  end

  ES[("evento_credito<br/>solo inserción<br/>UNIQUE(streamId, version)")]:::db
  SN[("credito_snapshot<br/>cada 50 eventos")]:::db
  KF[["Kafka<br/>credito.aprobado, credito.rechazado"]]:::ev

  subgraph LECTURA["Lado de consultas"]
    PR["Proyector"]:::q
    VI[("credito_vista<br/>estado actual por crédito")]:::db
    QA["Consultas<br/>bandeja, detalle, historial"]:::q
    RE["Reconstrucción a una fecha<br/>reproduce eventos ≤ fecha"]:::q
  end

  EXT[["Eventos de otros servicios<br/>credito.desembolsado, cobranza.*, fraude.alerta"]]:::ev

  C1 --> H --> AG
  AG -- "lee snapshot + eventos" --> ES
  AG -- "lee" --> SN
  AG -- "agrega evento con version = n + 1<br/>(si otro escribió n + 1, falla y reintenta)" --> ES
  ES -- "cada 50 eventos" --> SN
  ES --> PR --> VI --> QA
  ES --> RE
  ES -- "eventos de integración" --> KF
  EXT -- "se traducen a comandos" --> H
```

![event-sourcing](diagramas/event-sourcing.png)

*Fuente: [diagramas/event-sourcing.mmd](diagramas/event-sourcing.mmd) · PNG: [diagramas/event-sourcing.png](diagramas/event-sourcing.png)*

## Event store: `evento_credito`

Tabla de **solo inserción**: el rol del servicio no tiene `UPDATE` ni `DELETE` sobre ella.

```sql
CREATE TABLE evento_credito (
  id           uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  "streamId"   uuid        NOT NULL,          -- creditoId
  version      integer     NOT NULL,          -- 1, 2, 3... por crédito
  tipo         varchar(60) NOT NULL,          -- CreditoSolicitado, ScoreAsignado, ...
  datos        jsonb       NOT NULL,          -- payload; los campos sensibles van cifrados
  metadatos    jsonb       NOT NULL,          -- { comandoId, usuarioId, rol, correlationId, eventoOrigenId }
  "ocurridoEn" timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_evento_credito_stream_version UNIQUE ("streamId", version)
);
CREATE INDEX ix_evento_credito_ocurrido ON evento_credito ("streamId", "ocurridoEn");
```

### Concurrencia optimista

1. El manejador carga el agregado y conoce su última `version` = *n*.
2. Valida el comando y genera los eventos nuevos con `version` *n + 1*, *n + 2*…
3. Los inserta en una transacción.
4. Si otro proceso ya escribió *n + 1*, `UNIQUE ("streamId", version)` rechaza el `INSERT`: **las dos escrituras no pueden pasar**. El manejador recarga el agregado y reintenta el comando (hasta 3 veces) o devuelve `409 CONFLICTO_DE_VERSION`.

### Datos sensibles

`datos` es `jsonb` para poder consultarlo, pero la cuenta de destino y cualquier dato personal van **dentro** con `cifrar()`. El documento nunca entra: el crédito solo conoce `solicitanteId`.

## Eventos del agregado `Credito`

| Evento | Cuándo | `datos` principales | Estado resultante |
|---|---|---|---|
| `CreditoSolicitado` | ms-solicitudes envía el comando | `solicitudId, solicitanteId, monto, plazoMeses, canalDesembolso, destino (cifrado), solicitudIniciadaEn` | `SOLICITADO` |
| `ScoreAsignado` | junto con el anterior | `evaluacionId, puntaje, probabilidadIncumplimiento, decision, modeloVersion, buroEstado, riesgoFraude` | `EVALUADO` |
| `CreditoAprobadoAutomaticamente` | ≤ 500 USD, APROBADO, buró disponible y fraude BAJO | `tasaAnual, bonificacionTasa, segmento, fondoId, duracionMs` | `APROBADO` |
| `CreditoEnviadoARevision` | > 500 USD, sin buró o fraude MEDIO/ALTO | `motivos[]` | `EN_REVISION` |
| `CreditoAprobadoManualmente` | el analista aprueba | `analistaId, tasaAnual, segmento, fondoId, comentario` | `APROBADO` |
| `CreditoRechazado` | rechazo automático o del analista | `motivo, rechazadoPor` | `RECHAZADO` |
| `CreditoDesembolsado` | llega `credito.desembolsado` | `desembolsoId, canal, codigoRetiro?` | `DESEMBOLSADO` → `VIGENTE` |
| `DesembolsoFallido` | llega `desembolso.fallido` | `canal, intentos, motivo` | `DESEMBOLSO_FALLIDO` |
| `CuotaPagada` | llega `cobranza.pago_registrado` | `cuotaId, monto, saldoRestante` | `VIGENTE` |
| `CreditoEnMora` | llega `cobranza.cuota_vencida` | `diasMora, montoVencido` | `EN_MORA` |
| `AcuerdoRegistrado` | llega `cobranza.acuerdo_creado` con tipo `ACUERDO_PAGO` | `acuerdoId, gestorId, detalle` | `EN_ACUERDO` |
| `CreditoReestructurado` | llega `credito.reestructurado` | `acuerdoId, nuevoPlazoMeses, nuevaTasaAnual` | `REESTRUCTURADO` |
| `CreditoCancelado` | saldo en 0 | `canceladoEn` | `CANCELADO` |

Los eventos internos del agregado (en `evento_credito`) no son los mismos que los eventos de integración de Kafka. Solo `CreditoAprobado*` y `CreditoRechazado` se publican hacia afuera, como `credito.aprobado` y `credito.rechazado`. Los eventos que llegan de otros servicios se traducen a comandos y se guardan con `metadatos.eventoOrigenId`, lo que también sirve para descartar duplicados.

## Proyección: `credito_vista` (lado de consultas)

```sql
CREATE TABLE credito_vista (
  "creditoId"        uuid PRIMARY KEY,
  "solicitudId"      uuid NOT NULL,
  "solicitanteId"    uuid NOT NULL,
  estado             varchar(30) NOT NULL,
  monto              numeric(14,2) NOT NULL,
  "plazoMeses"       integer NOT NULL,
  "tasaAnual"        numeric(6,3),
  segmento           varchar(10),
  "fondoId"          uuid,
  puntaje            integer,
  "buroEstado"       varchar(20),
  "riesgoFraude"     varchar(10),
  "aprobadoPor"      varchar(60),
  "saldoPendiente"   numeric(14,2),
  "diasMora"         integer DEFAULT 0,
  "ultimaVersion"    integer NOT NULL,
  "actualizadoEn"    timestamptz NOT NULL
);
CREATE INDEX ix_credito_vista_estado ON credito_vista (estado);
CREATE INDEX ix_credito_vista_solicitante ON credito_vista ("solicitanteId");
```

- El proyector aplica cada evento en la misma transacción en que se inserta (consistencia inmediata para la demo). Si hiciera falta escalar, pasaría a leer el event store de forma asíncrona.
- `ultimaVersion` hace idempotente la proyección: un evento con `version` ≤ `ultimaVersion` se ignora.
- La bandeja del analista, el detalle del crédito y las consultas del solicitante leen **solo** de `credito_vista`.
- La vista se puede borrar y reconstruir entera reproduciendo `evento_credito`.

## Snapshots cada 50 eventos

```sql
CREATE TABLE credito_snapshot (
  "streamId"   uuid PRIMARY KEY,
  version      integer NOT NULL,      -- versión del último evento incluido
  estado       jsonb NOT NULL,        -- estado serializado del agregado
  "creadoEn"   timestamptz NOT NULL DEFAULT now()
);
```

- Cuando un comando deja al agregado en una `version` múltiplo de 50, se guarda o reemplaza su snapshot.
- Para cargar un agregado: snapshot + eventos con `version` > `snapshot.version`. Un crédito de 36 cuotas con recordatorios y acuerdos puede superar los 50 eventos; así nunca se leen más de 50.
- El snapshot es una optimización: si se pierde, se reconstruye desde el evento 1.

## Reconstrucción a una fecha (HU-06, CA-06)

`GET /creditos/:id/estado?fecha=2026-12-08T20:00:00Z` reproduce los eventos con `ocurridoEn <= fecha`, sin usar snapshots posteriores a esa fecha, y devuelve el estado de ese momento con la lista de eventos aplicados.
