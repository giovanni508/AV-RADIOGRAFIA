// L'unica funzione di Vercel: tutto quello che non è un file di pubblico/ arriva qui (vercel.json, «rewrites»).
// Il codice vero è in src/vercel.ts, compilato in dist/ da «npm run build» durante il rilascio.
export { default } from '../dist/src/vercel.js';
