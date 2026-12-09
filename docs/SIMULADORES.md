# Simuladores de APIs externas (HU-02)

Servicio `simuladores`, puerto **3010**, sin base de datos: todo en memoria, con los datos del catálogo de `@neolend/shared`.
Corre dentro del compose: la imagen del documento y los vectores biométricos no salen de la red local.

- **Desde otro servicio** (dentro de Docker): `http://simuladores:3010/...` (`SIMULADORES_URL`). No hace falta token.
- **Desde el frontend:** `/api/simuladores/...` por el gateway, con JWT.

Los datos son deterministas: el mismo documento devuelve siempre el mismo historial y el mismo perfil devuelve siempre el mismo vector biométrico.

## Buró de crédito (SOAP) · lo usa I3

`POST /buro/soap` · `Content-Type: text/xml` · contrato en `GET /buro/soap?wsdl`

```xml
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"
                  xmlns:bur="urn:neolend:simulador:buro:v1">
  <soapenv:Body>
    <bur:ConsultarHistorial>
      <bur:documento>4789123</bur:documento>
    </bur:ConsultarHistorial>
  </soapenv:Body>
</soapenv:Envelope>
```

Respuesta 200:

```xml
<bur:ConsultarHistorialResponse>
  <bur:consultaId>…</bur:consultaId>
  <bur:documento>4789123</bur:documento>
  <bur:encontrado>true</bur:encontrado>
  <bur:deudaVigente moneda="USD">120.00</bur:deudaVigente>
  <bur:atrasos12m>0</bur:atrasos12m>
  <bur:calificacion>A</bur:calificacion>          <!-- A..E o SIN_HISTORIAL -->
  <bur:entidadesConDeuda>1</bur:entidadesConDeuda>
  <bur:fechaConsulta>2026-12-08T22:00:00.000Z</bur:fechaConsulta>
</bur:ConsultarHistorialResponse>
```

| Situación | HTTP | Cuerpo |
|---|---|---|
| Más de 10 consultas por segundo en total | **429** + `Retry-After: 1` | SOAP Fault `LIMITE_EXCEDIDO` |
| Modo `CAIDO` | **503** | SOAP Fault `BURO_NO_DISPONIBLE` |
| XML sin `ConsultarHistorial` o sin documento | 400 | SOAP Fault `SOLICITUD_INVALIDA` |
| Modo `NORMAL` | 200 | el 30 % tarda entre 8 y 15 s; el resto, menos de 0,3 s |
| Modo `LENTO` | 200 | todas tardan 15 s |

`SIN_HISTORIAL` no figura en el buró: `encontrado=false`, deuda 0, calificación `SIN_HISTORIAL`.

**Modo (control de la demo):** `GET /simuladores/buro/modo` devuelve el estado y las estadísticas. `POST /simuladores/buro/modo` `{ "modo": "NORMAL" | "LENTO" | "CAIDO" }` solo lo puede hacer ADMIN. También responde en `/buro/modo`.

## Reporte de mora al buró · lo usa I5

`POST /buro/reporte-mora` (JSON) `{ creditoId, diasMora, montoVencido, ...cualquier otro campo }` → 201 `{ acuseId, estado: 'RECIBIDO', recibidoEn }`.
`GET /buro/reportes-mora` lista los últimos 100.

## Fuentes alternativas · las usa I3

| Endpoint | Devuelve (además de `fuente`, `documento`, `consultadoEn`) |
|---|---|
| `GET /fuentes/servicios-publicos/:documento` | `puntualidadServicios` (%), `mesesHistorialServicios`, `servicios[]`, `facturas[]` de luz, agua y telefonía de 12 meses (`mes`, `tipo`, `monto`, `aTiempo`, `diasAtraso`) |
| `GET /fuentes/billeteras/:documento` | `recargasMovilesMes`, `transaccionesBilleteraMes`, `saldoPromedioBilletera` (USD), `meses[]` |
| `GET /fuentes/ecommerce/:documento` | `comprasEcommerce12m`, `tasaDevoluciones` (%), `devoluciones`, `contracargos`, `montoTotalUsd`, `meses[]` |

Los campos de resumen tienen **el mismo nombre que la variable del modelo** (`VARIABLES_MODELO`). Cada fuente tarda entre 100 y 500 ms.

| Perfil | puntualidad | meses | recargas/mes | tx/mes | saldo | compras | devol. | buró |
|---|---|---|---|---|---|---|---|---|
| BUEN_PAGADOR | 97,2 % | 60 | ~8 | ~45 | ~320 | 24 | 0 % | A, deuda 120, 0 atrasos |
| SIN_HISTORIAL | 91,7 % | 18 | ~10 | ~60 | ~150 | 15 | 0 % | no encontrado |
| MOROSO | 44,4 % | 36 | ~2 | ~8 | ~12 | 6 | 33,3 % | E, deuda 3800, 7 atrasos |
| IDENTIDAD_ROBADA | 86,1 % | 40 | ~5 | ~25 | ~90 | 10 | 10 % | B, sin deuda |
| MONTO_ALTO | 97,2 % | 84 | ~12 | ~80 | ~1500 | 40 | 0 % | A, deuda 900 |

Un documento que no es de la demo recibe valores medios, siempre los mismos para ese documento.

## OCR y biometría · lo usa I2

`POST /ocr/documento` · `multipart/form-data` con la imagen (campo `imagen`, imagen o PDF, máx. 10 MB) y el campo de texto `perfilDemo`.

```json
{
  "documento": "4789123", "nombres": "María", "apellidos": "Quispe Mamani",
  "fechaNacimiento": "1993-05-14", "sexo": "F", "zona": "La Paz - Zona Sur",
  "vectorBiometrico": [/* 128 números, norma 1 */],
  "perfilDemo": "BUEN_PAGADOR", "confianza": 0.97,
  "procesamiento": { "ubicacion": "LOCAL-BO", "imagenAlmacenada": false, "enviadaAExternos": false, "bytesProcesados": 48211, "duracionMs": 512 }
}
```

- Sin `perfilDemo`, inventa una persona a partir de la imagen: la misma imagen da siempre la misma persona.
- El vector de un perfil es siempre el mismo.

## Identidades robadas (semilla de ms-fraude) · lo usa I2

`GET /simuladores/identidades-robadas` → `{ dimension: 128, umbralSugerido: 0.9, similitudMaximaPerfilIdentidadRobada, identidades: [{ id, denuncia, denunciadoEn, vectorBiometrico }] }`

- 20 identidades. Una tiene **similitud coseno ≈ 0,98** con el vector del perfil `IDENTIDAD_ROBADA`.
- Los demás perfiles quedan por debajo de ~0,3 contra todas.
- Con un umbral de 0,9 se detecta solo ese caso.

## Mensajería · la usa I5

`POST /mensajeria/enviar` `{ canal: 'WHATSAPP'|'SMS'|'EMAIL', destino, texto, origen? }` → 201 `{ mensajeId, estado: 'ENTREGADO', enviadoEn }`.
`GET /mensajeria/bandeja[?canal=SMS]` devuelve los últimos 100, del más nuevo al más viejo. Pon `origen: 'ms-cobranza'` para que se vea en la bandeja de la demo.

## Canales de desembolso · los usa I4

`POST /desembolso/:canal/transferir` con canal `BILLETERA`, `BANCO` o `CORRESPONSAL` · `{ referencia, destino, monto }`

| Caso | HTTP | Respuesta |
|---|---|---|
| Éxito | 201 | `{ transferenciaId, referencia, canal, estado: 'COMPLETADA', monto, destino (enmascarado), completadaEn, repetida: false }` |
| Corresponsal | 201 | además `codigoRetiro` (8 dígitos) y `codigoVenceEn` (+48 h) |
| Misma `referencia` y mismos datos | 200 | la misma transferencia, `repetida: true` (no paga dos veces) |
| Misma `referencia` con otros datos | 409 | `REFERENCIA_REUTILIZADA` |
| `destino` que termina en `999` | **422** | `TRANSFERENCIA_RECHAZADA`, `details.motivo = 'CUENTA_DESTINO_INVALIDA'` |
| Canal desconocido | 400 | `VALIDATION_ERROR` |

Solo se guardan las transferencias exitosas: una referencia que falló se puede reintentar, también por otro canal.
`GET /desembolso/transferencias` lista las últimas 100.

## Catálogo

`GET /simuladores/perfiles` devuelve los 5 perfiles con documento, nombre, monto sugerido, resultado esperado y el email del usuario de la demo.

## Pantalla `/simulador` (solo ADMIN)

En el frontend, menú "Simulador de la demo": los tres botones del modo del buró con su estado y estadísticas, la bandeja de mensajes (se actualiza cada 3 s) y la lista de perfiles.
