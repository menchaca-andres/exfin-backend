# ADR-0008: Modelo explicable con SHAP lineal y sin variables protegidas

- **Estado:** Aceptada
- **Fecha:** 08/12/2026
- **Autor:** I1

## Contexto

Los analistas tienen que entender y justificar cada decisión (SHAP visible), el regulador audita las variables y los pesos, y las decisiones no pueden ser discriminatorias, con auditoría de sesgo demográfico mensual.

## Decisión

- El modelo es una **regresión logística** sobre las 10 variables de `VARIABLES_MODELO`. El puntaje se escala de 300 a 850 y se reporta la probabilidad de incumplimiento.
- **SHAP exacto:** en un modelo lineal, la contribución de cada variable es `peso × (valor − promedio)` y la suma de las contribuciones explica la diferencia con el puntaje base. No hace falta aproximar.
- **Sexo, edad y zona no son variables del modelo.** Se guardan aparte (`metadataDemografica`) solo para el reporte de sesgo, que compara la tasa de aprobación por grupo.
- Los nombres de las variables son un contrato del equipo: los usan scoring, auditoría y la pantalla del analista.

## Alternativas consideradas

- **Gradient boosting o red neuronal + SHAP aproximado (KernelSHAP/TreeSHAP):** quizás más preciso, pero explicaciones aproximadas, más lentas y más difíciles de defender ante el regulador.
- **Incluir las variables demográficas y corregir después:** sesgo directo, inaceptable.

## Consecuencias

- ✅ Cada decisión se explica de forma exacta y verificable: auditoría puede recalcular el puntaje con las variables y los pesos firmados.
- ✅ El analista ve qué variable pesó más.
- ✅ El reporte de sesgo puede medir sin que el modelo use esos datos.
- ❌ Un modelo lineal no captura interacciones entre variables.
- ❌ Sacar las variables protegidas no elimina el sesgo indirecto (la zona se puede correlacionar con otras variables): por eso el reporte de sesgo es obligatorio.
