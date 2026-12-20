import { REGLAS, hayBase, json } from './_lib.js';

export function GET() {
  return json({
    clerkKey: process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || process.env.CLERK_PUBLISHABLE_KEY || process.env.VITE_CLERK_PUBLISHABLE_KEY || null,
    nube: hayBase(),
    reglas: {
      maxMBArchivo: REGLAS.maxMBArchivo,
      subidasDia: REGLAS.subidasDiaAnonimo,
      diasBase: REGLAS.diasBase,
      diasMaximo: REGLAS.diasMaximo,
    },
  });
}
