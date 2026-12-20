// Reportar contenido inapropiado. Con varios reportes distintos el modelo se oculta.
import { REGLAS, hayBase, sql, asegurarEsquema, ipHash, idValido, json, error } from './_lib.js';

export async function POST(request) {
  if (!hayBase()) return error('La base de datos no está configurada.', 503);
  await asegurarEsquema();
  const { modeloId, motivo } = await request.json().catch(() => ({}));
  if (!idValido(modeloId)) return error('Modelo no válido.');
  const ip = ipHash(request);
  await sql`INSERT INTO reportes (modelo_id, ip_hash, motivo) VALUES (${modeloId}, ${ip}, ${String(motivo || '').slice(0, 300)})
    ON CONFLICT DO NOTHING`;
  await sql`UPDATE modelos SET reportes = (SELECT count(*) FROM reportes WHERE modelo_id = ${modeloId}),
    oculto = (SELECT count(*) FROM reportes WHERE modelo_id = ${modeloId}) >= ${REGLAS.reportesParaOcultar}
    WHERE id = ${modeloId}`;
  return json({ ok: true });
}
