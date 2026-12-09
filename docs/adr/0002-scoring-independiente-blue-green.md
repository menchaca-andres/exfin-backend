# ADR-0002: Scoring independiente con modelo blue/green

- **Estado:** Aceptada
- **Fecha:** 08/12/2026
- **Autor:** I1

## Contexto

El kata pide que el motor de score sea un microservicio independiente y que el modelo se pueda actualizar sin caída (blue/green). Las decisiones deben poder auditarse con la versión exacta del modelo que las tomó.

## Decisión

- `ms-scoring` es un servicio propio con su base `scoring`, que guarda cada versión del modelo (pesos, intercepto, promedios para SHAP) como una fila inmutable.
- Hay **dos ranuras cargadas en memoria: BLUE y GREEN**. Una es la activa.
- Un endpoint de ADMIN cambia la ranura activa con un cambio atómico de referencia: **sin reiniciar el servicio**.
- Cada evaluación toma la referencia del modelo **al empezar** y la usa hasta el final: las solicitudes en curso terminan con la versión con la que empezaron.
- Cada `scoring.decision` lleva `modeloVersion` y `modeloSlot`, así auditoría sabe qué modelo decidió.

## Alternativas consideradas

- **Blue/green a nivel de contenedores** (dos despliegues y cambio en el balanceador): también sin caída, pero más lento de mostrar y no permite volver atrás en un segundo.
- **Recargar el modelo desde la base en cada solicitud:** siempre actualizado, pero con una lectura extra por score y sin garantía de que una solicitud use una sola versión.

## Consecuencias

- ✅ Cambio y vuelta atrás instantáneos, visibles en la demo.
- ✅ Trazabilidad: cada decisión queda atada a una versión inmutable.
- ✅ Permite comparar las dos versiones antes de promover la nueva.
- ❌ Con varias réplicas, el cambio de ranura se tiene que propagar a todas (por base o por evento), con unos milisegundos de diferencia entre réplicas.
