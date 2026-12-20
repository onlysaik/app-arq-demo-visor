// Me gusta (uno por persona; tocar de nuevo lo quita)
import { hayBase, sql, asegurarEsquema, ipHash, idValido, json, error } from './_lib.js';

export async function POST(request) {
  if (!hayBase()) return error('La base de datos no está configurada.', 503);
  await asegurarEsquema();
  const { modeloId } = await request.json().catch(() => ({}));
  if (!idValido(modeloId)) return error('Modelo no válido.');
  const ip = ipHash(request);
  const nuevo = await sql`INSERT INTO likes (modelo_id, ip_hash) VALUES (${modeloId}, ${ip}) ON CONFLICT DO NOTHING RETURNING 1`;
  let likeado = true;
  if (!nuevo.length) {
    await sql`DELETE FROM likes WHERE modelo_id = ${modeloId} AND ip_hash = ${ip}`;
    likeado = false;
  }
  const [m] = await sql`UPDATE modelos SET likes = (SELECT count(*) FROM likes WHERE modelo_id = ${modeloId})
    WHERE id = ${modeloId} RETURNING likes`;
  if (!m) return error('El modelo no existe.', 404);
  return json({ likes: m.likes, likeado });
}
