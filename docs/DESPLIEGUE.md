# Despliegue activo-activo

Producción corre en **dos regiones de nube activas a la vez**: las dos atienden tráfico real. La excepción es la biometría, que por regulación **nunca sale del país**: ms-fraude y el OCR biométrico corren en **dos centros de datos locales**, también activo-activo. Decisiones en [ADR-0009](adr/0009-activo-activo-dos-regiones.md) y [ADR-0007](adr/0007-residencia-de-datos-biometricos.md).

```mermaid
%% Despliegue activo-activo con residencia de datos biométricos
flowchart TB
  classDef lb fill:#6d28d9,stroke:#4c1d95,color:#fff
  classDef k8s fill:#1168bd,stroke:#0b4884,color:#fff
  classDef db fill:#2f6f4f,stroke:#1f4a35,color:#fff
  classDef bus fill:#b35c00,stroke:#7a3f00,color:#fff
  classDef local fill:#7f1d1d,stroke:#450a0a,color:#fff

  U["App del solicitante"] --> GLB["Balanceador global<br/>DNS con health checks + anycast<br/>reparte entre las dos regiones"]:::lb
  U -- "1. foto del documento<br/>directo al endpoint local" --> F1 & F2

  subgraph RA["Región de nube A · activa"]
    GA["Gateway"]:::k8s
    SA["Clúster Kubernetes<br/>solicitudes · scoring · créditos · desembolsos<br/>cobranza · inversionistas · educación · auditoría"]:::k8s
    KA[["Kafka A"]]:::bus
    PA[("Postgres A<br/>una base por servicio")]:::db
    RA_R[("Redis A")]:::db
  end

  subgraph RB["Región de nube B · activa"]
    GB["Gateway"]:::k8s
    SB["Clúster Kubernetes<br/>mismos servicios"]:::k8s
    KB[["Kafka B"]]:::bus
    PB[("Postgres B")]:::db
    RB_R[("Redis B")]:::db
  end

  subgraph PAIS["Dentro del país · nunca se replica fuera"]
    subgraph DC1["Centro de datos local 1 · activo"]
      F1["OCR biométrico + ms-fraude"]:::local
      FD1[("fraude: vectores biométricos")]:::local
    end
    subgraph DC2["Centro de datos local 2 · activo"]
      F2["OCR biométrico + ms-fraude"]:::local
      FD2[("fraude: vectores biométricos")]:::local
    end
  end

  GLB --> GA & GB
  GA --> SA
  GB --> SB
  SA --- KA & PA & RA_R
  SB --- KB & PB & RB_R
  KA <-.->|"MirrorMaker 2<br/>replicación de tópicos"| KB
  PA <-.->|"replicación lógica bidireccional<br/>ids uuid, sin conflictos de claves"| PB
  SA & SB -- "2. verificacionId por enlace privado<br/>recibe datos del documento + riesgo<br/>nunca la foto ni el vector" --> F1 & F2
  F1 --- FD1
  F2 --- FD2
  FD1 <-.->|"replicación síncrona<br/>solo entre los DC locales"| FD2
```

![despliegue-activo-activo](diagramas/despliegue-activo-activo.png)

*Fuente: [diagramas/despliegue-activo-activo.mmd](diagramas/despliegue-activo-activo.mmd) · PNG: [diagramas/despliegue-activo-activo.png](diagramas/despliegue-activo-activo.png)*

## Piezas

| Pieza | Cómo es activo-activo |
|---|---|
| Balanceador global | DNS con health checks y anycast: manda a cada usuario a la región más cercana y saca de rotación a la que falla en segundos |
| Gateway y microservicios | Mismos contenedores en los dos clústeres de Kubernetes, sin estado en memoria: cualquier región atiende cualquier pedido |
| Kafka | Un clúster por región, con MirrorMaker 2 replicando los tópicos en los dos sentidos. Los consumidores descartan `eventId` repetidos, así que un evento replicado no se procesa dos veces |
| PostgreSQL | Una instancia por región con replicación lógica bidireccional por base. Los ids son `uuid`, así que dos regiones nunca generan la misma clave. El event store de créditos usa `UNIQUE (streamId, version)`: si las dos regiones escriben la misma versión, una pierde y reintenta |
| Redis | Una caché por región, sin replicar: perder la caché solo cuesta consultas extra al buró |
| ms-auditoria | Escribe en una sola región primaria: la cadena de hashes necesita un único orden. Si la primaria cae, la otra toma el rol (failover de segundos) y continúa la cadena desde el último registro replicado |

## Residencia de datos biométricos

**La foto del documento y el vector biométrico nunca pasan por las regiones de nube.**

1. La app sube la foto del documento **directo al endpoint local** (un dominio que resuelve solo a los dos centros de datos del país).
2. Ahí, el OCR extrae los datos y el vector, y ms-fraude lo compara contra las identidades robadas, en el mismo centro de datos.
3. La app recibe un `verificacionId`. La solicitud en la nube (ms-solicitudes) lo usa para pedir por enlace privado los datos del documento y el resultado de fraude, nunca la foto ni el vector.

| Dato | Dónde vive | Sale del país |
|---|---|---|
| Foto del documento | Solo en memoria del OCR local, no se guarda | Nunca |
| Vector biométrico | Base `fraude` de los centros de datos locales, cifrado con AES-256-GCM | Nunca |
| Identidades robadas | Base `fraude` local | Nunca |
| Riesgo de fraude (`BAJO/MEDIO/ALTO`, motivos) | Viaja a la nube | Sí, no es biometría |
| Documento, nombres | Cifrados en la base de cada servicio; en eventos, solo `documentoHash` | Cifrados |

- Los dos centros de datos locales replican entre sí de forma síncrona y nunca hacia las regiones de nube.
- **En el MVP** todo corre en un solo `docker compose` local, así que ms-solicitudes recibe el vector del simulador de OCR y se lo pasa a ms-fraude por la red interna: el contrato `/internal/fraude/evaluar` lleva `vectorBiometrico`. En producción esa llamada ocurre dentro del centro de datos local.

## Continuidad ante desastres

Si cae una región entera, el balanceador global manda todo el tráfico a la otra, que ya está activa, con los datos y los eventos replicados: el RTO es de minutos y el RPO, de segundos de replicación. La biometría sigue disponible porque sus dos centros de datos locales son independientes de las regiones de nube y se respaldan entre sí.
