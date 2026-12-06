# Panel Indilab (varios clientes)

Panel para administrar el correo de tus clientes en Purelymail, con el DNS en Cloudflare.

- **Tú (administrador)** entras con `ADMIN_EMAIL` y `ADMIN_PASSWORD`. Ves todos los clientes,
  das de alta dominios y das accesos a las personas de cada cliente.
- **Cada cliente** entra con el acceso que le das y solo ve y administra los correos de su dominio.

Las API keys de Purelymail de cada cliente se guardan cifradas en la base de datos.
Ninguna clave llega al navegador.

## 1. Base de datos (Neon, gratis)

1. Crea una cuenta en neon.tech (o desde Vercel: Storage → Create Database → Neon).
2. Crea un proyecto. Región sugerida: la más cercana a donde publicarás en Vercel.
3. Copia la cadena de conexión (Connection string). Empieza con `postgresql://`.

Las tablas se crean solas la primera vez que abres el panel.

## 2. Variables

1. En la Terminal, dentro de la carpeta del proyecto:

   ```
   npm install
   cp .env.example .env.local
   npm run generar-claves
   open -e .env.local
   ```

2. Pega en `.env.local` las dos líneas que imprimió `generar-claves` (`ENCRYPTION_KEY` y `SESSION_SECRET`).
3. Completa `DATABASE_URL` (Neon), `ADMIN_PASSWORD` (solo letras, números y guiones) y
   `CLOUDFLARE_API_TOKEN` (el token con DNS: Editar y Zona: Leer).
4. Guarda una copia de `ENCRYPTION_KEY` en tu gestor de contraseñas. Si la pierdes,
   tendrás que volver a pegar la API key de cada cliente.

## 3. Arrancar

```
npm run dev
```

Abre http://localhost:3000 y entra con tu `ADMIN_EMAIL` y `ADMIN_PASSWORD`.

## Alta de un cliente

Antes, a mano:

1. Compra el dominio en Namecheap.
2. Agrégalo a Cloudflare y pon en Namecheap los dos servidores DNS de Cloudflare.
3. Crea la cuenta del cliente en Purelymail, recarga saldo y genera su API key (Account → Refresh API Key).

En el panel:

4. **Nuevo cliente**: nombre, dominio, API key de Purelymail y tope de correos.
   El panel comprueba que la API key funcione antes de guardarla.
5. **Configurar dominio**: crea en Cloudflare los registros que falten, agrega el dominio en
   Purelymail y pide la verificación. Se puede repetir sin riesgo: no borra ni duplica registros.
   Si algo sale en "Pendiente", espera unos minutos y vuelve a presionar.
   Si algo sale en "Revisar", el panel explica qué choca (por ejemplo, un MX de otro proveedor).
6. **Dar acceso**: escribe el correo de la persona del cliente y entrégale la contraseña que aparece.
7. **Ver sus correos**: entras a su panel para crear los primeros buzones si quieres.

## Datos comerciales (CRM)

Cada cliente guarda su paquete, precio pagado, precio de renovación, qué incluye, fecha de alta,
fecha de renovación (por defecto, un año después del alta), contacto y notas.
La lista de clientes avisa de las renovaciones de los próximos 30 días y suma lo que entra por
renovaciones en los próximos 12 meses.

## Publicar en Vercel

1. Sube la carpeta a un repositorio privado de GitHub (`.env.local` queda fuera por `.gitignore`).
2. Importa el repositorio en Vercel.
3. En Settings → Environment Variables, carga las mismas variables de `.env.local`.
4. En Settings → Domains, agrega `panel.indilab.studio` y crea el registro que Vercel te indique.

## Si una clave se expone

- **API key de Purelymail de un cliente**: genera otra en su cuenta y pégala en
  "Reemplazar API key" dentro de la ficha del cliente.
- **Token de Cloudflare**: elimínalo en Cloudflare, crea otro y actualiza la variable.
- **ADMIN_PASSWORD o SESSION_SECRET**: cámbialos en `.env.local` y en Vercel.
