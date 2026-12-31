# Odonto Turnos

Sistema de turnos para **varios odontólogos**: cada uno con su página, su agenda, sus consultorios y su WhatsApp.
Next.js 16, MySQL (o MariaDB) y Baileys para WhatsApp.

| Dirección | Quién entra | Para qué |
| --- | --- | --- |
| `dominio.com/admin` | Vos | Dar de alta odontólogos, consultorios incluidos, precio, pagos, suspender |
| `dra-perez.dominio.com` | Pacientes | Ver la página y sacar turno |
| `dra-perez.dominio.com/admin` | La odontóloga | Agenda, pacientes, consultorios, horarios, su página, su WhatsApp |

## En tu compu

Necesitás Node.js 20.12 o más nuevo, Git y MySQL 8 (o el MariaDB de XAMPP) prendido.

```bash
npm install
npm run db:setup   # crea .env, la base y las tablas; repetirlo aplica lo que falte
npm run db:demo    # opcional: un odontólogo de ejemplo con pacientes inventados
npm run dev        # web y bot juntos
```

- Tu dashboard: <http://localhost:3000/admin>. La primera vez creás tu cuenta.
- El ejemplo: <http://demo.localhost:3000>, y su backoffice en `/admin` (`demo@example.com` / `demo-demo`).

Otros comandos: `npm test` (usa una base aparte), `npm run bot:simular demo` (charlar con el bot sin WhatsApp).

## En el servidor

Primera vez: crear la base y el usuario en MySQL, clonar el repo y crear el `.env` (`DB_PASSWORD`, `APP_URL`, `RED_MYSQL`, `PUERTO`). Después, para instalar y para cada actualización:

```bash
bash deploy.sh
```

Hace `git pull`, backup en `respaldos/`, construye, corre migraciones y seeders nuevos, reinicia y verifica. No borra nada, así que las imágenes y los backups viejos se acumulan: conviene mirar el disco cada tanto.

**Volver atrás un backup** (reemplaza los datos actuales): `gzip -dc respaldos/ARCHIVO.sql.gz | docker exec -i mysql mysql -uroot -p"CLAVE" odonto_turnos`

### Subdominios

`bash deploy/subdominios.sh`, una sola vez, habilita `https://*.tu-dominio` en el nginx-proxy con un certificado gratuito que se renueva solo. Las instrucciones están al principio del archivo.

Alternativa sin certificado extra: `DOMINIO_ODONTOLOGOS=syncodeit.com.ar` en el `.env` hace que cuelguen un nivel más arriba (`dra-perez.syncodeit.com.ar`), que Cloudflare ya cubre gratis.

## Migraciones y seeders

Van en `db/migraciones/` como `002_loquesea.sql` (o `.ts` con `export async function aplicar(con)`). Se aplican en orden, una sola vez, y quedan anotados en la tabla `migraciones`. Una vez subido, un archivo no se edita: se agrega otro.

## Cómo está armado

```
db/migraciones/         esquema y cambios
src/lib/                reglas: disponibilidad, turnos, altas, página, dominios
src/bot/                conexion.ts (un WhatsApp por odontólogo), conversacion.ts (el diálogo), flujo.ts (motor de los flujos), tareas.ts (recordatorios)
src/proxy.ts            elige plataforma u odontólogo según el dominio
src/app/plataforma/     tu dashboard
src/app/admin/          backoffice del odontólogo
src/app/(publica)/      página de los pacientes
```

- **Separación de datos:** toda función de `src/lib` recibe primero el odontólogo (`od`) y toda consulta filtra por él. El `od` sale del dominio o de la sesión, nunca de lo que manda el navegador. `tests/aislamiento.test.ts` lo verifica.
- **Un odontólogo, varios consultorios:** los horarios son de cada consultorio, pero un turno en uno ocupa al odontólogo en todos.
- **La sesión de WhatsApp** de cada uno está en la tabla `wa_sesion`. Quien tenga esa tabla puede usar esos WhatsApp: cuidá los backups.

## Flujos del bot

Cada odontólogo arma los suyos en **Flujos del bot** y el administrador puede cargárselos desde la ficha de cada uno. Se editan con cajas y flechas, se prueban sin mandar nada y el bot usa solo la versión publicada. Sin ningún flujo activo, contesta con la conversación original.

- Se importan y descargan en JSON (`{ name, graph: { nodes, edges } }`). Hay uno listo en `ejemplos/flujo-corto.json`.
- También acepta los de `break_crm`: "Etiquetar" y "Crear oportunidad" se sacan, y "Chat con IA" pasa a respuestas guardadas.
- Sacar, ver, cambiar y cancelar turnos son pasos cerrados: un flujo decide cuándo aparecen, no cómo reservan.
- El paciente siempre puede escribir *menú*, *mis turnos* o *persona*.

## Sobre WhatsApp

La vinculación por QR usa una librería **no oficial**. WhatsApp no la avala y puede suspender números. El bot reduce el riesgo respondiendo solo a quien escribe y avisando de a poco, pero no lo elimina: conviene que cada odontólogo lo sepa. La alternativa sin ese riesgo es la API oficial de WhatsApp Business, que tiene costo y no usa QR.
