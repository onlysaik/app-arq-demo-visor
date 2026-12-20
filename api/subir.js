// Entrega un permiso temporal para subir un archivo directo a Vercel Blob.
import { handleUpload } from '@vercel/blob/client';
import { checkBotId } from 'botid/server';
import { REGLAS, hayBase, asegurarEsquema, ipHash, usuario, subidasHoy, asegurarEspacio, error, json } from './_lib.js';

export async function POST(request) {
  try {
    const body = await request.json();
    if (body?.type === 'blob.generate-client-token') {
      const bot = await checkBotId();
      if (bot.isBot) return error('Verificación anti-bots fallida. Recarga la página e intenta de nuevo.', 403);
    }
    const ip = ipHash(request);
    const userId = await usuario(request);

    const respuesta = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname, payloadTexto) => {
        const m = /^modelos\/([a-z0-9]{6,32})\/[^/]+$/i.exec(pathname);
        if (!m) throw new Error('Ruta de subida no válida');
        let payload = {};
        try { payload = JSON.parse(payloadTexto || '{}'); } catch {}
        if (payload.id !== m[1]) throw new Error('Subida no válida');
        if (hayBase()) {
          await asegurarEsquema();
          const limite = userId ? REGLAS.subidasDiaCuenta : REGLAS.subidasDiaAnonimo;
          if ((await subidasHoy(ip)) >= limite) {
            throw new Error(`Llegaste al límite de ${limite} subidas por día. Vuelve mañana.`);
          }
          const total = Math.max(0, Number(payload.total) || 0);
          if (!(await asegurarEspacio(total))) throw new Error('El espacio de la demo está lleno. Intenta más tarde.');
        }
        return {
          maximumSizeInBytes: REGLAS.maxMBArchivo * 1024 * 1024,
          addRandomSuffix: false,
          allowOverwrite: false,
        };
      },
      onUploadCompleted: async () => {},
    });
    return json(respuesta);
  } catch (e) {
    return error(e.message, 400);
  }
}
