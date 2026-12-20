# API

Funciones de Vercel en `api/`. Todas responden JSON con `cache-control: no-store`. Los errores tienen la forma `{ "error": "mensaje en español" }`.

**Cabeceras opcionales**
- `Authorization: Bearer <token de sesión de Clerk>`: identifica al usuario.
- `x-edicion: <token>`: token de edición entregado al subir sin cuenta.

## `GET /api/config`

Configuración pública para el navegador.

```json
{
  "clerkKey": "pk_test_…",
  "nube": true,
  "reglas": { "maxMBArchivo": 50, "subidasDia": 5, "diasBase": 7, "diasMaximo": 90 }
}
```

`nube` es `false` si no hay base de datos; el visor funciona igual, pero sin subir.

## `POST /api/subir`

La llama `upload()` de `@vercel/blob/client`; no se usa a mano. Entrega un token temporal para subir **un** archivo directo a Blob.

- **Protegido por BotID.**
- La ruta debe ser `modelos/<id>/<archivo>` y `clientPayload` debe ser `{"id":"<id>","total":<bytes>}` con el mismo `id`.
- Revisa el límite diario y hace espacio si hace falta.
- Límites del token: `maximumSizeInBytes` 50 MB, `addRandomSuffix: false`, `allowOverwrite: false`.

## `POST /api/modelos`

Registra un modelo después de subir sus archivos. **Protegido por BotID.**

```json
// petición
{
  "id": "vpi6m3ymd0",
  "nombre": "casa.glb",
  "url": "https://<store>.public.blob.vercel-storage.com/modelos/vpi6m3ymd0/casa.glb",
  "mtl": null,
  "archivos": ["https://…/modelos/vpi6m3ymd0/casa.glb"],
  "zArriba": false
}
// respuesta
{ "id": "vpi6m3ymd0", "token": "<token de edición>", "venceDias": 7 }
```

Cada URL debe estar en el Blob propio y en la carpeta del `id`; se confirma con `head()`. `venceDias` es `null` con cuenta.

## `GET /api/modelos?id=<id>`

Abre un modelo. Cuenta la visita única y alarga el vencimiento.

```json
{
  "modelo": {
    "id": "vpi6m3ymd0", "nombre": "casa.glb", "url": "…", "mtl": null, "zArriba": false,
    "creado": "2026-12-20T03:10:00Z", "conCuenta": false, "venceDias": 7,
    "visitas": 3, "likes": 1, "puedeEditar": false, "likeado": false
  },
  "etiquetas": [{ "id": "1", "texto": "Sala", "x": 1.2, "y": 1.3, "z": -0.4 }]
}
```

- `404`: no existe o venció.
- `410`: oculto por reportes (su autor sí puede abrirlo).

## `GET /api/modelos?mios=1`

Requiere sesión. Lista hasta 200 modelos del usuario: `{ "modelos": [ … ] }`.

## `DELETE /api/modelos?id=<id>`

Borra el modelo y sus archivos. Solo el autor (sesión) o quien tenga el token de edición.

## `POST /api/etiquetas`

```json
{ "modeloId": "vpi6m3ymd0", "texto": "Rincón de lectura", "x": 1, "y": 1.3, "z": 2 }
```

Solo quien puede editar. Máximo 100 por modelo y 60 caracteres. Las coordenadas son locales al modelo. Responde `{ "etiqueta": { … } }`.

## `DELETE /api/etiquetas?id=<id>&modeloId=<id>`

Quita una etiqueta. Solo quien puede editar.

## `POST /api/like`

`{ "modeloId": "…" }` → `{ "likes": 4, "likeado": true }`. Si se repite, quita el me gusta.

## `POST /api/reportar`

`{ "modeloId": "…", "motivo": "Spam" }` → `{ "ok": true }`. Con 5 reportes de personas distintas el modelo se oculta.

## `GET /api/limpiar`

La llama Vercel Cron cada día a las 07:00 UTC (`vercel.json`). Si existe `CRON_SECRET`, exige `Authorization: Bearer <CRON_SECRET>`, que Vercel agrega solo. Responde `{ "borrados": n }`.

## Probar con curl

```bash
BASE=https://app-arq-demo-visor.vercel.app
curl -s $BASE/api/config
curl -s "$BASE/api/modelos?id=<id>"
curl -s -X POST $BASE/api/like -H 'content-type: application/json' -d '{"modeloId":"<id>"}'
```

`/api/subir` y el `POST` de `/api/modelos` rechazan curl por BotID; eso es lo esperado.
