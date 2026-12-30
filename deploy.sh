#!/usr/bin/env bash
# Actualiza el sistema en el servidor. Uso: bash deploy.sh
#
# 1. Baja los cambios de git      2. Hace un backup de la base
# 3. Construye la imagen nueva    4. Corre las migraciones y seeders que falten
# 5. Reinicia la web y el bot     6. Verifica que respondan
#
# No borra nada: ni imágenes, ni volúmenes, ni archivos, ni backups viejos.
# Si algo falla antes del paso 5, sigue funcionando la versión anterior.
set -euo pipefail

aviso() { printf '\n\033[1m%s\033[0m\n' "$*"; }
morir() { printf '\n\033[31m%s\033[0m\n' "$*" >&2; exit 1; }
# Lee un valor del .env sin ejecutarlo.
valor() { sed -n "s/^$1=//p" .env | tail -n 1 | tr -d '\r' | sed -E "s/^'(.*)'\$/\1/; s/^\"(.*)\"\$/\1/"; }

main() {
  cd "$(dirname "${BASH_SOURCE[0]}")"
  [ -f .env ] || morir "Falta el archivo .env en $(pwd)."

  aviso "1/6 Bajando los cambios"
  git diff --quiet && git diff --cached --quiet || { git status --short; morir "Hay archivos modificados en el servidor (arriba). No los toco: revisalos antes de actualizar."; }
  git pull --ff-only || morir "No se pudo hacer git pull. No se cambió nada."

  aviso "2/6 Backup de la base"
  local contenedor base usuario archivo
  contenedor=$(valor DB_HOST); contenedor=${contenedor:-mysql}
  base=$(valor DB_NAME); base=${base:-odonto_turnos}
  usuario=$(valor DB_USER); usuario=${usuario:-odonto_turnos}
  mkdir -p respaldos && chmod 700 respaldos
  archivo="respaldos/${base}-$(date +%Y-%m-%d_%H-%M-%S).sql.gz"
  (
    umask 077
    MYSQL_PWD=$(valor DB_PASSWORD) docker exec -e MYSQL_PWD "$contenedor" \
      mysqldump -u"$usuario" --single-transaction --no-tablespaces --set-gtid-purged=OFF --hex-blob "$base" | gzip > "$archivo.parcial"
  ) || morir "Falló el backup, así que no sigo. No se cambió nada."
  gzip -dc "$archivo.parcial" | tail -n 1 | grep -q 'Dump completed' || morir "El backup quedó incompleto, así que no sigo. No se cambió nada."
  mv "$archivo.parcial" "$archivo"
  echo "Guardado en $archivo ($(du -h "$archivo" | cut -f1))"

  aviso "3/6 Construyendo la imagen"
  docker compose build || morir "Falló la construcción. Sigue funcionando la versión anterior."

  aviso "4/6 Migraciones y seeders"
  docker compose run --rm --no-deps odonto_turnos_web node --import tsx scripts/db-setup.ts \
    || morir "Falló una migración. No reinicié nada. El backup de recién está en $archivo."

  aviso "5/6 Reiniciando"
  docker compose up -d

  aviso "6/6 Verificando"
  local i
  for i in $(seq 1 30); do
    if docker exec odonto_turnos_web node -e "fetch('http://127.0.0.1:3000/icon.svg').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))" 2>/dev/null \
      && [ "$(docker inspect -f '{{.State.Running}} {{.State.Restarting}}' odonto_turnos_bot 2>/dev/null)" = "true false" ]; then
      docker compose ps
      aviso "Listo, el sistema está actualizado."
      return
    fi
    sleep 2
  done
  docker compose logs --tail 40
  morir "Algo no arrancó (arriba están los registros). El backup está en $archivo."
}

# Todo va dentro de main y se sale acá mismo: git pull puede reemplazar este archivo mientras corre.
main "$@"; exit
