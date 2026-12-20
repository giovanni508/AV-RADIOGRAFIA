// Le costanti di Radiografia (20/12/2026): tutto quello che non cambia da un ambiente all'altro sta qui, in un posto solo.
// L'unica variabile d'ambiente è GHL_TOKEN (il segreto della Private Integration di GoHighLevel, mai nel repository). Vedi docs/messa-online.md.

/**
 * L'indirizzo del webhook in ingresso del Workflow di GoHighLevel «Radiografia · ingresso dati» (trigger «Inbound Webhook»).
 * Quando il lead lascia i dati col consenso, i dati della radiografia partono subito verso questo indirizzo (contratto: docs/crm-webhook.md).
 * È unico e non cambia da un ambiente all'altro. Chi lo conosce può scrivere nel CRM: non va mai nei registri, negli errori o nelle prove
 * (le prove usano un finto CRM locale e passano il loro indirizzo al server). Sul Mac, per non sporcare il CRM vero mentre si prova,
 * l'invio resta spento finché non si imposta CRM_WEBHOOK_URL (solo un indirizzo http://127.0.0.1…, per le prove locali).
 */
export const CRM_WEBHOOK_URL = 'https://services.leadconnectorhq.com/hooks/JNEvsDDFt7ItpkXNren8/webhook-trigger/7654a3c2-c609-4006-b53a-c173b33a8c7b';

/** Il sub-account di GoHighLevel (Abbigliamento Vincente). */
export const GHL_LOCATION_ID = 'JNEvsDDFt7ItpkXNren8';

/** Il calendario «Analisi Marketing Gratuita - Abbigliamento Vincente»: gli orari liberi si leggono da qui e le call si prenotano qui. Attenzione: la penultima lettera è una I MAIUSCOLA. */
export const GHL_CALENDARIO_CALL1_ID = 'DZabfAFg78ajcqPeeKI6';

/** L'utente a cui assegnare l'appuntamento, solo se il calendario lo chiede. null = nessuno (il calendario lo assegna da sé). */
export const GHL_UTENTE_ID: string | null = null;

/**
 * L'etichetta con cui dal token si deriva la chiave che firma il cookie dello stato (HMAC-SHA256). Il token non è mai la chiave e non entra mai nel cookie.
 * Se il token cambia, i cookie vecchi non valgono più: chi era a metà ricomincia.
 */
export const ETICHETTA_CHIAVE_COOKIE = 'radiografia-cookie-v1';
