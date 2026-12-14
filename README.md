# Invitación

Base Next.js con App Router, React y Sass, siguiendo la organización de `D:\Proyectos\nodo`.

## Regalos y administración

La lista final está en `lib/gifts.js`. Cada regalo admite una reserva, salvo el aporte para luna de miel, que admite varias personas y permanece disponible. La API pública solo devuelve disponibilidad; los nombres y las fechas se consultan en `/admin`, con usuario `admin` y contraseña `123`.

El servidor valida el acceso al panel y guarda una sesión de 12 horas en una cookie HttpOnly. Los valores `ADMIN_USERNAME` y `ADMIN_PASSWORD` permiten cambiar las credenciales desde el alojamiento. La clave de sesión se genera automáticamente y se conserva en el mismo almacenamiento; también se puede definir con `ADMIN_SESSION_SECRET`.

### Guardado en Vercel

Vercel no permite escribir en la carpeta del proyecto. Por eso guardar `data/regalos.json` desde una función producía el error al anotarse. La aplicación usa una base Upstash Redis cuando tiene sus variables de conexión.

1. En el proyecto de Vercel, abrir **Storage / Marketplace** y conectar **Upstash for Redis**.
2. Verificar que la integración agregue `KV_REST_API_URL` y `KV_REST_API_TOKEN` al entorno **Production**. También se aceptan `UPSTASH_REDIS_REST_URL` y `UPSTASH_REDIS_REST_TOKEN` si la base se creó directamente en Upstash. El token debe permitir escritura.
3. Volver a desplegar el proyecto para que tome las variables.
4. Verificar una reserva y consultarla desde `/admin`.

Guía oficial: https://upstash.com/docs/redis/howto/vercelintegration

Las reservas de regalos únicos se guardan con `SET NX`, que evita reservas duplicadas incluso entre distintas funciones. Los aportes se agregan a una lista con `RPUSH`. No se guardan datos de invitados en el navegador ni en el disco temporal de Vercel. Sin una base conectada, Vercel devuelve un error de disponibilidad y registra la configuración faltante en los logs.

### Desarrollo local

Sin variables Redis, las reservas se guardan en `data/regalos.json`. Se conservan los registros del formato anterior. `REGALOS_DATA_DIR` permite elegir otra carpeta persistente en un servidor propio. El archivo, la clave de sesión y los temporales se excluyen de Git. `.env.example` enumera las variables; no contiene credenciales de una base real.

## Desarrollo

```sh
npm install
npm run dev
```

En PowerShell con scripts deshabilitados, usar `npm.cmd`.

```sh
npm run lint
npm run build
npm run start
```

Después de compilar, `npm test` comprueba reservas simultáneas, aportes múltiples, autenticación, privacidad, reintentos y los formularios en el navegador. Las pruebas usan datos temporales aislados y un servicio Redis HTTP simulado; nunca usan las credenciales de producción. En Windows usan Edge; en otros sistemas instalar primero Chromium con `npx playwright install chromium`.

## Estructura

- `app/page.js`: composición de la página.
- `app/home/NombreSeccion/NombreSeccion.jsx`: secciones y su Sass `nombreSeccion.scss`.
- `app/home/index.js`: exportaciones de secciones.
- `app/components/NombreComponente/`: componentes reutilizables con su propio Sass.
- `app/components/Reveal/`: aparición sutil al entrar en pantalla, con soporte para movimiento reducido.
- `public/home/` y `public/fonts/`: recursos locales.
- `scripts/`: generadores copiados del proyecto de referencia.

```sh
npm run section -- HomeHeader home
npm run component -- NombreComponente
```

Las reglas base parten de móvil. Las adaptaciones a tablet y escritorio se incorporarán con `min-width` en cada sección una vez obtenidas las medidas del diseño.
