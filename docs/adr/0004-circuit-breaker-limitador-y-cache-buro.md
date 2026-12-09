# ADR-0004: Circuit breaker, limitador y caché para el buró

- **Estado:** Aceptada
- **Fecha:** 08/12/2026
- **Autor:** I1

## Contexto

El buró nacional corre en un mainframe IBM Z con API SOAP: acepta 10 consultas por segundo y con frecuencia tarda entre 8 y 15 segundos. El 95 % de los scores debe salir en menos de 60 s. Sin protección, un buró lento o caído arrastra todo el pipeline.

## Decisión

Cuatro capas en ms-scoring, en este orden:

1. **Limitador** global de 10 consultas por segundo (en Redis si hay varias réplicas).
2. **Caché en Redis** por `documentoHash`, vigente 24 h; con el circuito abierto se usa aunque esté vencida, marcada como `CACHE_STALE`.
3. **Circuit breaker con `opossum`:** timeout de 20 s; se abre con 50 % de fallos en las últimas 10 consultas; prueba de nuevo a los 30 s.
4. **Respaldo sin buró:** valores promedio en las variables del buró (contribución SHAP 0) y la solicitud va a revisión manual.

Detalle y tabla de escenarios en [CIRCUIT_BREAKER.md](../CIRCUIT_BREAKER.md).

## Alternativas consideradas

- **Solo reintentos con espera:** con un buró caído multiplica la carga y la latencia.
- **Consultar el buró en lote por la noche:** no sirve para solicitantes nuevos, que son la mayoría.
- **Timeout corto (5 s):** cortaría el 30 % de respuestas lentas pero válidas y abriría el circuito sin que el buró esté caído.

## Consecuencias

- ✅ El scoring nunca se cae por el buró y el peor caso queda en ~25 s.
- ✅ Nunca se excede el límite del buró.
- ✅ Las consultas repetidas en 24 h no tocan el mainframe.
- ✅ Cuando no hay datos del buró, decide una persona, no el sistema.
- ❌ Con caché vieja se decide con datos de hasta 7 días: queda marcado en la evaluación y en auditoría.
- ❌ Más estado que operar (Redis) y umbrales que ajustar con datos reales.
