# ADR-0001: Microservicios con una base por servicio

- **Estado:** Aceptada
- **Fecha:** 08/12/2026
- **Autor:** I1

## Contexto

El kata exige microservicios y que cada uno gestione su propia base. Los dominios (solicitud, scoring, crédito, desembolso, cobranza, inversionistas, fraude, educación, auditoría) cambian a ritmos distintos, tienen cargas distintas (el scoring recibe picos de 2 millones de solicitantes al año con 300 % de crecimiento) y los desarrollan 5 personas en paralelo durante 3 horas.

## Decisión

- 10 servicios Node 22 + TypeScript + Express + TypeORM más un gateway y un servicio de simuladores, en un monorepo con un paquete `@neolend/shared` para el contrato (eventos, cifrado, errores, validación, catálogo).
- **Una base PostgreSQL y un rol por servicio** (`svc_<servicio>`). `PUBLIC` no tiene `CONNECT` en ninguna base: un servicio no puede conectarse a la base de otro.
- Ningún servicio guarda FK hacia otra base: solo el `uuid` con índice.
- Integración síncrona solo donde la respuesta se necesita en el momento (`/internal/*` con `X-Internal-Key`); el resto, por eventos en Kafka.
- El gateway centraliza el JWT y reenvía `X-User-Id` y `X-User-Rol`.

## Alternativas consideradas

- **Monolito modular:** más simple de operar, pero no cumple la arquitectura obligatoria ni permite escalar el scoring por separado.
- **Base compartida con un esquema por servicio:** menos contenedores, pero acopla los despliegues y permite que un servicio lea tablas ajenas.

## Consecuencias

- ✅ Cada integrante trabaja y despliega su servicio sin bloquear a los demás.
- ✅ Se puede escalar ms-scoring sin tocar el resto, y una caída de ms-inversionistas no afecta la solicitud.
- ✅ El rol de solo lectura e inserción de auditoría se impone en la base, no solo en el código.
- ❌ No hay transacciones entre servicios: la consistencia entre ellos es eventual y hay que diseñar idempotencia (descarte de `eventId` repetidos).
- ❌ Más piezas que levantar: el compose tiene 16 contenedores.
