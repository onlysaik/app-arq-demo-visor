# Arquitectura

Este documento explica cómo está construida la app, módulo por módulo, para que una persona informática pueda entenderla, modificarla o reconstruirla.

## Principios

1. **Todo el 3D en el navegador.** El servidor nunca abre un modelo: solo guarda archivos y metadatos. Así el costo de servidor es casi cero y escala con los usuarios.
2. **Sin framework de interfaz.** HTML, CSS y JavaScript con módulos ES. La interfaz es chica y así cualquiera puede leerla.
3. **Plan gratis primero.** Cada decisión de backend (subida directa a Blob, topes, limpieza diaria) existe para no salirse del plan Hobby de Vercel.
4. **Sin cuenta por defecto.** Ver y subir no requiere cuenta. La cuenta solo agrega permanencia.

## Vista general

```mermaid
flowchart TB
  subgraph Cliente["Navegador (Vite build estático)"]
    main[main.js · interfaz]
    visor[visor.js · Three.js]
    leyenda[leyenda.js]
    carg[cargadores.js]
    ifc[ifc.js · web-ifc WASM]
    rh[rhino3dm WASM]
    casa[casa.js]
    nube[nube.js]
    bot[antibots.js · BotID]
    main --> visor & leyenda & nube
    main --> casa
    main --> carg --> ifc & rh
  end
  subgraph Vercel
    fn["Functions /api/*"]
    blob[(Blob público)]
    cron[Cron diario]
  end
  neon[(Neon Postgres)]
  clerk[Clerk]
  nube --> fn
  nube --> blob
  nube <--> clerk
  fn --> neon
  fn --> blob
  cron --> fn
```

## Frontend

### `visor.js`: escena y cámaras

- **Renderer:** `WebGLRenderer` con sombras `PCFShadowMap`, tone mapping ACES y entorno `RoomEnvironment` (PMREM) para iluminación suave sin texturas externas.
- **Normalización del modelo** (`_normalizar`):
  - Las unidades se adivinan por la dimensión mayor: más de 3000 se toma como milímetros y más de 300 como centímetros.
  - El modelo se centra en X/Z y se apoya en Y = 0.
  - Se construye un BVH (`three-mesh-bvh`) por geometría. Los raycasts van en O(log n).
  - Se ajustan el sol, la sombra, la grilla y los planos near/far según el tamaño.
- **Tres modos:**
  - `orbitar`: `OrbitControls` con perspectiva.
  - `arriba`: `OrthographicCamera` cenital con `OrbitControls` limitado (arrastrar = mover). El **corte** es un `clippingPlane` global a una altura en metros.
  - `interior`: cámara en primera persona sin controles de Three.js (ver abajo).

### Vista interior tipo Street View

No hay caminata libre ni colisiones continuas. El usuario está en un punto fijo:

- **Mirar:** arrastrar cambia `yaw` y `pitch`, como si agarraras el paisaje. La sensibilidad se escala por el `fov` para que con zoom el giro sea más fino. Las flechas del teclado también giran.
- **Zoom:** pellizco o rueda cambian el `fov` entre 25° y 90°.
- **Ir a un punto:** un toque corto (menos de 400 ms y menos de 8 px de movimiento) lanza un raycast. Ese punto es válido si:
  - la normal de la cara es mayor a 0,6 en Y (es piso);
  - cabe una persona: un raycast hacia arriba no choca antes de 1,45 m;
  - en interior no hay un muro antes. Un impacto vertical corta la búsqueda.
- **Viaje:** interpolación con *ease-in-out* cúbico. Dura entre 0,45 y 1,6 s según la distancia. Si el destino está en otro piso (más de 1,5 m de diferencia), se usa un fundido de 200 ms en vez de atravesar la losa.
- **Vista más abierta al llegar** (`_mejorYaw`):
  - Se lanzan 36 rayos horizontales y se promedia la distancia libre en un abanico de ±30°, con un tope de 7 m.
  - Se suma un pequeño bono a la dirección del viaje.
  - Así la cámara no queda mirando una pared ni se cuela por una puerta angosta.
- En PC, un anillo sobre el piso muestra dónde vas a llegar al hacer clic.

### `leyenda.js`: espacios

- **Detección automática** (`detectarEspacios`): recorre el árbol del modelo y busca nombres que coincidan con una lista de expresiones regulares en español e inglés: sala/living, dormitorio/bedroom, baño/wc, cocina/kitchen, etc.
  - También acepta nodos con `userData.espacio = true`, que es como `ifc.js` marca los `IfcSpace`.
  - Descarta piezas de menos de 1,2 m. Por ejemplo, un material llamado `bathroom_tile` no es un baño.
  - Pone la etiqueta en el centro de la caja, a 1,3 m del piso, y quita duplicados cercanos.
- **Etiquetas 3D:** `CSS2DRenderer` (HTML real sobre el canvas, accesible y con buena tipografía). Cada etiqueta cuelga del objeto del modelo, así que sigue al modelo si se gira el eje.
- **Visibilidad**, recalculada cada 200 ms:
  - *orbitar e interior*: se ocultan las etiquetas tapadas. El raycast va de la cámara a la etiqueta, y el vidrio se ignora.
  - *interior*: además se ocultan las que están a más de 30 m.
  - *desde arriba con corte*: solo se ven los espacios del piso cortado.
- **Niveles:** si el modelo trae `userData.niveles` (como la maqueta), la lista se agrupa por piso y aparecen botones por planta.

### `cargadores.js` e `ifc.js`

| Formato | Cargador | Notas |
|---|---|---|
| glTF / GLB | `GLTFLoader` + `DRACOLoader` + `MeshoptDecoder` | El recomendado para la web |
| OBJ (+MTL) | `OBJLoader` + `MTLLoader` | Las texturas se resuelven por nombre entre los archivos elegidos |
| FBX | `FBXLoader` | |
| Rhino 3dm | `Rhino3dmLoader` (WASM en `public/libs/rhino3dm`) | Se ocultan curvas y puntos; Z arriba |
| Collada | `ColladaLoader` | SketchUp lo exporta |
| 3DS, STL, PLY | Cargadores de Three.js | STL/PLY/3DS se rotan (Z arriba) |
| IFC | `web-ifc` (WASM en `public/libs/web-ifc`) | `StreamAllMeshes` para la geometría; `IfcSpace` por separado, ocultos y marcados como espacios con su `LongName` o `Name` |

Cuando el usuario elige varios archivos (por ejemplo `.obj` + `.mtl` + texturas), un `LoadingManager` con `setURLModifier` traduce cada nombre pedido por el modelo a la URL `blob:` del archivo local.

### `casa.js`: la maqueta

«Casa Las Encinas» se genera por código con primitivas (cajas, cilindros, icosaedros):

- `muro()` construye un muro entre dos puntos con vanos (ventanas con marco, montantes y vidrio; puertas con marco y hoja abierta).
- Losas con doble altura y hueco de escalera, escalera de peldaños volados, techo con lucarna, paneles solares, parapetos.
- Mobiliario paramétrico: sofás, camas, cocina en L con isla, baños, closets, autos, reposeras, árboles.
- 24 marcadores `Object3D` con el nombre de cada espacio. La leyenda los detecta igual que en un archivo real.
- Al final, `fusionar()` **une todas las piezas por material** con `mergeGeometries`. Quedan unas 40 mallas en vez de miles, que es la diferencia entre 60 fps y 10 fps en un celular.

### `nube.js`: conexión con el servidor

- `iniciarNube()` lee `/api/config`. Si responde, activa la nube y, si hay clave de Clerk, carga las cuentas.
- **Clerk v6** se carga desde el dominio de la instancia (`@clerk/ui` + `clerk-js`), en español y con el estilo de la app. El token de sesión se manda como `Authorization: Bearer`.
- **Token de edición:** al subir sin cuenta, el servidor devuelve un token aleatorio. Se guarda en `localStorage` y se manda como `x-edicion` para editar etiquetas o borrar. En la base solo queda su hash.
- **BotID** se inicia en `antibots.js`, que es el **primer import** de `main.js`. `@vercel/blob` guarda una referencia a `fetch` al cargarse, así que BotID debe envolver `fetch` antes. Si no, la subida responde 403.

## Flujo de subida

```mermaid
sequenceDiagram
  participant U as Navegador
  participant S as /api/subir
  participant B as Vercel Blob
  participant M as /api/modelos
  participant DB as Postgres
  U->>U: abre el archivo localmente y lo muestra al instante
  U->>S: pide permiso (ruta modelos/<id>/archivo, payload {id,total})
  S->>DB: ¿límite diario? ¿espacio? (borra anónimos por vencer si falta)
  S-->>U: token temporal (máx. 50 MB, sin sobrescribir)
  U->>B: sube cada archivo directo (multipart si pasa de 20 MB)
  U->>M: registra {id, nombre, url, archivos}
  M->>B: head() de cada archivo (existe, está en su carpeta, tamaño real)
  M->>DB: INSERT modelo (vence = ahora + 7 días, o nunca con cuenta)
  M-->>U: {id, token de edición, días}
  U->>U: link corto ?m=<id> y QR
```

## Flujo al abrir un link

1. `GET /api/modelos?id=<id>` devuelve los metadatos, las etiquetas manuales y si el visitante puede editar.
2. Si es una **visita única** de esa IP en el día y no es del autor, suma 1 visita y alarga el vencimiento: `LEAST(vence + 1 día, ahora + 90 días)`.
3. El navegador descarga el archivo desde Blob (CDN) y lo abre.

## Seguridad

| Riesgo | Medida |
|---|---|
| Bots que llenan el almacenamiento | BotID en `subir` y `modelos`; límite diario por IP; tope total con desalojo de anónimos |
| Subir a la carpeta de otro | La ruta debe ser `modelos/<id>/…` y el `id` del payload debe coincidir; `allowOverwrite: false` |
| Registrar archivos ajenos | `/api/modelos` exige que las URLs sean del Blob propio y de la carpeta del `id`, y lo confirma con `head()` |
| Editar o borrar modelos ajenos | Autor verificado por JWT de Clerk, o token de edición (solo su hash en la base) |
| Privacidad | IPs guardadas como hash SHA-256 con prefijo; nunca en claro |
| Contenido inapropiado | Reportes de personas distintas; con 5 se oculta (410) |
| Inyección SQL | Consultas con *tagged templates* de `@neondatabase/serverless` (parametrizadas) |
| XSS | Los textos de usuario se insertan con `textContent`, nunca con `innerHTML` |
| Abrir URLs arbitrarias | Los links antiguos `?u=` solo aceptan `*.public.blob.vercel-storage.com` |

## Decisiones y alternativas descartadas

- **Joysticks y WASD** en el interior: se reemplazaron por el modelo Street View porque en el celular eran incómodos y ocupaban pantalla.
- **Un botón para atravesar paredes**: se descartó para no sumar botones en el celular. Para entrar a un edificio cerrado se toca su planta desde arriba o un espacio de la lista.
- **Subir por la función**: se descartó por el límite de 4,5 MB del cuerpo; se usa subida directa a Blob.
- **Formatos cerrados (.skp, .dwg, .rvt)** directos: no hay lectores libres para el navegador. Se recomienda exportar a IFC, glTF, Collada u OBJ.
