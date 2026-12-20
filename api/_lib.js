// Utilidades compartidas por las funciones de Vercel.
import { neon } from '@neondatabase/serverless';
import { verifyToken } from '@clerk/backend';
import { del } from '@vercel/blob';
import crypto from 'node:crypto';

export const REGLAS = {
  diasBase: 7,                 // un modelo anónimo dura 7 días
  diasPorVisita: 1,            // +1 día por visita única (1 por IP por día)
  diasMaximo: 90,              // nunca más de 90 días por delante
  maxMBArchivo: Number(process.env.MAX_MB_ARCHIVO || 50),
  maxMBTotal: Number(process.env.MAX_MB_TOTAL || 900), // tope del plan gratis de Blob (1 GB)
  subidasDiaAnonimo: 5,
  subidasDiaCuenta: 20,
  reportesParaOcultar: 5,
};

const URL_DB = process.env.DATABASE_URL || process.env.POSTGRES_URL;
export const hayBase = () => Boolean(URL_DB);
let _sql = null;
export function sql(...args) {
  if (!_sql) _sql = neon(URL_DB);
  return _sql(...args);
}

let esquemaListo = null;
export function asegurarEsquema() {
  if (!esquemaListo) {
    esquemaListo = (async () => {
      await sql`CREATE TABLE IF NOT EXISTS modelos (
        id text PRIMARY KEY, nombre text NOT NULL, url text NOT NULL, mtl text,
        archivos jsonb NOT NULL DEFAULT '[]', bytes bigint NOT NULL DEFAULT 0,
        autor text, token_hash text, ip_hash text, z_arriba boolean DEFAULT false,
        creado timestamptz NOT NULL DEFAULT now(), vence timestamptz,
        visitas int NOT NULL DEFAULT 0, likes int NOT NULL DEFAULT 0,
        reportes int NOT NULL DEFAULT 0, oculto boolean NOT NULL DEFAULT false)`;
      await sql`CREATE INDEX IF NOT EXISTS modelos_autor ON modelos(autor)`;
      await sql`CREATE INDEX IF NOT EXISTS modelos_vence ON modelos(vence)`;
      await sql`CREATE TABLE IF NOT EXISTS etiquetas (
        id bigserial PRIMARY KEY, modelo_id text NOT NULL REFERENCES modelos(id) ON DELETE CASCADE,
        texto text NOT NULL, x double precision NOT NULL, y double precision NOT NULL, z double precision NOT NULL,
        creado timestamptz NOT NULL DEFAULT now())`;
      await sql`CREATE TABLE IF NOT EXISTS visitas (
        modelo_id text NOT NULL REFERENCES modelos(id) ON DELETE CASCADE, ip_hash text NOT NULL, dia date NOT NULL,
        PRIMARY KEY (modelo_id, ip_hash, dia))`;
      await sql`CREATE TABLE IF NOT EXISTS likes (
        modelo_id text NOT NULL REFERENCES modelos(id) ON DELETE CASCADE, ip_hash text NOT NULL,
        PRIMARY KEY (modelo_id, ip_hash))`;
      await sql`CREATE TABLE IF NOT EXISTS reportes (
        modelo_id text NOT NULL REFERENCES modelos(id) ON DELETE CASCADE, ip_hash text NOT NULL, motivo text,
        creado timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (modelo_id, ip_hash))`;
      await sql`CREATE TABLE IF NOT EXISTS subidas (
        ip_hash text NOT NULL, dia date NOT NULL, n int NOT NULL DEFAULT 0, PRIMARY KEY (ip_hash, dia))`;
    })().catch((e) => { esquemaListo = null; throw e; });
  }
  return esquemaListo;
}

export const json = (datos, status = 200, headers = {}) =>
  Response.json(datos, { status, headers: { 'cache-control': 'no-store', ...headers } });
export const error = (mensaje, status = 400) => json({ error: mensaje }, status);

export const hash = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');

export function ipHash(request) {
  const ip = (request.headers.get('x-real-ip') || request.headers.get('x-forwarded-for') || '0.0.0.0').split(',')[0].trim();
  return hash(`app-arq:${ip}`);
}

// Usuario con sesión (Clerk). Devuelve el id o null.
export async function usuario(request) {
  const h = request.headers.get('authorization') || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token || !process.env.CLERK_SECRET_KEY) return null;
  try {
    const datos = await verifyToken(token, { secretKey: process.env.CLERK_SECRET_KEY });
    return datos.sub || null;
  } catch {
    return null;
  }
}

export const nuevoToken = () => crypto.randomBytes(24).toString('hex');
export const idValido = (id) => typeof id === 'string' && /^[a-z0-9]{6,32}$/i.test(id);

// ¿Puede editar este modelo? (autor con sesión o quien lo subió, con su token de edición)
export function puedeEditar(modelo, userId, request) {
  if (modelo.autor && userId && modelo.autor === userId) return true;
  const t = request.headers.get('x-edicion');
  return Boolean(t && modelo.token_hash && hash(t) === modelo.token_hash);
}

export async function borrarModelo(modelo) {
  const archivos = Array.isArray(modelo.archivos) ? modelo.archivos : [];
  if (archivos.length) {
    try { await del(archivos); } catch (e) { console.warn('No se pudieron borrar archivos', e.message); }
  }
  await sql`DELETE FROM modelos WHERE id = ${modelo.id}`;
}

// Libera espacio borrando primero los modelos anónimos más cerca de vencer.
export async function asegurarEspacio(bytesNuevos) {
  const limite = REGLAS.maxMBTotal * 1024 * 1024;
  let [{ total }] = await sql`SELECT COALESCE(SUM(bytes), 0)::bigint AS total FROM modelos`;
  total = Number(total);
  if (total + bytesNuevos <= limite) return true;
  const candidatos = await sql`SELECT id, archivos, bytes FROM modelos WHERE autor IS NULL ORDER BY vence ASC NULLS LAST LIMIT 200`;
  for (const m of candidatos) {
    await borrarModelo(m);
    total -= Number(m.bytes);
    if (total + bytesNuevos <= limite) return true;
  }
  return total + bytesNuevos <= limite;
}

export async function subidasHoy(ip) {
  const filas = await sql`SELECT n FROM subidas WHERE ip_hash = ${ip} AND dia = CURRENT_DATE`;
  return filas.length ? filas[0].n : 0;
}

export const diasRestantes = (vence) =>
  vence ? Math.max(0, Math.ceil((new Date(vence).getTime() - Date.now()) / 86400000)) : null;
