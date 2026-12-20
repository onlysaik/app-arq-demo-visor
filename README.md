# App-Arquitectura · Visor 3D

Visor web de proyectos de arquitectura para PC y celular. Subes un modelo 3D, lo recorres por dentro como en Google Maps, ves cada planta desde arriba y lo compartes con un link o un código QR. Quien lo abre no necesita cuenta.

**Demo en vivo:** https://app-arq-demo-visor.vercel.app

![Vista exterior de la maqueta de ejemplo](docs/img/exterior.jpg)

| Interior tipo Street View | Planta por pisos | Celular |
|---|---|---|
| ![Interior](docs/img/interior.jpg) | ![Planta](docs/img/planta.jpg) | ![Celular](docs/img/movil-planta.jpg) |

> *English summary:* a web viewer for architecture models (IFC, glTF, OBJ, FBX, Rhino, SketchUp/Collada, STL, PLY, 3DS). It offers orbit, plan and Street-View-like interior modes, an automatic room legend, accounts, anonymous uploads with expiry and abuse limits, likes, reports and link/QR sharing. Built with Three.js + Vite, it runs entirely on Vercel's free tier (Functions, Blob, Neon Postgres, Clerk, BotID). The docs are in Spanish; the code and the database schema are easy to follow.

---

## Contenido

- [Qué hace](#qué-hace)
- [Cómo se usa (tutorial)](#cómo-se-usa)
- [Tecnologías](#tecnologías)
- [Arquitectura en un vistazo](#arquitectura-en-un-vistazo)
- [Correrlo en tu computador](#correrlo-en-tu-computador)
- [Publicarlo en Vercel](#publicarlo-en-vercel)
- [Estructura del proyecto](#estructura-del-proyecto)
- [Límites del plan gratis](#límites-del-plan-gratis)
- [Documentación técnica](#documentación-técnica)
- [Hazlo con IA](#hazlo-con-ia)
- [Créditos y licencias](#créditos-y-licencias)

## Qué hace

**Ver**
- **Maqueta de ejemplo**, «Casa Las Encinas»: vivienda de dos pisos con living de doble altura, garaje, terraza sobre el garaje, piscina, quincho y 24 espacios con nombre. Está hecha 100 % con código, sin archivos.
- **Orbitar**: girar, acercar y mover alrededor del modelo.
- **Desde arriba**: planta ortogonal con **corte de altura** (en metros), botones por piso, escala gráfica y norte.
- **Interior tipo Street View**: te quedas en un punto y arrastras para mirar. Para moverte, tocas el piso o un espacio de la lista. Al llegar, la cámara elige sola la vista más abierta. El cambio de piso se hace con un fundido.

**Entender**
- **Leyenda de espacios**: detecta habitaciones por el nombre de capas y grupos (en español e inglés) o por los `IfcSpace` de un IFC. Las etiquetas se ven en 3D, numeradas y agrupadas por piso, y se ocultan cuando un muro las tapa.
- **Etiquetas manuales**: tocas un punto del modelo y le pones nombre. Quedan guardadas si eres quien subió el modelo.

**Compartir**
- **Formatos**: IFC (BIM), glTF/GLB (con Draco y meshopt), OBJ+MTL con texturas, FBX, Rhino `.3dm`, Collada `.dae` (exportable desde SketchUp), 3DS, STL y PLY. Las unidades (mm, cm o m) se detectan solas y hay un botón para corregir el eje si el modelo aparece acostado.
- **Subida a la nube** directo desde el navegador, con **link corto** (`?m=<id>`) y **QR** descargable.
- **Cuentas opcionales**: con cuenta los modelos no vencen y se ven en «Mis proyectos» desde cualquier equipo.
- **Sin cuenta**: el modelo dura 7 días y cada visita nueva le suma un día, hasta 90. «Mis proyectos» lo recuerda en ese navegador.
- **Me gusta**, **reportar** (se oculta solo con 5 reportes) y **borrar**.

## Cómo se usa

| Recorrer por dentro | Ver cada planta |
|---|---|
| ![Interior](docs/img/3-interior.gif) | ![Planta](docs/img/2-planta.gif) |
| **Agregar etiquetas** | **Compartir con link y QR** |
| ![Etiqueta](docs/img/4-etiqueta.gif) | ![Compartir](docs/img/5-compartir.gif) |

Paso a paso, con todos los gestos de PC y celular: **[docs/TUTORIAL.md](docs/TUTORIAL.md)**.

## Tecnologías

| Capa | Tecnología | Para qué |
|---|---|---|
| Lenguaje | JavaScript (ES2023, módulos), HTML, CSS | Todo el proyecto, sin framework de interfaz |
| 3D | [Three.js](https://threejs.org) r187 | Escena, cámaras, cargadores de formatos, etiquetas `CSS2DRenderer` |
| Raycast rápido | [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) | Tocar el piso, oclusión de etiquetas y vista más abierta |
| BIM | [web-ifc](https://github.com/ThatOpen/engine_web-ifc) (WebAssembly) | Leer archivos IFC |
| Rhino | [rhino3dm](https://github.com/mcneel/rhino3dm) (WebAssembly) | Leer `.3dm` |
| Empaquetado | [Vite](https://vite.dev) 8 | Desarrollo y build |
| Hosting | [Vercel](https://vercel.com) (Hobby) | Página estática y funciones `/api` |
| Backend | Vercel Functions (Node.js, API web `Request`/`Response`) | Lógica del servidor |
| Archivos | [Vercel Blob](https://vercel.com/docs/vercel-blob) | Guardar los modelos (subida directa desde el navegador) |
| Base de datos | [Neon](https://neon.tech) Postgres + `@neondatabase/serverless` | Modelos, etiquetas, visitas, me gusta, reportes, límites |
| Cuentas | [Clerk](https://clerk.com) | Ingreso con correo o Google; el servidor verifica el JWT |
| Anti-bots | [Vercel BotID](https://vercel.com/docs/botid) | Protege la subida y el registro |
| Tareas programadas | Vercel Cron | Borrar cada día los modelos vencidos |
| Tipografías | Instrument Serif, IBM Plex Sans, IBM Plex Mono (`@fontsource`) | Estilo «estudio de arquitectura» |
| Otros | `qrcode` | Generar el QR |

## Arquitectura en un vistazo

```mermaid
flowchart LR
  subgraph Navegador
    UI[index.html + main.js<br/>interfaz] --> V[visor.js<br/>Three.js]
    UI --> L[leyenda.js<br/>espacios]
    UI --> N[nube.js<br/>API, cuentas, subidas]
    V --> C[cargadores.js / ifc.js]
  end
  N -- "1 pide permiso" --> S[/api/subir/]
  N -- "2 sube el archivo directo" --> B[(Vercel Blob)]
  N -- "3 registra" --> M[/api/modelos/]
  N --> E[/api/etiquetas · like · reportar/]
  N <-- "ingreso" --> K[Clerk]
  S & M & E --> DB[(Neon Postgres)]
  M -- "verifica que el archivo exista" --> B
  CR[Vercel Cron diario] --> X[/api/limpiar/] --> DB & B
```

- La página es **estática** (Vite). Todo el 3D corre en el navegador, así que el servidor no procesa modelos.
- Los archivos **no pasan por las funciones**: el navegador pide un permiso temporal a `/api/subir` y sube directo a Blob. Así se evita el límite de 4,5 MB del cuerpo de las funciones.
- La base de datos guarda solo metadatos. Las IPs se guardan como hash SHA-256, nunca en claro.

Más detalle en [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md).

## Correrlo en tu computador

Requiere **Node.js 20 o superior**.

```bash
git clone https://github.com/onlysaik/app-arq-demo-visor.git
cd app-arq-demo-visor
npm install
npm run dev
```

Abre http://localhost:5173. En local funcionan el visor, la maqueta, los formatos, la leyenda y las etiquetas, que no se guardan. La nube (subir y compartir) necesita las funciones de Vercel. Para probarla en local usa `npx vercel dev` con las variables de [`.env.example`](.env.example).

```bash
npm run build     # genera dist/
npm run preview   # sirve el build
```

## Publicarlo en Vercel

Resumen (paso a paso en [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md)):

1. Importa el repositorio en Vercel. Lo detecta como Vite.
2. **Storage → Blob**: crea un store **público** y conéctalo. Esto crea `BLOB_READ_WRITE_TOKEN`.
3. **Storage → Neon**: crea una base Free y conéctala. Esto crea `DATABASE_URL`. Las tablas se crean solas en la primera llamada.
4. **Integraciones → Clerk** (opcional): crea la aplicación y conéctala. Esto crea `CLERK_SECRET_KEY` y `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`. Sin Clerk, la app funciona sin cuentas.
5. Vuelve a desplegar. El cron de `vercel.json` y BotID se activan solos.

## Estructura del proyecto

```
├── index.html            Interfaz (barra, panel de espacios, diálogos)
├── src/
│   ├── main.js           Orquesta la interfaz: modos, leyenda, subir, compartir, cuentas
│   ├── visor.js          Escena Three.js, cámaras, orbitar / desde arriba / interior
│   ├── leyenda.js        Detección automática de espacios y etiquetas 3D
│   ├── cargadores.js     Un cargador por formato y detección de unidades
│   ├── ifc.js            Lector IFC con web-ifc (IfcSpace → espacios)
│   ├── casa.js           Maqueta «Casa Las Encinas» generada por código
│   ├── nube.js           Llamadas a la API, Clerk, subida a Blob, links, QR
│   ├── antibots.js       Inicia BotID (debe cargarse primero)
│   └── style.css         Estilos
├── api/                  Vercel Functions
│   ├── _lib.js           Reglas, conexión a Postgres, esquema, ayudas
│   ├── config.js         GET  configuración pública
│   ├── subir.js          POST permiso de subida a Blob
│   ├── modelos.js        POST registrar · GET abrir/listar · DELETE borrar
│   ├── etiquetas.js      POST/DELETE etiquetas manuales
│   ├── like.js           POST me gusta
│   ├── reportar.js       POST reportar
│   └── limpiar.js        GET  cron diario
├── public/libs/          WebAssembly de rhino3dm y web-ifc
├── docs/                 Documentación técnica
└── vercel.json           Cron
```

## Límites del plan gratis

Está pensado para no salirse nunca del plan Hobby de Vercel. Si Blob pasa sus límites, Vercel lo bloquea por 30 días.

| Regla | Valor | Dónde |
|---|---|---|
| Tamaño por archivo | 50 MB | `MAX_MB_ARCHIVO` |
| Almacenamiento total | ~900 MB; al llenarse se borran primero los anónimos más cerca de vencer | `MAX_MB_TOTAL` |
| Subidas por día | 5 sin cuenta, 20 con cuenta (por IP) | `api/_lib.js` |
| Duración sin cuenta | 7 días, +1 por visita única al día, máximo 90 | `api/_lib.js` |
| Reportes para ocultar | 5 personas distintas | `api/_lib.js` |
| Etiquetas por modelo | 100 | `api/etiquetas.js` |

## Documentación técnica

- [docs/TUTORIAL.md](docs/TUTORIAL.md): cómo se usa, con GIF.
- [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md): módulos, flujo de subida, vista interior, leyenda, seguridad.
- [docs/BASE-DE-DATOS.md](docs/BASE-DE-DATOS.md): tablas, relaciones y reglas de vencimiento.
- [docs/API.md](docs/API.md): cada endpoint con ejemplos.
- [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md): Vercel, Blob, Neon, Clerk y variables de entorno.
- [docs/HAZLO-CON-IA.md](docs/HAZLO-CON-IA.md): cómo construir algo así con un asistente de IA, con los prompts.
- [CONTRIBUTING.md](CONTRIBUTING.md) y [SECURITY.md](SECURITY.md).

## Hazlo con IA

Este proyecto se construyó conversando con un asistente de IA (Claude Code). En [docs/HAZLO-CON-IA.md](docs/HAZLO-CON-IA.md) está el **prompt completo** para pedir algo equivalente, dividido en etapas, junto con los errores reales que aparecieron y cómo se resolvieron.

## Créditos y licencias

- Código: licencia [MIT](LICENSE). Puedes usarlo, copiarlo y modificarlo, incluso con fines comerciales, manteniendo el aviso de copyright.
- Three.js, three-mesh-bvh y rhino3dm: MIT. web-ifc: MPL-2.0. Tipografías: SIL Open Font License.
- La maqueta «Casa Las Encinas» es original de este proyecto.

Si te sirve, puedes apoyar el proyecto en [paypal.me/onlysaik](https://paypal.me/onlysaik).
