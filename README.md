# Odonto Turnos

Turnos para un consultorio odontológico por **web** y por **WhatsApp**, con un **backoffice** para el odontólogo.
Next.js 16, MySQL (o MariaDB) y Baileys para WhatsApp.

## Ponerlo en marcha

Necesitás Node.js 20.12 o más nuevo y MySQL 8 (o el MariaDB que trae XAMPP) prendido.

```bash
npm install
npm run db:setup   # crea .env, la base, las tablas y los datos iniciales
npm run dev        # prende la web y el bot juntos
```

Si tu MySQL no usa `root` sin contraseña, `db:setup` va a fallar la primera vez: corregí el `.env` que creó y volvé a correrlo.

1. Entrá a <http://localhost:3000/admin> y creá tu cuenta. Es la única: después esa pantalla pide ingresar.
2. En **Ajustes** cargá nombre, dirección y teléfono. En **Horarios**, los días de atención.
3. En **WhatsApp** tocá **Mostrar código QR** y escanealo desde el celular (Dispositivos vinculados).
4. Desde otro celular escribile `turno` a ese número.

Para ver la agenda con datos inventados: `npm run db:demo`. Para sacarlos: `npm run db:demo -- borrar`.

## Comandos

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Web y bot en desarrollo |
| `npm run build` y `npm start` | Web y bot en producción |
| `npm run bot` | Solo el bot |
| `npm run bot:simular` | Charlar con el bot en la terminal, sin WhatsApp |
| `npm test` | Pruebas (usan una base aparte, `<DB_NAME>_test`) |

## Con Docker

El `docker-compose.yml` levanta la web y el bot. Usa un MySQL que ya exista, conectándose a su red.

1. Crear la base y el usuario, y cargar `db/instalar.sql` una sola vez.
2. Crear un `.env` en esta carpeta con `DB_PASSWORD`, `APP_URL`, `RED_MYSQL` (la red de Docker donde está MySQL) y, si hace falta, `DB_HOST`, `DB_NAME`, `DB_USER` y `PUERTO`.
3. `docker compose build && docker compose up -d`

Para actualizar: `git pull && docker compose build && docker compose up -d`. Registros: `docker compose logs -f`.

## Cómo está armado

```
db/schema.sql         tablas
src/lib/              reglas: disponibilidad, turnos, feriados, teléfonos
src/bot/              proceso de WhatsApp
  conversacion.ts     el diálogo (no depende de WhatsApp, por eso se puede simular)
  tareas.ts           recordatorios y cola de avisos
  index.ts            conexión, QR y reconexión
src/app/(publica)/    la web de los pacientes
src/app/admin/        el backoffice
```

- La web y el bot son **dos procesos** que se comunican por MySQL. Si el bot se cae, la web sigue dando turnos.
- Los dos usan las mismas funciones de `src/lib/turnos.ts`. Un candado en la base impide que dos personas se queden con el mismo horario.
- La sesión de WhatsApp se guarda en la tabla `wa_sesion`. Quien tenga esa tabla puede usar el WhatsApp vinculado: cuidá los backups.

## Antes de publicarlo

- **Hosting:** hace falta un servidor que quede prendido (un VPS). En Vercel y similares la web anda, pero el bot no, porque necesita estar siempre conectado.
- Usá HTTPS y poné la dirección real en `APP_URL`: es la que va en los enlaces de los mensajes.
- Creá un usuario de MySQL propio para esta base, no uses `root`.
- Creá la cuenta del backoffice **antes** de abrir el sitio al público: la primera persona que entra a `/admin` es quien la crea.
- Si hay un proxy adelante (Nginx, Caddy), que mande `X-Forwarded-For` y `X-Forwarded-Proto`.
- Se guardan datos personales y de salud (ley 25.326): hacé backups y limitá quién accede.

## Sobre WhatsApp

La vinculación por QR funciona como WhatsApp Web, con una librería **no oficial**. WhatsApp no la avala y puede suspender números que manden mensajes masivos. El bot está pensado para reducir ese riesgo: responde a quien le escribe y solo manda avisos de turnos pedidos. Si querés riesgo cero, la alternativa es la API oficial de WhatsApp Business, que no usa QR y tiene costo.
