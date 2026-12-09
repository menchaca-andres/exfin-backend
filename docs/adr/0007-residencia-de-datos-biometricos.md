# ADR-0007: Residencia de datos biométricos y procesamiento local

- **Estado:** Aceptada
- **Fecha:** 08/12/2026
- **Autor:** I1

## Contexto

La regulación local exige que los datos biométricos nunca salgan del país. Eso impide usar servicios de reconocimiento facial en la nube de proveedores extranjeros. Al mismo tiempo, el sistema tiene que comparar la cara del documento con una base de identidades robadas en menos de 2 segundos.

## Decisión

- El **OCR y la extracción del vector biométrico** se hacen en infraestructura propia dentro del país (en el MVP, el servicio `simuladores` corre en la red local del compose y no guarda la imagen).
- **ms-fraude** y su base (vectores e identidades robadas) corren en **dos centros de datos locales**, activo-activo, que replican solo entre sí.
- La comparación es por similitud coseno contra la base local de identidades robadas, más reglas de velocidad por `documentoHash` y dispositivo.
- La app sube la foto **directo al endpoint local** y recibe un `verificacionId`; la nube solo pide con él los datos del documento y el resultado (`riesgo` y `motivos`). La foto y el vector nunca pasan por las regiones de nube. Los eventos nunca llevan el vector.
- En el MVP todo corre en un solo compose local, por eso ms-solicitudes pasa el vector a ms-fraude por la red interna.
- Los vectores se guardan cifrados con AES-256-GCM.

## Alternativas consideradas

- **API de reconocimiento facial de un proveedor cloud extranjero:** mejor precisión, pero prohibida por la regulación.
- **Proveedor cloud con región en el país:** depende de que exista y de que su contrato garantice que los datos no salen; se puede revisar más adelante.

## Consecuencias

- ✅ Cumplimiento por diseño: la arquitectura no tiene un camino por el que la biometría salga.
- ✅ Latencia baja: la comparación es local.
- ❌ Hay que operar centros de datos propios y mantener el modelo de reconocimiento.
- ❌ ms-fraude queda fuera de las regiones de nube: necesita un enlace privado y su propio plan de continuidad.
