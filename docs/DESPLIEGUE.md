# Despliegue

Todo se monta en el plan gratis (Hobby) de Vercel, sin tarjeta de crédito. Tiempo estimado: 15 minutos.

## 1. Repositorio y proyecto

1. Haz un *fork* o copia de este repositorio en tu GitHub.
2. En [vercel.com/new](https://vercel.com/new) importa el repositorio. Vercel detecta **Vite**: build `vite build`, salida `dist`. Las funciones de `api/` se publican solas.
3. Despliega. Ya tendrás el visor funcionando, sin nube.

## 2. Almacenamiento de archivos (Vercel Blob)

1. Proyecto → **Storage** → **Create** → **Blob**.
2. Acceso **Public**; elige la región más cercana a tus usuarios.
3. Conéctalo al proyecto (Production y Preview). Se crea `BLOB_READ_WRITE_TOKEN`.

## 3. Base de datos (Neon)

1. Proyecto → **Storage** → **Neon** → plan **Free**.
2. Conéctalo al proyecto. Se crean `DATABASE_URL` y otras variables `POSTGRES_*`.
3. No hay que crear tablas: se crean solas en la primera llamada a la API.

## 4. Cuentas (Clerk, opcional)

1. Proyecto → **Integrations** → **Clerk** → plan gratis.
2. Conéctalo al proyecto. Se crean `CLERK_SECRET_KEY` y `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`.
3. En el panel de Clerk puedes elegir los métodos de ingreso (correo, Google…) y el nombre que aparece en la ventana.
4. Las **claves de desarrollo** (`pk_test_…`) muestran un aviso «Development mode» y tienen límites de uso. Para claves de producción Clerk pide un **dominio propio**.

Sin Clerk, el botón «Ingresar» no aparece y todo funciona sin cuentas.

## 5. Volver a desplegar

**Deployments → Redeploy**, para que las funciones lean las variables nuevas. Revisa:

```bash
curl https://<tu-proyecto>.vercel.app/api/config
# {"clerkKey":"pk_…","nube":true,…}
```

**Automático:** el **cron** de `vercel.json` (una vez al día; Hobby no permite más seguido) y **BotID**, que no necesita configuración en Vercel.

## Variables de entorno

| Variable | Obligatoria | Origen | Uso |
|---|---|---|---|
| `BLOB_READ_WRITE_TOKEN` | Para subir | Blob | Permisos de subida y borrado |
| `DATABASE_URL` (o `POSTGRES_URL`) | Para la nube | Neon | Conexión a Postgres |
| `CLERK_SECRET_KEY` | Para cuentas | Clerk | Verificar sesiones en el servidor |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Para cuentas | Clerk | Clave pública que se entrega al navegador (también se acepta `CLERK_PUBLISHABLE_KEY` o `VITE_CLERK_PUBLISHABLE_KEY`) |
| `MAX_MB_ARCHIVO` | No (50) | Tú | Tamaño máximo por archivo |
| `MAX_MB_TOTAL` | No (900) | Tú | Tope total antes de desalojar anónimos |
| `CRON_SECRET` | No | Tú | Protege `/api/limpiar` |

Hay un ejemplo en [`.env.example`](../.env.example). **Nunca subas un `.env` real**: ya está en `.gitignore`.

## Desarrollo local con la nube

```bash
npm i -g vercel
vercel link          # elige tu proyecto
vercel env pull      # baja las variables a .env.local
vercel dev           # sirve la página y las funciones en http://localhost:3000
```

Con `npm run dev` (solo Vite) funcionan el visor y la maqueta; `/api` responde 404 y la app sigue sin nube.

## Problemas conocidos

| Síntoma | Causa | Solución |
|---|---|---|
| «Failed to retrieve the client token» al subir | BotID no envolvió `fetch` antes de que cargara `@vercel/blob` | `src/antibots.js` debe ser el primer import de `main.js` |
| «Clerk was not loaded with Ui components» | Clerk v6 trae las pantallas en un paquete aparte | Cargar `@clerk/ui` y pasar `ui: { ClerkUI: window.__internal_ClerkUICtor }` a `Clerk.load` (ya está en `nube.js`) |
| El modelo aparece acostado | Viene con Z hacia arriba | Botón «Girar eje» |
| El modelo se ve gigante o diminuto | Unidades raras | Exportar en metros, milímetros o centímetros |
