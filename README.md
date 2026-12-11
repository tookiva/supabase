# TurnoGo

**Tu tiempo vale. No lo pierdas en una fila**

Turnos digitales sin registro y con actualización en vivo. El panel de administración funciona con Supabase Auth; el frontend usa React, TypeScript y Tailwind CSS. El QR se genera en el navegador, sin servicios externos.

## Qué incluye

- **Clientes sin registro:** solicitan su turno desde el celular, ven el turno en atención, cuántas personas van por delante y la espera estimada; reciben una alerta visual y sonora cuando les toca, y pueden cancelar.
- **Panel de administración:** acceso con correo y contraseña (Supabase Auth), llamada del siguiente cliente, finalizar, saltar o cancelar turnos, tiempo promedio configurable, estadísticas del día con gráfico por hora y QR descargable.
- **Pantalla para el local (`/tv/:slug`):** muestra en grande el turno en atención y los siguientes, ideal para un televisor.
- **Demo interactiva (`/demo` y `/admin`):** Barbería Devin con cinco clientes ficticios, paneles de administración y cliente lado a lado, actualizados en vivo por Supabase Realtime. No requiere iniciar sesión. Para registrar tu propio negocio, crea una cuenta en `/cuenta`.
- **Realtime sin recargar:** cada cambio actualiza todas las pestañas y dispositivos abiertos.

## Configuración rápida

1. Crea un proyecto de Supabase y ejecuta `supabase/migrations/20260301000000_turnogo.sql` en el editor SQL, **o** ejecuta `npx supabase link --project-ref TU_REFERENCIA` seguido de `npx supabase db push`. También puedes conectar el repositorio desde **Project Settings → Integrations → GitHub** para que las migraciones se apliquen al hacer push a `main`.
2. En **Authentication → Sign In / Providers**, habilita Email. En **URL Configuration**, añade `http://localhost:5173/admin` y tu futura URL de producción terminada en `/admin` a las URLs permitidas. Para probar el registro sin confirmar correo, desactiva **Confirm email**.
3. Copia `.env.example` a `.env.local`. Completa `VITE_SUPABASE_URL` con la URL del proyecto y `VITE_SUPABASE_ANON_KEY` con su clave pública (anon o publishable). Nunca uses `service_role`.
4. Con Node.js 22.12 o posterior: `npm ci` y `npm run dev`. Abre `http://localhost:5173`.

Para usar Supabase localmente, ejecuta `npx supabase start` con Docker y usa la URL y la clave pública que imprime el comando.

## Prueba en dos pestañas o dispositivos

1. Abre **Demo**. Deja abierto el panel administrativo y abre el enlace de **Comparte tu fila** en otra pestaña (o escanea el QR desde un teléfono si la URL es accesible).
2. En la segunda pestaña, solicita un turno. Comprueba que el panel de la primera pestaña muestra el nuevo cliente sin recargar. Con las cinco muestras iniciales verás cinco personas por delante. Repite **Llamar** y **Finalizar** hasta que llegue tu número: el cliente recibe el aviso «¡Te toca!» con sonido y vibración, y el panel incrementa **Atendidos hoy** al terminar.
3. Solicita otro turno y cancélalo desde la vista cliente: debe desaparecer del panel de la primera pestaña. **Reiniciar demo** restaura las cinco muestras sin reutilizar números. Abre la **Pantalla TV** para ver el turno actual en grande.
4. En **Cuenta** (`/cuenta`), crea tu propia fila real con correo y contraseña y comparte su QR.

Las estadísticas muestran atenciones finalizadas en el día, en la zona horaria de Santiago de Chile. La posición indica cuántos turnos en espera están por delante, y la estimación incluye el tiempo restante de la atención en curso.

## Despliegue y seguridad

Ejecuta `npm run lint` y `npm run build`. Publica `dist/` como un sitio estático con las mismas variables públicas durante la compilación. Se incluyen reglas SPA para Vercel (`vercel.json`) y Netlify (`public/_redirects`). Configura el dominio desplegado como **Site URL** de Supabase Auth y permite la redirección a `/admin`.

Los datos privados están fuera del esquema público, con RLS y sin acceso directo desde el navegador. Cada número se asigna transaccionalmente por negocio y nunca se reutiliza; para cancelar desde el cliente se requiere su token privado, guardado en el navegador. Las operaciones de administración validan el propietario autenticado, y las de la demo solo aplican a la fila compartida de demostración. Realtime publica solo un indicador de cambio por fila: cada vista vuelve a consultar su RPC, sin difundir nombres ni credenciales.

Pruebas SQL: con el proyecto local iniciado, ejecuta `npx supabase test db`.
