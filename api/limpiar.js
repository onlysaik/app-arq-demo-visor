// Tarea diaria: borra los modelos anónimos vencidos y sus archivos.
import { hayBase, sql, asegurarEsquema, borrarModelo, json, error } from './_lib.js';

export async function GET(request) {
  const secreto = process.env.CRON_SECRET;
  if (secreto && request.headers.get('authorization') !== `Bearer ${secreto}`) return error('No autorizado.', 401);
  if (!hayBase()) return json({ borrados: 0 });
  await asegurarEsquema();
  const vencidos = await sql`SELECT id, archivos FROM modelos WHERE autor IS NULL AND vence < now() LIMIT 500`;
  for (const m of vencidos) await borrarModelo(m);
  await sql`DELETE FROM subidas WHERE dia < CURRENT_DATE - 7`;
  await sql`DELETE FROM visitas WHERE dia < CURRENT_DATE - 2`;
  return json({ borrados: vencidos.length });
}
