// Función de Vercel: entrega un permiso temporal para que el navegador
// suba el modelo directo a Vercel Blob (sin pasar el archivo por el servidor).
import { handleUpload } from '@vercel/blob/client';

const MAX_MB = 200;

export async function POST(request) {
  try {
    const body = await request.json();
    const respuesta = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        if (!/^modelos\/[a-z0-9]{6,32}\/[^/]+$/i.test(pathname)) {
          throw new Error('Ruta de subida no válida');
        }
        return {
          maximumSizeInBytes: MAX_MB * 1024 * 1024,
          addRandomSuffix: false,
          allowOverwrite: false,
        };
      },
      onUploadCompleted: async () => {},
    });
    return Response.json(respuesta);
  } catch (error) {
    return Response.json({ error: error.message }, { status: 400 });
  }
}
