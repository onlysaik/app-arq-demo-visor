# App-Arquitectura · Demo del visor 3D

Demo web (PC y móvil) para ver modelos 3D de arquitectura y compartirlos por link y QR.

## Qué hace
- Abre una **casa de ejemplo** al entrar.
- **Subir modelo**: glTF/GLB, OBJ (+MTL y texturas), STL, FBX, Rhino (.3dm), Collada (.dae, se exporta desde SketchUp), 3DS y PLY. Se puede arrastrar el archivo a la ventana.
- Tres vistas: **Orbitar**, **Desde arriba** (con corte de altura para ver la planta por dentro) y **Recorrer** en primera persona.
  - PC: W A S D o flechas, arrastrar para mirar, Shift para correr, doble clic en el suelo para ir ahí.
  - Móvil: joystick izquierdo para moverse, joystick derecho para girar la cámara, doble toque en el suelo.
- **Compartir**: el modelo subido se guarda en Vercel Blob y se genera un link y un QR. Quien lo abre no necesita cuenta.
- **Mis subidas**: lista guardada solo en ese navegador.

## Cómo correrlo en el computador
Requiere Node.js 20 o superior.

```
npm install
npm run dev
```
Abre http://localhost:5173. En local la subida a la nube no funciona (necesita Vercel); el visor sí.

## Publicación (Vercel)
Publicada en https://app-arq-demo-visor.vercel.app (Blob store `app-arq-demo-visor-blob`, región São Paulo).

1. Importar este repositorio en Vercel (se detecta como Vite).
2. En el proyecto de Vercel: Storage → crear un **Blob store** público y conectarlo al proyecto (crea la variable `BLOB_READ_WRITE_TOKEN`).
3. Volver a desplegar.

La función `api/subir.js` entrega el permiso temporal para que el navegador suba el archivo directo a Blob (máx. 200 MB por archivo).

## Estructura
- `src/visor.js`: escena, cámaras y los tres modos.
- `src/cargadores.js`: lectura de cada formato.
- `src/casa.js`: casa de ejemplo hecha por código.
- `src/compartir.js`: subida, link, QR y "mis subidas".
- `src/joystick.js`: joysticks táctiles.
- `api/subir.js`: función de Vercel para subir a Blob.

Fuera de la demo: cuentas, .skp/.dwg/.rvt directos, planos 2D a 3D, vencimiento y anti-abuso (ver el vault del proyecto).
