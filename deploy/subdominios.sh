#!/usr/bin/env bash
# Habilita https://<odontologo>.<dominio> en el nginx-proxy del servidor. Se corre una vez: bash deploy/subdominios.sh
#
# El certificado gratuito de Cloudflare cubre un solo nivel (*.syncodeit.com.ar). Para dos niveles
# (*.turnos-odontologicos.syncodeit.com.ar) se saca uno gratuito de Let's Encrypt, que se renueva solo.
#
# Antes, en Cloudflare:
#   1. DNS: registro A, nombre *.turnos-odontologicos, IP del servidor, "Solo DNS" (nube gris).
#   2. Token de API con permiso Zona > DNS > Editar, solo para tu dominio.
set -euo pipefail
morir() { printf '\n\033[31m%s\033[0m\n' "$*" >&2; exit 1; }

NGINX=${NGINX:-/opt/docker/nginx-proxy/conf.d}
CONTENEDOR=${CONTENEDOR:-nginx-proxy}
LE=${LE:-/opt/docker/letsencrypt}
CRON=${CRON:-/etc/cron.d/odonto-certificado}

main() {
  local aqui; aqui=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
  [ -f "$aqui/.env" ] || morir "Falta el archivo .env en $aqui."
  local url dominio puerto
  url=$(sed -n 's/^APP_URL=//p' "$aqui/.env" | tail -n 1 | tr -d "\r'\"")
  dominio=$(printf '%s' "$url" | sed -E 's#^https?://##; s#[/:].*$##')
  puerto=$(sed -n 's/^PUERTO=//p' "$aqui/.env" | tail -n 1 | tr -d "\r'\""); puerto=${puerto:-9024}
  [ -n "$dominio" ] || morir "No encuentro APP_URL en el .env."
  [ -d "$NGINX" ] || morir "No existe la carpeta $NGINX."
  local certs="$NGINX/certs/$dominio" conf="$NGINX/$dominio-subdominios.conf"

  if [ "${1:-}" != "renovar" ]; then
    echo "Voy a habilitar https://*.$dominio"
    mkdir -p "$LE" && chmod 700 "$LE"
    if [ ! -f "$LE/cloudflare.ini" ]; then
      local token correo
      read -rsp "Token de API de Cloudflare (no se ve al pegarlo): " token; echo
      read -rp "Tu correo, para los avisos de Let's Encrypt: " correo
      [ -n "$token" ] && [ -n "$correo" ] || morir "Faltan datos."
      ( umask 077; printf 'dns_cloudflare_api_token = %s\n' "$token" > "$LE/cloudflare.ini"; printf '%s\n' "$correo" > "$LE/correo" )
    fi
  fi

  # Si el certificado todavía sirve, certbot no pide otro.
  docker run --rm -v "$LE:/etc/letsencrypt" certbot/dns-cloudflare certonly --non-interactive --agree-tos -m "$(cat "$LE/correo")" \
    --dns-cloudflare --dns-cloudflare-credentials /etc/letsencrypt/cloudflare.ini --dns-cloudflare-propagation-seconds 40 \
    --keep-until-expiring --cert-name "$dominio" -d "*.$dominio" \
    || morir "No se pudo sacar el certificado. Si el token está mal, borrá $LE/cloudflare.ini y corré esto de nuevo."

  mkdir -p "$certs"
  local cambio=0 f
  for f in fullchain privkey; do
    if ! cmp -s "$LE/live/$dominio/$f.pem" "$certs/$f.pem"; then ( umask 077; cp -L "$LE/live/$dominio/$f.pem" "$certs/$f.pem" ); cambio=1; fi
  done

  if [ ! -f "$conf" ]; then
    cambio=1
    cat > "$conf" <<NGINX_CONF
# Un sitio por odontólogo. Generado por deploy/subdominios.sh
server {
    listen 80;
    server_name *.$dominio;
    return 301 https://\$host\$request_uri;
}
server {
    listen 443 ssl;
    server_name *.$dominio;
    ssl_certificate     /etc/nginx/conf.d/certs/$dominio/fullchain.pem;
    ssl_certificate_key /etc/nginx/conf.d/certs/$dominio/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    client_max_body_size 5M;
    location / {
        proxy_pass http://172.17.0.1:$puerto;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$remote_addr;
        proxy_set_header X-Forwarded-Proto https;
        proxy_read_timeout 60s;
    }
}
NGINX_CONF
    # Un conf con errores tiraría todos los sitios en el próximo reinicio: si no pasa la prueba, se desactiva.
    if ! docker exec "$CONTENEDOR" nginx -t; then mv "$conf" "$conf.off"; morir "nginx rechazó la configuración. La desactivé ($conf.off) y tus otros sitios siguen igual."; fi
  fi
  [ "$cambio" = 0 ] || { docker exec "$CONTENEDOR" nginx -t && docker exec "$CONTENEDOR" nginx -s reload; }

  if [ "${1:-}" != "renovar" ]; then
    printf '17 4 * * 1 root bash %q/deploy/subdominios.sh renovar >> /var/log/odonto-certificado.log 2>&1\n' "$aqui" > "$CRON"
    printf '\n\033[1mListo. Los subdominios de %s ya tienen HTTPS y el certificado se renueva solo.\033[0m\n' "$dominio"
  fi
}
main "$@"; exit
