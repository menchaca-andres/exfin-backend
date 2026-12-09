# Estrategia de circuit breaker para el buró de crédito

El buró nacional corre en un mainframe IBM Z con una API SOAP. Acepta como máximo **10 consultas por segundo** y con frecuencia tarda **entre 8 y 15 segundos**. Si ms-scoring lo llamara directo, un buró lento bloquearía todos los scores y un buró caído tumbaría el pipeline.

La protección son cuatro capas en ms-scoring, en este orden: **limitador → caché → circuit breaker → respaldo**. Decisión en [ADR-0004](adr/0004-circuit-breaker-limitador-y-cache-buro.md).

> Diseño de la estrategia (HU-13). La implementación es de **I3** (HU-05): si algún detalle cambia al implementarlo, manda el código y este archivo se actualiza.

## Estados del circuito

```mermaid
%% Estados del circuit breaker del buró (opossum)
stateDiagram-v2
  [*] --> Cerrado
  Cerrado --> Cerrado: éxito o fallo aislado
  Cerrado --> Abierto: ≥ 50 % de fallos en las últimas 10 consultas<br/>(timeout de 20 s, 5xx o 429)
  Abierto --> Abierto: no llama al buró<br/>caché vieja o respaldo sin buró
  Abierto --> Semiabierto: pasan 30 s
  Semiabierto --> Cerrado: la consulta de prueba responde bien
  Semiabierto --> Abierto: la consulta de prueba falla
```

![circuit-breaker](diagramas/circuit-breaker.png)

*Fuente: [diagramas/circuit-breaker.mmd](diagramas/circuit-breaker.mmd) · PNG: [diagramas/circuit-breaker.png](diagramas/circuit-breaker.png)*

| Estado | Qué hace ms-scoring |
|---|---|
| **Cerrado** | Llama al buró normalmente y cuenta éxitos y fallos en una ventana de las últimas 10 consultas |
| **Abierto** | No llama al buró. Responde al instante con caché vieja o con el respaldo sin buró |
| **Semiabierto** | Deja pasar una consulta de prueba. Si responde bien, cierra; si falla, vuelve a abrir |

## Umbrales

| Parámetro | Valor | Opción de `opossum` |
|---|---|---|
| Timeout por consulta | 20 s | `timeout: 20000` |
| Ventana | últimas 10 consultas | `rollingCountBuckets: 10`, `volumeThreshold: 10` |
| Apertura | 50 % de fallos en la ventana | `errorThresholdPercentage: 50` |
| Prueba en semiabierto | a los 30 s | `resetTimeout: 30000` |
| Cuenta como fallo | timeout, HTTP 5xx, 429, SOAP Fault | `errorFilter` deja pasar solo los 400 de datos inválidos |

¿Por qué 20 s? El buró tarda hasta 15 s cuando está lento pero sano. Con 20 s, esas respuestas lentas todavía llegan y el circuito no se abre por latencia normal. Y 20 s dejan margen para que el score salga antes de los 60 s del objetivo.

## Limitador: 10 consultas por segundo

- Un token bucket de 10 tokens por segundo (`bottleneck` o propio) delante del breaker.
- Una consulta que no consigue token espera en cola hasta 2 s. Si no lo consigue, se trata como fallo de capacidad: va a caché vieja o al respaldo, **nunca** al buró.
- Así el buró nunca ve más de 10 consultas por segundo y no devuelve 429. Si igual llega un 429, cuenta como fallo del breaker.
- Con varias réplicas de ms-scoring, el bucket vive en Redis (`INCR` con `EXPIRE` de 1 s por segundo calendario) para que el límite sea **global**, no por réplica.

## Caché inteligente en Redis

| Aspecto | Valor |
|---|---|
| Clave | `buro:<documentoHash>`: nunca el documento en claro |
| Valor | la respuesta del buró, cifrada con `cifrar()`, más `guardadoEn` |
| Vigencia | **24 horas** |
| Retención | 7 días (`EXPIRE`), para tener caché vieja cuando el circuito está abierto |
| Lectura | caché vigente → se usa sin llamar al buró (`buroEstado = CACHE_FRESH`) |
| Con circuito abierto | caché vencida → se usa igual, marcada como vieja (`CACHE_STALE`) |
| Métricas | aciertos, fallos y aciertos con caché vieja, expuestos en el endpoint del estado del circuito |

## Respaldo sin buró

Sin caché y con el circuito abierto:

1. Las variables `deudaBuroVigente` y `atrasosBuro12m` toman el **valor de respaldo**: el promedio de la población. Así su contribución SHAP es 0 y no favorece ni castiga.
2. El puntaje se calcula igual, con las otras 8 variables.
3. `buroEstado = FALLBACK_SIN_BURO` y la solicitud **va a revisión manual**, aunque el monto sea menor a 500 USD.
4. El analista ve en la bandeja que el buró no estaba disponible.

## Qué pasa en cada escenario

| Escenario | Circuito | Caché | Resultado | `buroEstado` | Decisión |
|---|---|---|---|---|---|
| Buró normal, documento nuevo | Cerrado | No | Consulta SOAP (menos de 1 s, o hasta 15 s el 30 % de las veces) | `OK` | Automática si corresponde |
| Buró normal, documento consultado hoy | Cerrado | Vigente | No llama al buró | `CACHE_FRESH` | Automática si corresponde |
| Buró lento (15 s) | Cerrado | No | Espera la respuesta, dentro del timeout de 20 s | `OK` | Automática; el score tarda ~16 s |
| Buró colgado (más de 20 s) | Cerrado → cuenta fallos | No | Timeout a los 20 s, va al respaldo | `FALLBACK_SIN_BURO` | Revisión manual |
| Buró caído (503), 5 de las últimas 10 fallan | **Se abre** | — | Deja de llamar | — | — |
| Circuito abierto, hay caché vieja | Abierto | Vencida | Respuesta inmediata con datos viejos | `CACHE_STALE` | Automática si corresponde, con aviso |
| Circuito abierto, sin caché | Abierto | No | Respuesta inmediata con peso de respaldo | `FALLBACK_SIN_BURO` | **Revisión manual** |
| Pasan 30 s con el circuito abierto | Semiabierto | — | Una consulta de prueba | — | Cierra o vuelve a abrir |
| Ráfaga de más de 10 solicitudes por segundo | Cerrado | — | El limitador las encola; las que esperan más de 2 s van a caché o respaldo | `OK` / `CACHE_*` / `FALLBACK_SIN_BURO` | Según el caso |

## Cómo mostrarlo en la demo

1. Entrar como ADMIN a `/simulador` y poner el buró en **CAIDO**.
2. Pedir créditos con `moroso@` y `sinhistorial@` hasta acumular fallos: el indicador de ms-scoring pasa a **ABIERTO**.
3. Pedir con `buenpagador@`: sale con `CACHE_STALE` si ya se había consultado, o con `FALLBACK_SIN_BURO` y a revisión manual si no.
4. Volver a **NORMAL**: a los 30 s el circuito pasa a semiabierto y con la siguiente consulta se cierra.
