#!/bin/sh
# Renderiza todos los diagramas Mermaid de esta carpeta a PNG.
# Uso (desde la raíz del backend): sh docs/diagramas/render.sh
set -e
cd "$(dirname "$0")"
for f in *.mmd; do
  echo "Renderizando $f"
  npx -p @mermaid-js/mermaid-cli mmdc -i "$f" -o "${f%.mmd}.png" -b white -s 2
done
