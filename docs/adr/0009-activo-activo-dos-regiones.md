# ADR-0009: Activo-activo en dos regiones

- **Estado:** Aceptada
- **Fecha:** 08/12/2026
- **Autor:** I1

## Contexto

El sistema tiene que seguir operando ante un desastre que tumbe una región completa. Con un esquema activo-pasivo, la región pasiva no se prueba con tráfico real y el cambio tarda.

## Decisión

- **Dos regiones de nube activas a la vez** detrás de un balanceador global con health checks.
- Mismos contenedores en las dos, sin estado en memoria.
- **Kafka** por región con MirrorMaker 2 en los dos sentidos; los consumidores descartan `eventId` repetidos.
- **PostgreSQL** con replicación lógica bidireccional. Los ids `uuid` evitan choques de claves y el `UNIQUE (streamId, version)` del event store resuelve escrituras concurrentes.
- `ms-auditoria` escribe en una región primaria, con failover, porque la cadena de hashes necesita un único orden.
- La biometría queda fuera de las regiones de nube, en dos centros de datos locales activo-activo (ADR-0007).
- Detalle en [DESPLIEGUE.md](../DESPLIEGUE.md).

## Alternativas consideradas

- **Activo-pasivo:** más simple, pero la región pasiva no se ejercita y el RTO es mayor.
- **Una base global distribuida (CockroachDB, Spanner):** resuelve la replicación, pero cambia el motor de base y agrega latencia de consenso entre regiones.

## Consecuencias

- ✅ La caída de una región no corta el servicio: el RTO es de minutos.
- ✅ Las dos regiones se prueban todo el tiempo con tráfico real.
- ✅ Los usuarios van a la región más cercana.
- ❌ Consistencia eventual entre regiones: hay que diseñar idempotencia y resolución de conflictos.
- ❌ Costo doble de infraestructura.
