// Spielstand, Stammrunde und Einstellungen in localStorage.
// Jeder Zugriff ist abgesichert: Ohne Speicher läuft das Spiel trotzdem.

const PRAEFIX = 'rudelnacht.';

export const STANDARD_EINSTELLUNGEN = {
  modus: 'karten',
  aufdecken: true,
  hauptmann: true,
  gleichstandEnde: false,
  drehen: true, // Bild dreht sich nachts zur Person, die dran ist
  haende: true, // Ansage: eine Hand bleibt neben dem Handy
  klopfen: false, // Klopfmodus
  minuten: 4,
  stimme: 1,
  hintergrund: 0.7,
  stimmname: '',
  verteilung: null,
};

export function erstelleSpeicher(ablage) {
  const lager = () => ablage ?? globalThis.localStorage;
  const lade = (name) => {
    try {
      const roh = lager().getItem(PRAEFIX + name);
      return roh ? JSON.parse(roh) : null;
    } catch { return null; }
  };
  const sichere = (name, wert) => {
    try { lager().setItem(PRAEFIX + name, JSON.stringify(wert)); return true; } catch { return false; }
  };
  return {
    ladeSpiel() {
      const z = lade('spiel');
      return z && z.version === 1 && z.phase && Array.isArray(z.spieler) ? z : null;
    },
    sichereSpiel: (z) => sichere('spiel', z),
    loescheSpiel() { try { lager().removeItem(`${PRAEFIX}spiel`); } catch { /* egal */ } },
    ladeRunde() {
      const r = lade('runde');
      return Array.isArray(r) ? r.filter((p) => p && typeof p.name === 'string') : [];
    },
    sichereRunde: (r) => sichere('runde', r),
    ladeEinstellungen: () => ({ ...STANDARD_EINSTELLUNGEN, ...(lade('einstellungen') || {}) }),
    sichereEinstellungen: (e) => sichere('einstellungen', e),
  };
}
