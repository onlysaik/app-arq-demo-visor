// Etiquetas manuales de espacios ("Sala", "Entrada"...)
import { hayBase, sql, asegurarEsquema, usuario, puedeEditar, idValido, json, error } from './_lib.js';

async function modeloEditable(request, id) {
  if (!idValido(id)) return [null, error('Modelo no válido.')];
  const filas = await sql`SELECT * FROM modelos WHERE id = ${id}`;
  if (!filas.length) return [null, error('El modelo no existe.', 404)];
  const userId = await usuario(request);
  if (!puedeEditar(filas[0], userId, request)) return [null, error('Solo quien subió el modelo puede editar sus etiquetas.', 403)];
  return [filas[0], null];
}

export async function POST(request) {
  if (!hayBase()) return error('La base de datos no está configurada.', 503);
  await asegurarEsquema();
  const b = await request.json().catch(() => ({}));
  const [m, err] = await modeloEditable(request, b.modeloId);
  if (err) return err;
  const texto = String(b.texto || '').trim().slice(0, 60);
  const [x, y, z] = [b.x, b.y, b.z].map(Number);
  if (!texto || ![x, y, z].every(Number.isFinite)) return error('Etiqueta no válida.');
  const [{ n }] = await sql`SELECT count(*)::int AS n FROM etiquetas WHERE modelo_id = ${m.id}`;
  if (n >= 100) return error('Máximo 100 etiquetas por modelo.');
  const [fila] = await sql`INSERT INTO etiquetas (modelo_id, texto, x, y, z) VALUES (${m.id}, ${texto}, ${x}, ${y}, ${z})
    RETURNING id, texto, x, y, z`;
  return json({ etiqueta: fila });
}

export async function DELETE(request) {
  if (!hayBase()) return error('La base de datos no está configurada.', 503);
  await asegurarEsquema();
  const q = new URL(request.url).searchParams;
  const [m, err] = await modeloEditable(request, q.get('modeloId'));
  if (err) return err;
  await sql`DELETE FROM etiquetas WHERE id = ${Number(q.get('id'))} AND modelo_id = ${m.id}`;
  return json({ ok: true });
}
