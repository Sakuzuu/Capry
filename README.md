# Capry

Sitio de descubrimiento de fiestas en Quito. La portada y la consulta de eventos son públicas; las cuentas usan Supabase Auth con sesiones guardadas en cookies y verificadas en el servidor.

## Estado de la publicación

La versión con servidor ya está publicada en [Capry](https://capry-quito.blondepony.chatgpt.site). Cualquier visitante puede abrir la portada y consultar los eventos sin registrarse. En el alojamiento ya están configuradas `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` y `APP_URL`. En Supabase Auth, **Site URL** apunta al dominio publicado y están permitidas las redirecciones `/auth/callback` tanto del dominio público como de `http://localhost:3000`.

**Pendiente para completar el registro por correo:** Supabase no permite editar la plantilla **Confirm sign up** de este proyecto con el servicio de correo predeterminado del plan actual. El panel pide configurar SMTP propio o pasar a Pro. Cuando haya un proveedor de correo, abre [Authentication → Emails → Confirm sign up](https://supabase.com/dashboard/project/dfigsoqmqnqvklbqsxxy/auth/templates/confirm-sign-up), sustituye el enlace `{{ .ConfirmationURL }}` por `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email` y guarda. Después registra una cuenta de prueba y confirma el correo desde otro navegador para verificar el flujo completo. Hasta entonces, la confirmación con la plantilla predeterminada no está verificada para sesiones de servidor.

La publicación usa un repositorio de origen propio de Sites con Vinext para ejecutar las rutas de servidor. Este repositorio de GitHub conserva el código de la aplicación Next.js y sus migraciones.

## Desarrollo local

1. Instala las dependencias con `pnpm install`.
2. Copia `.env.example` a `.env.local` y completa la URL y la **clave publicable** del proyecto Supabase Capry. `APP_URL` debe ser el origen desde el que se abre la aplicación, por ejemplo `http://localhost:3000`.
3. La redirección local `http://localhost:3000/auth/callback` ya está permitida en Supabase Auth. Mantén la **Site URL** del dominio publicado.
4. La edición de la plantilla de confirmación requiere SMTP propio o Pro, como se explica arriba.
5. Ejecuta `pnpm dev` y abre `APP_URL`.

En este entorno de Codex en macOS, la vigilancia de archivos de Next.js puede fallar. Se comprobó que la aplicación local responde con `WATCHPACK_POLLING=true pnpm exec next dev --webpack`. Abre `http://localhost:3000` después de ejecutar ese comando.

La aplicación utiliza solo la clave publicable. Nunca añadas `service_role` ni `sb_secret_...` a variables `NEXT_PUBLIC_` o al repositorio.

La aplicación necesita ejecución de servidor: `output: "export"` se retiró en P4. La publicación de Sites ya se migró a esa modalidad.

## Mapa de eventos

La portada consulta `GET /api/events` al cargar el mapa y al moverlo. La función `public.visible_events_in_bounds` filtra en PostgreSQL por área, estado y horario de Quito. La página muestra un estado vacío hasta que haya eventos reales. Seleccionar un marcador o un elemento de la lista abre la misma ficha. Las coordenadas se guardan como `latitude` y `longitude` y se convierten al orden longitud–latitud de MapLibre en `src/features/map/coordinates.ts`.

Una persona autenticada puede seleccionar un punto del mapa y publicar mediante `POST /api/events/publish`. La función `public.publish_party` valida el horario, comprueba candidatas a 250 metros y serializa la comprobación final con la escritura. Confirmar que es la misma fiesta añade una contribución reversible a `event_contributions`; elegir que es distinta crea una ficha independiente, incluso con el mismo horario. La base obtiene la identidad de la sesión y no acepta un identificador de usuario enviado por el navegador.

Cada fiesta tiene una ficha compartible en `/evento/{id}`. `GET /api/events/{id}` devuelve sus conteos y la respuesta propia si hay sesión. `POST /api/events/{id}` acepta `{"action":"attendance","planned":true|false}` para añadir o retirar la asistencia de forma idempotente, `{"action":"crowd","level":"low"|"medium"|"full"}` para crear o actualizar el único reporte de la cuenta, y `{"action":"remove_crowd"}` para retirarlo. Los totales siempre se consultan desde las filas de la base. El aforo se calcula en el servidor con reportes de las últimas dos horas; si hay empate, prevalece el nivel más alto. La ficha conserva la hora del último reporte aunque ya no sea reciente. Un evento en curso sin hora de fin sale del mapa tras dos horas sin nuevos reportes, pero el enlace a su ficha sigue disponible. Un reporte nuevo desde esa ficha puede devolverlo al mapa.

El mapa usa el estilo oscuro de OpenFreeMap, basado en datos de OpenStreetMap, con atribución visible y sin clave de acceso.
Los colores de fondo, vías y nombres se ajustan en `src/features/map/map-theme.ts` para mantener la paleta morada de Capry.
El archivo `public/maplibre-gl-worker.mjs` corresponde a la versión fijada de MapLibre GL JS; al actualizar esa dependencia, copia de nuevo su worker desde `node_modules/maplibre-gl/dist/`.

## Datos y permisos

Las migraciones de `supabase/migrations` están aplicadas al proyecto Capry. Las API públicas devuelven datos de eventos y conteos agregados, sin identificadores de cuentas. La escritura obtiene la identidad con `supabase.auth.getUser()` en el servidor; las políticas por fila impiden responder por otra cuenta o fuera del horario permitido.

## Diseño y portadas (PB2)

La tipografía Manrope se sirve desde el propio proyecto. La publicación se abre en un diálogo accesible con tres pasos: ubicación, horario de Quito y portada. El formulario permite un nombre opcional, tres portadas incluidas o una foto JPG, PNG o WebP de hasta 3 MB. Las portadas propias se guardan en el bucket público `event-covers`; los nombres de archivo son aleatorios y no incluyen identificadores de cuentas. El servidor comprueba tamaño, formato e identidad. Las imágenes ya publicadas quedan protegidas contra la eliminación de borradores.

`publish_designed_party` guarda la fiesta y su presentación en la misma transacción. Si se confirma una fiesta existente, conserva su nombre y portada. `event_designs` solo expone la presentación pública; las cuentas no pueden modificarla directamente. Las consultas del mapa y de la ficha añaden las portadas en una sola consulta por lote. Los eventos anteriores conservan la portada predeterminada.

Cada ficha ofrece un QR descargable en PNG, generado localmente en el navegador con su enlace absoluto. Al cambiar de dominio, los nuevos QR usan el dominio donde se abre la ficha. No se envían los enlaces a servicios de QR externos.

## Horario de publicación (PB5)

En «Está ocurriendo» solo se introduce el fin opcional; el servidor registra la fecha y el inicio usando la hora de Quito. En «Será más tarde» se eligen fecha e inicio. El calendario propio ofrece Hoy, Mañana y otras fechas; las horas se escriben en formato de 24 horas y muestran su equivalencia en a. m./p. m.

El día de fin se puede seleccionar antes de escribir la hora. Esa preferencia se conserva en el formulario; si no hay hora de fin, se guarda `end_time = null` y `end_day_offset = 0`. Un fin definido después de medianoche conserva explícitamente el desplazamiento de un día. El resumen indica la fecha de fin y la validación impide avanzar con horarios incompletos o inválidos.

Las candidatas en curso que empezaron un día anterior también se revisan en el servidor dentro de 250 metros. Confirmar una existente conserva su horario original; no reemplaza sus datos con el inicio automático del nuevo formulario.

## Espacio personal (CB1)

La barra lateral reúne Explorar, Guardados y Mis eventos, con una acción principal para publicar. En móvil, los tres destinos pasan a la navegación inferior. La cápsula del perfil está en la esquina superior derecha, con una altura compacta de 44–46 px: superficie morada translúcida, avatar lavanda, nombre y chevrón. El desplegable abre hacia abajo con transición de tamaño, desplazamiento y opacidad, cierra con Escape o al pulsar fuera y respeta movimiento reducido. Sin sesión ofrece entrar o crear cuenta; con sesión muestra los accesos personales y el cierre de sesión.

«Guardar fiesta» aparece en la ficha completa de un evento. Los guardados se sincronizan en Supabase y solo los puede leer o cambiar su propietario. Mis eventos consulta los identificadores de las publicaciones de la sesión mediante `my_event_ids`, sin exponer identificadores de otras cuentas ni dar acceso directo a la tabla de eventos. Las colecciones muestran las últimas 50 fichas disponibles y distinguen una lista vacía de un error de conexión.

Los accesos personales y el botón Publicar conservan el destino al iniciar sesión. Solo se aceptan destinos internos conocidos. La lista pública de fiestas se carga independientemente del motor del mapa, para poder consultarla cuando WebGL o las teselas no estén disponibles.

La verificación incluye `node --test tests/*.test.mjs`, TypeScript, compilación de producción y revisión de escritorio/móvil. `tests/cb1-rls.sql` comprueba propiedad, repetición idempotente, aislamiento entre cuentas, rechazo de usuarios anónimos y eliminación del guardado en una transacción revertida. Las dos migraciones CB1 ya están aplicadas al proyecto Capry; no repetirlas.

## Configuración y navegación (CB2)

Desde el perfil, Configuración permite guardar un nick de 2–24 caracteres y cambiar o quitar la foto. Ambos pertenecen a la cuenta; al guardar se actualiza también la cápsula. El nick no es un identificador único de acceso. Las fotos se ajustan y recortan a 256 × 256 en el navegador, se convierten a JPEG sin metadatos y se guardan en el bucket privado `capry-avatars`. El servidor limita el cuerpo, comprueba el formato y solo genera enlaces temporales para rutas del propietario. La foto anterior se retira después de guardar el perfil; un borrador fallido no sustituye la imagen actual.

El perfil se almacena mediante Supabase Auth (`capry_nick`, `capry_avatar_path`); la imagen nunca se incluye en el JWT. RLS protege las lecturas, subidas y eliminaciones. La migración `capry_cb2_private_avatars` ya está aplicada. `tests/profile-rls.sql` verifica en una transacción revertida la propiedad, los directorios, el aislamiento entre cuentas y el rechazo de usuarios anónimos.

El control junto a la barra permite ocultarla y recuperarla; en móvil está en la cabecera. La preferencia de visibilidad se recuerda en este dispositivo. Las secciones aparecen con una transición de 170 ms, el destino activo usa negrita y la preferencia de movimiento reducido desactiva las animaciones. Las rutas de revisión visual locales no forman parte de la publicación.
