# ADR-0005: Cifrado AES-256-GCM en columnas y búsqueda con HMAC

- **Estado:** Aceptada
- **Fecha:** 08/12/2026
- **Autor:** I1

## Contexto

La regulación exige cifrar los datos financieros con AES-256. Guardamos documentos de identidad, nombres, cuentas de destino, datos de las fuentes alternativas y vectores biométricos. Los servicios necesitan buscar por documento (fraude por velocidad, caché del buró) sin descifrar toda la tabla.

## Decisión

- **AES-256-GCM a nivel de columna** con un `ValueTransformer` de TypeORM (`cifradoTransformer`, y `cifradoJsonTransformer` para objetos), con `node:crypto` y sin librerías externas.
- IV aleatorio de 12 bytes por escritura; se guarda `v1:<iv>:<tag>:<cifrado>` en base64. El tag de GCM detecta cualquier dato alterado: `descifrar` falla.
- **Clave propia por servicio** (`CIFRADO_CLAVE`, 32 bytes): comprometer una base no expone las demás.
- **Búsqueda con `documentoHash`** = HMAC-SHA256 con una clave **compartida** (`CIFRADO_CLAVE_HMAC`), para que el mismo documento dé el mismo hash en todos los servicios. Columna `char(64)` con índice.
- Si falta una clave o no mide 32 bytes, **el servicio no arranca**.
- Los eventos nunca llevan documento, nombre ni vector en claro.

## Alternativas consideradas

- **Cifrado de disco o TDE de PostgreSQL:** protege contra robo del disco, pero no contra alguien con acceso SQL ni contra un backup filtrado.
- **`pgcrypto` en la base:** la clave tendría que viajar en las consultas y quedaría en los logs de PostgreSQL.
- **Cifrado determinista (IV fijo) para poder buscar:** filtra qué filas tienen el mismo valor.

## Consecuencias

- ✅ Un volcado de la base o un backup no expone datos sensibles.
- ✅ Se detecta un dato alterado en la base.
- ✅ La búsqueda por documento sigue siendo un índice exacto.
- ❌ No se puede buscar por rango ni por parte del texto en columnas cifradas.
- ❌ Rotar una clave exige recifrar (el prefijo `v1` está pensado para convivir con una `v2`).
- ❌ El HMAC compartido es un secreto común a todos los servicios: se guarda aparte y se rota con cuidado.
