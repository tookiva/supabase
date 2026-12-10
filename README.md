# TurnoGo

**Tu tiempo vale. No lo pierdas en una fila**

Turnos digitales sin registro y con actualización en vivo. El panel de administración funciona con Supabase Auth; el frontend usa React, TypeScript y Tailwind CSS. El QR se genera en el navegador, sin servicios externos.

## Configuración rápida

1. Crea un proyecto de Supabase y ejecuta `supabase/migrations/20260301000000_turnogo.sql` en el editor SQL, **o** ejecuta `npx supabase link --project-ref TU_REFERENCIA` seguido de `npx supabase db push`.
2. En **Authentication → Sign In / Providers**, habilita Email y **Anonymous Sign-Ins**. La segunda opción solo es necesaria para la demo: le da a cada visitante una sesión separada y una Barbería Santiago propia con cinco clientes ficticios. En **URL Configuration**, añade `http://localhost:5173/admin` y tu futura URL de producción terminada en `/admin` a las URLs permitidas.
3. Copia `.env.example` a `.env.local`. Completa `VITE_SUPABASE_URL` con la URL del proyecto y `VITE_SUPABASE_ANON_KEY` con su clave pública (anon o publishable). Nunca uses `service_role`.
4. Con Node.js 22.12 o posterior: `npm ci` y `npm run dev`. Abre `http://localhost:5173`.

Para usar Supabase localmente, ejecuta `npx supabase start` con Docker y usa la URL y la clave pública que imprime el comando. La configuración local ya habilita los inicios de sesión anónimos.

## Prueba en dos pestañas o dispositivos

1. Abre **Demo**. Deja abierto el panel administrativo y abre el enlace de **Comparte tu fila** en otra pestaña (o escanea el QR desde un teléfono si la URL es accesible).
2. En la segunda pestaña, solicita un turno. Comprueba que el panel de la primera pestaña muestra el nuevo cliente sin recargar. Con las cinco muestras iniciales verás cinco personas por delante. Repite **Llamar siguiente** y **Finalizar** hasta que llegue tu número: el cliente recibe el aviso «¡Te toca!» y el panel incrementa **Atendidos hoy** al terminar.
3. Solicita otro turno y cancélalo desde la vista cliente: debe desaparecer del panel de la primera pestaña. **Reiniciar demo** restaura cinco muestras sin reutilizar números. Abre **Administración** para crear tu propia fila real con correo y contraseña.

Las estadísticas muestran atenciones finalizadas en el día, en la zona horaria de Santiago de Chile. La posición indica cuántos turnos en espera están por delante, y la estimación también incluye el tiempo restante de la atención en curso.

## Despliegue y seguridad

Ejecuta `npm run lint` y `npm run build`. Publica `dist/` como un sitio estático con las mismas variables públicas durante la compilación. Se incluyen reglas SPA para Vercel y Netlify. Configura el dominio desplegado como **Site URL** de Supabase Auth y permite la redirección a `/admin`.

Los datos privados están fuera del esquema público, con RLS y sin acceso directo desde el navegador. Cada número se asigna transaccionalmente por negocio y nunca se reutiliza; para cancelar desde el cliente se requiere su token privado, guardado en el navegador. Las operaciones de administración validan el propietario autenticado. Realtime publica solo un indicador de cambio por fila: cada vista vuelve a consultar su RPC, sin difundir nombres ni credenciales.

Pruebas SQL: con el proyecto local iniciado, ejecuta `npx supabase test db`.
