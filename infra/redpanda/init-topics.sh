#!/bin/sh
set -e

BROKER="redpanda:9092"

echo "[redpanda-init] Waiting for Redpanda at $BROKER..."
until rpk cluster info --brokers "$BROKER" >/dev/null 2>&1; do
  sleep 2
done

create_topic() {
  TOPIC=$1
  PARTITIONS=$2
  echo "[redpanda-init] Ensuring topic $TOPIC (partitions=$PARTITIONS)"
  rpk topic create "$TOPIC" -p "$PARTITIONS" -r 1 --brokers "$BROKER" || true
}

# Single partition for scoring.decision to preserve strict hash-chain ordering in ms-auditoria
create_topic "scoring.decision" 1
create_topic "credito.aprobado" 3
create_topic "credito.rechazado" 3
create_topic "credito.reestructurado" 3
create_topic "credito.desembolsado" 3
create_topic "desembolso.fallido" 3
create_topic "cobranza.cuota_vencida" 3
create_topic "cobranza.acuerdo_creado" 3
create_topic "cobranza.pago_registrado" 3
create_topic "fraude.alerta" 3
create_topic "educacion.nivel" 3

echo "[redpanda-init] All topics ready:"
rpk topic list --brokers "$BROKER"
