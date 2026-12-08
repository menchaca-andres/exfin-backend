# Scoring crediticio · HU-04 y HU-05

El gateway usa el prefijo `/api/scoring`. Las rutas siguientes son relativas al microservicio.

| Método y ruta | Acceso | Contrato |
| --- | --- | --- |
| `POST /evaluar` o `POST /evaluaciones` | SOLICITANTE, ANALISTA, ADMIN | `{ solicitudId, solicitanteId, ci, metadataDemografica? }`. SOLICITANTE usa su propio ID. Una solicitud ya evaluada devuelve la misma decisión al reintentar. |
| `GET /evaluaciones` | ANALISTA, ADMIN | Las últimas 20 decisiones. |
| `GET /modelos/activo` | ANALISTA, ADMIN | Slot, versión y umbral actuales. |
| `PUT /modelos/activo` | ADMIN | `{ "slot": "BLUE" }` o `{ "slot": "GREEN" }`. Las evaluaciones que ya tomaron la versión conservan ese modelo. |
| `GET /buro/estado` | ANALISTA, ADMIN | Estado del circuito, límite por segundo, fallos, usos de caché y respaldos. |
| `GET /auditoria/sesgo?mes=2026-12` | ANALISTA, ADMIN, REGULADOR | Aprobación por sexo, rango de edad y zona, y P95 observado. Mes de Bolivia (UTC−4). |

### Integración entre servicios

- **Solicitudes y créditos.** La respuesta y el evento `scoring.decision` usan el contrato `ScoringDecisionPayload` de `@neolend/shared`. El consumidor identifica duplicados por `eventId`. El modo `FALLBACK_SIN_BURO` devuelve `REVISION_MANUAL`. Con `CACHE_STALE`, el origen queda explícito para las reglas de revisión de créditos.
- **Auditoría.** Cada solicitud guarda su decisión cifrada y publica variables, pesos efectivos, contribuciones, versión y resultado. La publicación pendiente se reintenta con el mismo `eventId`. Los atributos demográficos opcionales se guardan cifrados por separado para el reporte y quedan fuera del evento y del modelo.
- **Educación.** El servicio consume `educacion.nivel` y aplica el último nivel conocido por solicitante. Una persona sin nivel registrado empieza con valor cero.
- **Simuladores.** `SIMULADORES_URL` apunta a HU-02. Se espera `GET /fuentes/:ci` con `serviciosPublicos`, `billeteras`, `ecommerce` y `recargas` normalizados entre 0 y 1, donde 1 corresponde al comportamiento más favorable. El cliente envía SOAP `ConsultarBuro` con `ci` a `POST /buro/soap` y espera `ConsultarBuroResponse` con `calidad` entre 0 y 1 o `sinHistorial=true`. `BURO_SOAP_URL` permite configurar una URL distinta.

### Operación y pruebas

- Los pesos corresponden a un modelo de demostración. Las contribuciones SHAP suman exactamente el cambio en log-odds respecto a la base. La probabilidad se transforma al rango 300–850 después de esa suma.
- Redis aplica una ventana móvil global de 10 llamadas por segundo. Las entradas se usan como vigentes por 24 h y se conservan hasta 30 días para el respaldo. Cada instancia abre el circuito al fallar 5 de las últimas 10 llamadas al buró, con timeout de 20 s y una única prueba tras 30 s.
- PostgreSQL ejecuta las migraciones al arrancar. Se mantienen dos versiones en la base y la selección activa se aplica a la siguiente evaluación.
- `npm run build:shared` y `npm run build -w @neolend/ms-scoring` compilan el servicio. Ejecuta `node --test services/ms-scoring/test/scoring.test.mjs` desde la raíz del backend para probar las contribuciones y el circuito.
- La prueba local del flujo usa `node services/ms-scoring/test/mock-sources.mjs` en el puerto 58210 y `SIMULADORES_URL=http://127.0.0.1:58210`. El servidor de prueba solo escucha en localhost y permite inducir fallos y latencias.
