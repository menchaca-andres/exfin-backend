# ADR-0006: Firma Ed25519 y cadena de hashes en auditoría

- **Estado:** Aceptada
- **Fecha:** 08/12/2026
- **Autor:** I1

## Contexto

La Superintendencia audita todas las decisiones de crédito y exige la trazabilidad completa del scoring (variables de entrada, pesos del modelo, decisión final) con firmas digitales del sistema, conservada 10 años. Tiene que poder verificar que nadie alteró, borró ni insertó registros.

## Decisión

- `ms-auditoria` consume `scoring.decision` y guarda cada decisión en una tabla de **solo inserción**: el rol del servicio tiene solo `SELECT` e `INSERT`.
- Cada registro incluye el **hash SHA-256 del registro anterior** (cadena) y el hash del propio contenido en JSON canónico.
- Cada registro se **firma con Ed25519**; la clave pública se publica en un endpoint sin autenticación.
- `scoring.decision` tiene **una sola partición** para que la cadena tenga un único orden.
- Un endpoint verifica la cadena y las firmas y señala el primer registro alterado. El `eventId` repetido no se duplica.

## Alternativas consideradas

- **Solo logs de aplicación:** se pueden editar y no prueban nada.
- **RSA-2048 / ECDSA P-256:** igual de válidos, pero Ed25519 es más rápido, sus firmas son más cortas y es determinista (sin riesgo de nonce reutilizado).
- **Blockchain:** garantía similar con muchísima más complejidad operativa.

## Consecuencias

- ✅ Cualquier alteración, borrado o inserción en el medio rompe la cadena o una firma, y se ve en qué registro.
- ✅ El regulador verifica con la clave pública, sin confiar en NeoLend.
- ✅ Garantía doble: la base impide modificar y la criptografía detecta si alguien lo logró.
- ❌ Una sola partición limita el rendimiento de `scoring.decision` (suficiente para el volumen proyectado).
- ❌ La clave privada es crítica: en producción va en un HSM o KMS.
