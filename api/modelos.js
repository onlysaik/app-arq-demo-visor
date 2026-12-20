// Modelos guardados: registrar, abrir (cuenta visitas y alarga el vencimiento), listar los míos y borrar.
import { head } from '@vercel/blob';
import { checkBotId } from 'botid/server';
import {
  REGLAS, hayBase, sql, asegurarEsquema, ipHash, usuario, nuevoToken, hash, idValido,
  puedeEditar, borrarModelo, subidasHoy, diasRestantes, json, error,
} from './_lib.js';

const publico = (m, extra = {}) => ({
  id: m.id, nombre: m.nombre, url: m.url, mtl: m.mtl, zArriba: m.z_arriba,
  creado: m.creado, conCuenta: Boolean(m.autor), venceDias: diasRestantes(m.vence),
  visitas: m.visitas, likes: m.likes, ...extra,
});

export async function POST(request) {
  if (!hayBase()) return error('La base de datos no está configurada.', 503);
  const bot = await checkBotId();
  if (bot.isBot) return error('Verificación anti-bots fallida.', 403);
  await asegurarEsquema();
  const ip = ipHash(request);
  const userId = await usuario(request);
  const b = await request.json().catch(() => ({}));
  if (!idValido(b.id) || typeof b.nombre !== 'string' || !Array.isArray(b.archivos) || !b.archivos.length) {
    return error('Datos incompletos.');
  }
  const limite = userId ? REGLAS.subidasDiaCuenta : REGLAS.subidasDiaAnonimo;
  if ((await subidasHoy(ip)) >= limite) return error(`Llegaste al límite de ${limite} subidas por día.`, 429);

  // Confirmar que los archivos existen en nuestro almacenamiento y sumar su tamaño
  let bytes = 0;
  const archivos = [];
  for (const u of b.archivos.slice(0, 60)) {
    let url;
    try { url = new URL(u); } catch { return error('Archivo no válido.'); }
    if (!url.hostname.endsWith('.public.blob.vercel-storage.com') || !url.pathname.startsWith(`/modelos/${b.id}/`)) {
      return error('Archivo no válido.');
    }
    const info = await head(url.toString()).catch(() => null);
    if (!info) return error('No encontramos uno de los archivos subidos.');
    bytes += info.size;
    archivos.push(url.toString());
  }
  if (!archivos.includes(b.url)) return error('Falta el archivo principal.');

  const token = nuevoToken();
  const vence = userId ? null : new Date(Date.now() + REGLAS.diasBase * 86400000);
  await sql`INSERT INTO modelos (id, nombre, url, mtl, archivos, bytes, autor, token_hash, ip_hash, z_arriba, vence)
    VALUES (${b.id}, ${b.nombre.slice(0, 120)}, ${b.url}, ${b.mtl || null}, ${JSON.stringify(archivos)}, ${bytes},
            ${userId}, ${hash(token)}, ${ip}, ${Boolean(b.zArriba)}, ${vence})`;
  await sql`INSERT INTO subidas (ip_hash, dia, n) VALUES (${ip}, CURRENT_DATE, 1)
    ON CONFLICT (ip_hash, dia) DO UPDATE SET n = subidas.n + 1`;
  return json({ id: b.id, token, venceDias: diasRestantes(vence) });
}

export async function GET(request) {
  if (!hayBase()) return error('La base de datos no está configurada.', 503);
  await asegurarEsquema();
  const q = new URL(request.url).searchParams;
  const userId = await usuario(request);

  if (q.get('mios')) {
    if (!userId) return error('Inicia sesión para ver tus proyectos.', 401);
    const filas = await sql`SELECT * FROM modelos WHERE autor = ${userId} ORDER BY creado DESC LIMIT 200`;
    return json({ modelos: filas.map((m) => publico(m)) });
  }

  const id = q.get('id');
  if (!idValido(id)) return error('Modelo no válido.');
  const filas = await sql`SELECT * FROM modelos WHERE id = ${id}`;
  if (!filas.length) return error('Este modelo ya no existe (puede haber vencido).', 404);
  let m = filas[0];
  const editar = puedeEditar(m, userId, request);
  if (m.oculto && !editar) return error('Este modelo fue ocultado por reportes.', 410);

  // Visita única: 1 por IP por día; las del autor no cuentan
  const ip = ipHash(request);
  if (ip !== m.ip_hash && !editar) {
    const nueva = await sql`INSERT INTO visitas (modelo_id, ip_hash, dia) VALUES (${id}, ${ip}, CURRENT_DATE)
      ON CONFLICT DO NOTHING RETURNING 1`;
    if (nueva.length) {
      const act = await sql`UPDATE modelos SET visitas = visitas + 1,
        vence = CASE WHEN vence IS NULL THEN NULL
          ELSE LEAST(vence + make_interval(days => ${REGLAS.diasPorVisita}), now() + make_interval(days => ${REGLAS.diasMaximo})) END
        WHERE id = ${id} RETURNING *`;
      m = act[0];
    }
  }
  const etiquetas = await sql`SELECT id, texto, x, y, z FROM etiquetas WHERE modelo_id = ${id} ORDER BY id`;
  const like = await sql`SELECT 1 FROM likes WHERE modelo_id = ${id} AND ip_hash = ${ip}`;
  return json({ modelo: publico(m, { puedeEditar: editar, likeado: like.length > 0 }), etiquetas });
}

export async function DELETE(request) {
  if (!hayBase()) return error('La base de datos no está configurada.', 503);
  await asegurarEsquema();
  const id = new URL(request.url).searchParams.get('id');
  if (!idValido(id)) return error('Modelo no válido.');
  const filas = await sql`SELECT * FROM modelos WHERE id = ${id}`;
  if (!filas.length) return json({ ok: true });
  const userId = await usuario(request);
  if (!puedeEditar(filas[0], userId, request)) return error('No puedes borrar este modelo.', 403);
  await borrarModelo(filas[0]);
  return json({ ok: true });
}
