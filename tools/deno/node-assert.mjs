// Ersatz für die genutzten Teile von node:assert/strict.
const zeig = (w) => { try { return JSON.stringify(w); } catch { return String(w); } };
const wirf = (text) => { throw new Error(text); };

function gleich(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a); const kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && gleich(a[k], b[k]));
}

export default {
  ok: (w, text) => { if (!w) wirf(text || `erwartet wahr, war ${zeig(w)}`); },
  equal: (a, b, text) => { if (!Object.is(a, b)) wirf(text || `${zeig(a)} ist nicht ${zeig(b)}`); },
  notEqual: (a, b, text) => { if (Object.is(a, b)) wirf(text || `beide ${zeig(a)}`); },
  deepEqual: (a, b, text) => { if (!gleich(a, b)) wirf(text || `${zeig(a)} ist nicht ${zeig(b)}`); },
  throws: (fn, text) => { try { fn(); } catch { return; } wirf(typeof text === 'string' ? text : 'Fehler erwartet'); },
  match: (s, r, text) => { if (!r.test(s)) wirf(text || `${zeig(s)} passt nicht zu ${r}`); },
  doesNotMatch: (s, r, text) => { if (r.test(s)) wirf(text || `${zeig(s)} passt zu ${r}`); },
};
