# Hazlo con IA

Este proyecto se construyó en una conversación con un asistente de programación con IA ([Claude Code](https://claude.ai/code)). La persona describía lo que quería, en lenguaje normal, y el asistente escribía el código, lo probaba con un navegador automático y lo publicaba.

Aquí tienes los prompts para que hagas algo parecido con el asistente que prefieras (Claude Code, Cursor, Copilot, etc.).

## Antes de empezar

- Una cuenta de **GitHub** y otra de **Vercel** (las dos gratis).
- **Node.js 20+** si vas a trabajar en tu computador.
- Un asistente que pueda **ejecutar comandos y ver el resultado**. Uno que solo escribe texto hace el trabajo mucho más lento.
- Un modelo 3D para probar: puedes usar los de [glTF-Sample-Assets](https://github.com/KhronosGroup/glTF-Sample-Assets) (por ejemplo, *Sponza*).

## Consejos que funcionaron

1. **Avanza por etapas.** Primero el visor, luego la nube, luego las cuentas. Cada etapa debe funcionar antes de pasar a la siguiente.
2. **Pide que pruebe solo.** «Prueba con Playwright en PC y celular y muéstrame capturas» evita muchas vueltas.
3. **Di lo que no te gustó, con ejemplos.** «Los joysticks son incómodos en el celular; quiero que sea como Google Maps» funcionó mejor que «mejora el recorrido».
4. **Fija los límites de dinero desde el principio.** «Todo en el plan gratis de Vercel, con topes para no pasarse».
5. **Pide el estilo con referencias concretas.** «Que no parezca hecho con IA: estilo estudio de arquitectura, papel y tinta, una sola tipografía serif para títulos, esquinas rectas, sin sombras ni degradados».
6. **No entregues contraseñas al asistente.** Inicia sesión tú en GitHub, Vercel o Clerk y deja que el asistente siga desde ahí.

## Prompt completo (una sola vez)

Copia y pega esto si quieres pedirlo todo de una vez. Funciona mejor si después vas revisando cada etapa.

```text
Quiero construir una app web (PC y celular) para ver modelos 3D de arquitectura y compartirlos.

OBJETIVO
- Alguien sube un modelo 3D, lo recorre, ve sus plantas y lo comparte con un link corto y un QR.
- Quien abre el link no necesita cuenta.

STACK (obligatorio)
- Frontend: JavaScript con módulos ES, HTML y CSS, sin framework de interfaz. Three.js para el 3D, three-mesh-bvh para raycasts, Vite para el build.
- Backend: Vercel Functions en /api (formato web: export async function POST(request)).
- Archivos: Vercel Blob público, con subida directa desde el navegador (handleUpload + upload del cliente) para no pasar por el límite de 4,5 MB de las funciones.
- Base de datos: Neon Postgres con @neondatabase/serverless; las tablas se crean solas con CREATE TABLE IF NOT EXISTS.
- Cuentas: Clerk (opcional). El servidor verifica el JWT con @clerk/backend.
- Anti-bots: Vercel BotID en las rutas de subida y registro.
- Todo debe caber en el plan gratis (Hobby) de Vercel.

FORMATOS
- IFC (web-ifc), glTF/GLB (Draco y meshopt), OBJ+MTL con texturas, FBX, Rhino .3dm (rhino3dm), Collada .dae, 3DS, STL y PLY.
- Detectar unidades (mm, cm o m) por tamaño y ofrecer un botón "Girar eje" si el modelo llega con Z hacia arriba.
- Permitir elegir varios archivos a la vez (modelo + materiales + texturas) y arrastrar y soltar.

VISTAS
1. Orbitar (OrbitControls).
2. Desde arriba: cámara ortogonal cenital, corte de altura con un plano de recorte (mostrar la altura en metros), escala gráfica, norte y botones por piso si el modelo define niveles.
3. Interior estilo Google Street View, sin joysticks ni WASD:
   - Punto fijo; arrastrar para mirar; pellizco o rueda para zoom (cambiar el fov).
   - Un toque corto en el piso viaja hasta ahí con animación suave. Validar que sea piso (normal hacia arriba), que quepa una persona y que no haya un muro antes.
   - Al llegar, mirar hacia la dirección con la vista más abierta (rayos en abanico).
   - Si el destino está en otro piso, usar un fundido en vez de atravesar la losa.
   - En PC, mostrar un anillo en el piso bajo el mouse.

LEYENDA DE ESPACIOS
- Detectar habitaciones por el nombre de capas y grupos (español e inglés: sala/living, dormitorio/bedroom, baño/wc, cocina/kitchen, etc.) y por los IfcSpace de un IFC.
- Mostrar etiquetas HTML numeradas en 3D (CSS2DRenderer), ocultas si un muro las tapa, y una lista agrupada por piso. Tocar un espacio viaja ahí en la vista interior.
- Permitir etiquetas manuales: tocar un punto y escribir el nombre. Guardarlas en coordenadas locales del modelo.

NUBE Y REGLAS
- Flujo: el navegador pide permiso a /api/subir, sube cada archivo directo a Blob en modelos/<id>/ y registra el modelo en /api/modelos. El servidor confirma con head() que los archivos existen.
- Sin cuenta: el modelo vence en 7 días y cada visita única al día le suma uno, hasta 90. Con cuenta no vence.
- Topes: 50 MB por archivo, ~900 MB en total (borrar primero los anónimos más cerca de vencer), 5 subidas al día por IP sin cuenta y 20 con cuenta.
- Me gusta (uno por persona), reportar (se oculta con 5 reportes) y borrar (solo el autor o quien tenga el token de edición que se entrega al subir).
- Guardar IPs solo como hash SHA-256. Cron diario que borra los vencidos.
- "Mis proyectos": lista en localStorage y, con sesión, lista desde la cuenta.

DISEÑO
- Que no parezca hecho con IA: estilo "estudio de arquitectura".
- Fondo papel #f5f4f0, tinta #16161a, líneas #d9d7d0 y un solo color de acento #d9480f.
- Instrument Serif para títulos, IBM Plex Sans para el texto, IBM Plex Mono para rótulos y números.
- Esquinas rectas, bordes de 1 px, sin sombras, sin degradados, sin emojis.
- En el celular: interfaz mínima, panel de espacios como hoja inferior plegable, botones grandes.

MAQUETA DE EJEMPLO
- Al entrar debe verse una casa de dos pisos generada por código (sin archivos): living de doble altura con muro cortina, garaje para dos autos con terraza encima, escalera de peldaños volados, dormitorio principal con vestidor y baño, piscina, quincho, jardín y mobiliario.
- Unos 24 espacios con nombre para que la leyenda funcione.
- Unir las geometrías por material al final para que corra fluido en el celular.

TRABAJO
- Hazlo por etapas: 1) visor y maqueta, 2) vistas, 3) leyenda, 4) nube, 5) cuentas, 6) diseño.
- Después de cada etapa, prueba con Playwright en PC y en un celular emulado, revisa las capturas y corrige.
- Documenta en un README cómo correrlo y desplegarlo.
```

## Prompts por etapa (recomendado)

1. **Visor**
   > Crea con Vite y Three.js un visor 3D que abra glTF, OBJ, FBX, STL y Rhino .3dm desde el computador (botón y arrastrar y soltar). Centra el modelo, adivina las unidades y agrega un botón «Girar eje». Prueba con Sponza.glb.

2. **Maqueta**
   > Genera por código una casa de dos pisos de arquitecto: doble altura, garaje, terraza, piscina, muebles. Agrega marcadores con el nombre de cada espacio y une las geometrías por material.

3. **Vistas**
   > Agrega tres modos: orbitar, desde arriba (ortogonal con corte de altura y botones por piso) e interior tipo Street View. En interior: arrastrar para mirar, tocar el piso para ir ahí y llegar mirando hacia lo más abierto. Sin joysticks.

4. **Leyenda**
   > Detecta espacios por nombre (español e inglés) e IfcSpace. Muéstralos como etiquetas 3D numeradas y en una lista por piso; tocar uno viaja ahí. Permite etiquetas manuales.

5. **Nube**
   > Publica en Vercel. Subida directa a Vercel Blob, registro en Neon Postgres, link corto ?m=<id> y QR. Sin cuenta vence en 7 días (+1 por visita, máx. 90). Topes para el plan gratis. Me gusta, reportar, borrar con token de edición. Cron diario de limpieza. BotID.

6. **Cuentas**
   > Agrega Clerk: con cuenta los modelos no vencen y aparecen en «Mis proyectos». En español y con el estilo de la app.

7. **Diseño**
   > Rediseña para que no parezca hecho con IA, con estilo de estudio de arquitectura (paleta, tipografías y reglas de arriba). Revisa PC y celular con capturas.

## Errores reales y cómo se resolvieron

Si tu asistente se atasca en algo de esto, pásale la solución:

- **El recorrido empezaba afuera de edificios cerrados.** Buscar un punto de piso libre cerca del centro del modelo para partir adentro, y permitir entrar tocando la planta desde arriba.
- **Al llegar a un espacio la cámara miraba una pared.** Elegir la dirección con la vista más abierta, promediando rayos en un abanico.
- **La subida respondía 403 con BotID.** `@vercel/blob` guarda `fetch` al cargarse, así que BotID debe iniciarse en un módulo que se importe primero.
- **Clerk v6 no abría la ventana de ingreso.** Las pantallas vienen aparte: cargar `@clerk/ui` desde el dominio de Clerk y pasarlo a `Clerk.load`.
- **El celular se ponía lento con la maqueta.** Unir miles de cajas en unas 40 mallas, una por material.
- **El corte de altura mostraba alturas raras.** Medir la altura desde el nivel del primer piso, no desde el punto más bajo del modelo (el fondo de la piscina).

## Cómo trabajó el asistente

- Leía el contexto del proyecto (notas en Obsidian) antes de empezar.
- Escribía el código y lo probaba con Playwright y Chromium sin pantalla, mirando las capturas.
- Publicaba con `git push` (Vercel despliega solo) y verificaba en producción con un navegador real.
- Cuando necesitaba configurar Vercel, Neon o Clerk, la persona iniciaba sesión y el asistente seguía desde el navegador.
