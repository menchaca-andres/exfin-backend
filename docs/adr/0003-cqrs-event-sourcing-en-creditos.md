# ADR-0003: CQRS + Event Sourcing en créditos

- **Estado:** Aceptada
- **Fecha:** 08/12/2026
- **Autor:** I1

## Contexto

La Superintendencia audita cada crédito y exige trazabilidad completa. Un crédito pasa por muchos estados (solicitado, evaluado, aprobado o en revisión, desembolsado, cuotas, mora, acuerdos, reestructuración, cancelado) y hay que poder reconstruir su estado a cualquier fecha. El kata recomienda CQRS + Event Sourcing para este servicio.

## Decisión

- El estado de cada crédito **es** su secuencia de eventos, en la tabla de solo inserción `evento_credito` con `UNIQUE (streamId, version)` para concurrencia optimista.
- **CQRS:** los comandos escriben eventos; las consultas leen de la proyección `credito_vista`.
- **Snapshot cada 50 eventos** para no reproducir historiales largos.
- Endpoint de reconstrucción a una fecha.
- Detalle en [EVENT_SOURCING.md](../EVENT_SOURCING.md).

## Alternativas consideradas

- **Tabla de estado + tabla de historial (auditoría por triggers):** más simple, pero el historial es un efecto secundario que se puede desincronizar y no permite reconstruir el estado de forma confiable.
- **Event sourcing en todos los servicios:** máxima trazabilidad, pero costo de complejidad injustificado en servicios como educación.

## Consecuencias

- ✅ Historial completo e inalterable por diseño: es la fuente de verdad, no un log aparte.
- ✅ Reconstrucción a cualquier fecha (HU-06, CA-06).
- ✅ Dos escrituras concurrentes sobre la misma versión no pueden pasar las dos.
- ✅ La proyección se puede rehacer si cambia lo que necesita la pantalla.
- ❌ Más código: agregado, manejadores, proyector y snapshots.
- ❌ Cambiar el esquema de un evento exige versionarlo (`version` en el sobre).
