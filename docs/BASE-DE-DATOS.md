# Base de datos

Postgres en [Neon](https://neon.tech) (plan Free), conectado a Vercel con `DATABASE_URL`. Las funciones usan `@neondatabase/serverless` por HTTP, que es ideal para funciones sin estado porque no mantiene conexiones abiertas.

**No hay migraciones manuales.** `asegurarEsquema()` en [`api/_lib.js`](../api/_lib.js) ejecuta `CREATE TABLE IF NOT EXISTS` la primera vez que cada instancia de función atiende una llamada.

## Diagrama

```mermaid
erDiagram
  modelos ||--o{ etiquetas : tiene
  modelos ||--o{ visitas : recibe
  modelos ||--o{ likes : recibe
  modelos ||--o{ reportes : recibe
  modelos {
    text id PK "10 caracteres [a-z0-9]"
    text nombre
    text url "archivo principal en Blob"
    text mtl "material OBJ (opcional)"
    jsonb archivos "todas las URLs subidas"
    bigint bytes "tamaño total"
    text autor "id de Clerk o NULL"
    text token_hash "sha256 del token de edición"
    text ip_hash
    boolean z_arriba
    timestamptz creado
    timestamptz vence "NULL = no vence"
    int visitas
    int likes
    int reportes
    boolean oculto
  }
  etiquetas {
    bigserial id PK
    text modelo_id FK
    text texto
    float x "coordenadas locales del modelo"
    float y
    float z
  }
  visitas {
    text modelo_id PK
    text ip_hash PK
    date dia PK
  }
  likes {
    text modelo_id PK
    text ip_hash PK
  }
  reportes {
    text modelo_id PK
    text ip_hash PK
    text motivo
  }
  subidas {
    text ip_hash PK
    date dia PK
    int n
  }
```

Todas las tablas hijas usan `ON DELETE CASCADE`: al borrar un modelo se borra todo lo suyo.

## Tablas

| Tabla | Clave | Para qué |
|---|---|---|
| `modelos` | `id` | Un modelo subido. `autor` es el usuario de Clerk; si es `NULL`, el modelo es anónimo y vence. |
| `etiquetas` | `id` | Etiquetas manuales. Se guardan en **coordenadas locales** del modelo, así siguen siendo correctas si alguien gira el eje. |
| `visitas` | `(modelo_id, ip_hash, dia)` | Una fila por persona por día. Sirve para contar visitas únicas y alargar el vencimiento solo una vez al día. |
| `likes` | `(modelo_id, ip_hash)` | Un me gusta por persona; tocar de nuevo lo quita. |
| `reportes` | `(modelo_id, ip_hash)` | Un reporte por persona. |
| `subidas` | `(ip_hash, dia)` | Contador para el límite diario de subidas. |

Índices: `modelos(autor)` para «Mis proyectos» y `modelos(vence)` para la limpieza y el desalojo.

## Reglas de vida de un modelo

```mermaid
stateDiagram-v2
  [*] --> Anonimo: subida sin cuenta (vence en 7 días)
  [*] --> Permanente: subida con cuenta (vence = NULL)
  Anonimo --> Anonimo: visita única del día (+1 día, máx. 90 por delante)
  Anonimo --> Borrado: vence < ahora (cron diario)
  Anonimo --> Borrado: falta espacio (se borran primero los más cerca de vencer)
  Anonimo --> Oculto: 5 reportes
  Permanente --> Oculto: 5 reportes
  Anonimo --> Borrado: su autor lo borra
  Permanente --> Borrado: su autor lo borra
  Borrado --> [*]
```

Al borrar se eliminan primero los archivos de Blob (`del`) y después la fila.

## Privacidad

- **IP:** se guarda `sha256("app-arq:" + ip)`. Alcanza para contar visitas únicas y aplicar límites sin poder recuperar la IP.
- **Token de edición:** el navegador guarda el token y la base guarda solo su hash.
- **Cuentas:** la base solo conoce el `id` de Clerk (`user_…`). Correos y contraseñas viven en Clerk.
- **Limpieza:** el cron borra filas de `subidas` con más de 7 días y de `visitas` con más de 2.

## Consultas útiles

```sql
-- Espacio usado
SELECT pg_size_pretty(SUM(bytes)) AS usado, COUNT(*) AS modelos FROM modelos;

-- Modelos más vistos
SELECT nombre, visitas, likes, vence FROM modelos ORDER BY visitas DESC LIMIT 10;

-- Modelos ocultos por reportes
SELECT m.id, m.nombre, r.motivo FROM modelos m JOIN reportes r ON r.modelo_id = m.id WHERE m.oculto;
```
