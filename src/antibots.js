// Anti-bots de Vercel (BotID). Debe importarse antes que cualquier otro módulo:
// @vercel/blob guarda una referencia a fetch al cargarse, y BotID necesita envolver fetch antes.
import { initBotId } from 'botid/client/core';

try {
  initBotId({ protect: [{ path: '/api/subir', method: 'POST' }, { path: '/api/modelos', method: 'POST' }] });
} catch (e) {
  console.warn('BotID', e);
}
