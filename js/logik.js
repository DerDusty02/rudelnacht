// Reine Spielregeln und Zustandsmaschine.
// Kein DOM, kein Audio, keine Timer. Zufall kommt immer als Funktion herein.
// Der Zustand ist schlichtes JSON, damit Speichern und Laden verlustfrei sind.

export const MIN_SPIELER = 5;
export const MAX_SPIELER = 20;

export const ROLLEN = ['wolf', 'seherin', 'hexe', 'jaeger', 'amor', 'maedchen', 'dorf'];

export const ROLLENNAME = {
  wolf: 'Werwolf',
  seherin: 'Seherin',
  hexe: 'Hexe',
  jaeger: 'Jäger',
  amor: 'Amor',
  maedchen: 'Kleines Mädchen',
  dorf: 'Dorfbewohner',
};

export const STANDARD_OPTIONEN = {
  modus: 'karten', // 'karten' = echte Karten, 'app' = App verteilt
  aufdecken: true, // Rollen beim Tod aufdecken
  hauptmann: true,
  gleichstandEnde: false, // Wölfe gewinnen, sobald sie so viele sind wie der Rest
};

// Fehler nennen absichtlich nie Rollen oder Namen.
export class Regelfehler extends Error {}

function verlange(bedingung, text) {
  if (!bedingung) throw new Regelfehler(text);
}

const kopie = (wert) => JSON.parse(JSON.stringify(wert));

// ---------- Verteilung ----------

export function summe(verteilung) {
  return ROLLEN.reduce((s, r) => s + (verteilung[r] || 0), 0);
}

export function vorschlag(n) {
  const wolf = n <= 7 ? 1 : n <= 11 ? 2 : n <= 18 ? 3 : 4;
  const v = {
    wolf,
    seherin: 1,
    hexe: 1,
    jaeger: n >= 7 ? 1 : 0,
    amor: n >= 10 ? 1 : 0,
    maedchen: 0,
    dorf: 0,
  };
  v.dorf = n - summe(v);
  return v;
}

export function verteilungGueltig(verteilung, n) {
  if (n < MIN_SPIELER || n > MAX_SPIELER) return false;
  if (summe(verteilung) !== n) return false;
  if (ROLLEN.some((r) => !Number.isInteger(verteilung[r] || 0) || (verteilung[r] || 0) < 0)) return false;
  if ((verteilung.wolf || 0) < 1 || verteilung.wolf >= n) return false;
  return ['seherin', 'hexe', 'jaeger', 'amor', 'maedchen'].every((r) => (verteilung[r] || 0) <= 1);
}

export function mischen(liste, zufall) {
  const l = [...liste];
  for (let i = l.length - 1; i > 0; i--) {
    const j = Math.floor(zufall() * (i + 1));
    [l[i], l[j]] = [l[j], l[i]];
  }
  return l;
}

export function rollenImSpiel(verteilung) {
  return ROLLEN.filter((r) => verteilung[r] > 0);
}

// ---------- Spielbeginn ----------

export function neuesSpiel({ spieler, verteilung, optionen = {} }, zufall) {
  verlange(verteilungGueltig(verteilung, spieler.length), 'Verteilung passt nicht zur Spielerzahl');
  const z = {
    version: 1,
    optionen: { ...STANDARD_OPTIONEN, ...optionen },
    verteilung: { ...verteilung },
    spieler: spieler.map((s, id) => ({ id, name: s.name, seite: s.seite ?? 0, rolle: null, lebt: true })),
    verliebte: null,
    hauptmann: null,
    traenke: { heil: true, gift: true },
    nacht: 0,
    tageszeit: 'vorher', // vorher | nacht | morgen | abend
    plan: [],
    pos: 0,
    aktion: null,
    schuesse: [], // gestorbene Jäger, die noch schießen müssen
    umlauf: null,
    umlaufNoetig: false,
    chronik: [],
    ergebnis: null, // dorf | woelfe | verliebte | niemand
    phase: null,
  };
  if (z.optionen.modus === 'app') {
    const stapel = mischen(rollenImSpiel(z.verteilung).flatMap((r) => Array(z.verteilung[r]).fill(r)), zufall);
    z.spieler.forEach((p, i) => { p.rolle = stapel[i]; });
  }
  starteUmlauf(z, z.spieler.map((p) => p.id), false);
  return z;
}

// ---------- Abfragen ----------

export const lebende = (z) => z.spieler.filter((p) => p.lebt);
export const person = (z, id) => z.spieler[id];
const lebt = (z, id) => Number.isInteger(id) && !!z.spieler[id]?.lebt;

export const PHASENROLLE = { amor: 'amor', seherin: 'seherin', woelfe: 'wolf', hexe: 'hexe' };

export function rollentraeger(z, phase = z.phase.name) {
  const rolle = PHASENROLLE[phase];
  return rolle ? lebende(z).filter((p) => p.rolle === rolle) : [];
}

// Wahr, wenn eine Rolle nur noch zum Schein aufgerufen wird.
export function phaseLeer(z) {
  return z.phase.name in PHASENROLLE && rollentraeger(z).length === 0;
}

export function nachtplan(z) {
  const gibt = (rolle) => z.verteilung[rolle] > 0;
  // Mit aufgedeckten Toten entfallen Phasen toter Rollen. Mit verdeckten Toten
  // laufen sie weiter, sonst verriete die fehlende Ansage, wer gestorben ist.
  const ruft = (rolle) => gibt(rolle) && (!z.optionen.aufdecken || lebende(z).some((p) => p.rolle === rolle));
  const plan = ['einschlafen'];
  if (z.nacht === 1 && gibt('amor')) plan.push('amor', 'verliebte', 'einschlafen');
  if (ruft('seherin')) plan.push('seherin');
  if (ruft('wolf')) plan.push('woelfe');
  if (ruft('hexe')) plan.push('hexe');
  return plan;
}

// Wer in der aktuellen Phase eine Entscheidung trifft (für Tests und Simulation).
// Tot sein dürfen dabei nur Jäger und scheidender Hauptmann, so will es die Regel.
export function handelnde(z) {
  const { name } = z.phase;
  if (name in PHASENROLLE) return rollentraeger(z).map((p) => p.id);
  if (name === 'umlauf') return [z.umlauf.wer[z.umlauf.pos]];
  if (name === 'jaeger' || name === 'nachfolge') return [z.phase.wer];
  if (name === 'entscheid') return [z.hauptmann];
  if (['hauptmannwahl', 'abstimmung', 'stichwahl'].includes(name)) return lebende(z).map((p) => p.id);
  return [];
}

export function pruefeSieg(z) {
  const da = lebende(z);
  if (da.length === 0) return 'niemand';
  const woelfe = da.filter((p) => p.rolle === 'wolf').length;
  if (z.verliebte && z.verliebte.every((id) => lebt(z, id))) {
    const wolfspaar = z.verliebte.filter((id) => person(z, id).rolle === 'wolf').length;
    if (wolfspaar === 1) return da.length === 2 ? 'verliebte' : null;
  }
  if (woelfe === 0) return 'dorf';
  if (woelfe === da.length) return 'woelfe';
  if (z.optionen.gleichstandEnde && woelfe >= da.length - woelfe) return 'woelfe';
  return null;
}

// ---------- Umlauf ----------

function starteUmlauf(z, wer, nachpruefung) {
  z.umlauf = { wer, pos: 0, eingaben: [], nachpruefung };
  z.phase = { name: 'umlauf' };
}

function zaehle(rollen) {
  const v = Object.fromEntries(ROLLEN.map((r) => [r, 0]));
  rollen.forEach((r) => { v[r] += 1; });
  return v;
}

function passtZurVerteilung(z, rollen) {
  const ist = zaehle(rollen);
  return ROLLEN.every((r) => ist[r] === (z.verteilung[r] || 0));
}

function beendeUmlauf(z) {
  const { wer, eingaben, nachpruefung } = z.umlauf;
  if (z.optionen.modus === 'karten') {
    const uebrige = z.spieler.filter((p) => !wer.includes(p.id)).map((p) => p.rolle);
    if (!passtZurVerteilung(z, [...eingaben, ...uebrige])) {
      z.umlauf.eingaben = [];
      z.umlauf.pos = 0;
      z.phase = { name: 'umlauf_fehler' };
      return;
    }
    wer.forEach((id, i) => { person(z, id).rolle = eingaben[i]; });
  }
  z.umlauf = null;
  if (nachpruefung) folgen(z);
  else beginneNacht(z);
}

// ---------- Nacht ----------

function beginneNacht(z) {
  z.nacht += 1;
  z.tageszeit = 'nacht';
  z.aktion = { opfer: null, heilen: false, gift: null, gesehen: null, hexeFertig: false };
  z.plan = nachtplan(z);
  z.pos = 0;
  z.phase = { name: z.plan[0] };
}

function naechsteNachtphase(z) {
  z.pos += 1;
  if (z.pos < z.plan.length) {
    z.phase = { name: z.plan[z.pos] };
    if (z.phase.name === 'verliebte') z.phase.pos = 0;
  } else {
    werteNachtAus(z);
  }
}

function werteNachtAus(z) {
  const a = z.aktion;
  const nacht = z.nacht;
  if (nacht === 1 && z.verliebte) z.chronik.push({ typ: 'amor', nacht, wer: [...z.verliebte] });
  if (a.gesehen) z.chronik.push({ typ: 'seherin', nacht, wer: a.gesehen.id, rolle: a.gesehen.rolle });
  if (a.opfer !== null) z.chronik.push({ typ: 'opfer', nacht, wer: a.opfer });
  if (a.heilen) z.chronik.push({ typ: 'heil', nacht, wer: a.opfer });
  if (a.gift !== null) z.chronik.push({ typ: 'gift', nacht, wer: a.gift });

  const liste = [];
  if (a.opfer !== null && !a.heilen) liste.push({ id: a.opfer, ursache: 'woelfe' });
  if (a.gift !== null) liste.push({ id: a.gift, ursache: 'gift' });
  if (a.heilen) z.traenke.heil = false;
  if (a.gift !== null) z.traenke.gift = false;

  z.aktion = null;
  z.tageszeit = 'morgen';
  const tote = sterben(z, liste);
  z.phase = { name: 'morgen', tote };
}

// ---------- Tod und Folgen ----------

// Todeskette als Warteschlange. Gibt die Gestorbenen in Sitzreihenfolge zurück,
// damit die Reihenfolge auf dem Bildschirm nichts über die Ursache verrät.
function sterben(z, liste) {
  const schlange = [...liste];
  const tote = [];
  while (schlange.length) {
    const { id, ursache } = schlange.shift();
    const p = person(z, id);
    if (!p.lebt) continue;
    p.lebt = false;
    tote.push(id);
    z.chronik.push({ typ: 'tod', nacht: z.nacht, zeit: z.tageszeit, wer: id, ursache });
    if (z.verliebte?.includes(id)) {
      const partner = z.verliebte.find((x) => x !== id);
      if (lebt(z, partner)) schlange.push({ id: partner, ursache: 'kummer' });
    }
    if (p.rolle === 'jaeger') z.schuesse.push(id);
  }
  return tote.sort((a, b) => a - b);
}

// Alles, was nach einem Tod noch geklärt werden muss, in fester Reihenfolge.
function folgen(z) {
  if (z.umlaufNoetig) {
    z.umlaufNoetig = false;
    const wer = lebende(z).map((p) => p.id);
    if (wer.length) { starteUmlauf(z, wer, true); return; }
  }
  if (z.schuesse.length && lebende(z).length === 0) z.schuesse = [];
  if (z.schuesse.length) { z.phase = { name: 'jaeger', wer: z.schuesse[0] }; return; }

  const sieger = pruefeSieg(z);
  if (sieger) {
    z.ergebnis = sieger;
    z.phase = { name: 'ende' };
    return;
  }
  if (z.optionen.hauptmann && z.hauptmann !== null && !lebt(z, z.hauptmann)) {
    z.phase = { name: 'nachfolge', wer: z.hauptmann };
    return;
  }
  if (z.tageszeit === 'morgen') {
    z.phase = { name: z.optionen.hauptmann && z.hauptmann === null ? 'hauptmannwahl' : 'diskussion' };
    return;
  }
  beginneNacht(z);
}

function richte(z, id) {
  z.tageszeit = 'abend';
  z.phase = { name: 'tote', anlass: 'dorf', tote: sterben(z, [{ id, ursache: 'dorf' }]) };
}

function korrigiere(z, { id, rolle }) {
  verlange(z.optionen.modus === 'karten' && z.optionen.aufdecken, 'Korrektur hier nicht möglich');
  const erlaubt = z.phase.tote ?? z.spieler.filter((p) => !p.lebt).map((p) => p.id);
  verlange(erlaubt.includes(id), 'Nur Gestorbene lassen sich korrigieren');
  verlange(z.verteilung[rolle] > 0, 'Unbekannte Rolle');
  const p = person(z, id);
  if (z.phase.tote) {
    z.schuesse = z.schuesse.filter((x) => x !== id);
    if (rolle === 'jaeger') z.schuesse.push(id);
  }
  p.rolle = rolle;
  // Stimmt danach die Gesamtzahl nicht mehr, hat sich noch jemand vertippt.
  // Wer, darf die App nicht sagen, also prüfen alle Lebenden ihre Karte erneut.
  z.umlaufNoetig = !passtZurVerteilung(z, z.spieler.map((s) => s.rolle));
}

// ---------- Übergänge ----------

const nurMitTraeger = (z) => verlange(!phaseLeer(z), 'In dieser Phase handelt niemand');

const UEBERGAENGE = {
  umlauf: {
    rolle(z, { rolle }) {
      verlange(z.optionen.modus === 'karten', 'Falscher Modus');
      verlange(z.verteilung[rolle] > 0, 'Unbekannte Rolle');
      z.umlauf.eingaben.push(rolle);
      z.umlauf.pos += 1;
      if (z.umlauf.pos >= z.umlauf.wer.length) beendeUmlauf(z);
    },
    gesehen(z) {
      verlange(z.optionen.modus === 'app', 'Falscher Modus');
      z.umlauf.pos += 1;
      if (z.umlauf.pos >= z.umlauf.wer.length) beendeUmlauf(z);
    },
  },
  umlauf_fehler: {
    weiter(z) { starteUmlauf(z, z.umlauf.wer, z.umlauf.nachpruefung); },
    verteilung(z, { verteilung }) {
      verlange(!z.umlauf.nachpruefung, 'Jetzt nicht mehr änderbar');
      verlange(verteilungGueltig(verteilung, z.spieler.length), 'Verteilung passt nicht zur Spielerzahl');
      z.verteilung = { ...verteilung };
    },
    korrektur(z, a) {
      verlange(z.umlauf.nachpruefung, 'Korrektur hier nicht möglich');
      korrigiere(z, a);
      z.umlaufNoetig = false; // der Umlauf läuft ja schon
    },
  },
  einschlafen: { weiter: naechsteNachtphase },
  amor: {
    paar(z, { ids }) {
      nurMitTraeger(z);
      verlange(Array.isArray(ids) && ids.length === 2 && ids[0] !== ids[1], 'Es müssen zwei verschiedene sein');
      verlange(ids.every((id) => lebt(z, id)), 'Nur Lebende sind wählbar');
      z.verliebte = [...ids].sort((a, b) => a - b);
    },
    weiter(z) {
      verlange(z.verliebte || phaseLeer(z), 'Es fehlt noch eine Wahl');
      naechsteNachtphase(z);
    },
  },
  verliebte: {
    gesehen(z) {
      z.phase.pos += 1;
      if (z.phase.pos >= lebende(z).length) naechsteNachtphase(z);
    },
  },
  seherin: {
    sehen(z, { id }) {
      nurMitTraeger(z);
      verlange(lebt(z, id), 'Nur Lebende sind wählbar');
      verlange(!z.aktion.gesehen || z.aktion.gesehen.id === id, 'Nur eine Person pro Nacht');
      z.aktion.gesehen = { id, rolle: person(z, id).rolle };
    },
    weiter(z) {
      verlange(z.aktion.gesehen || phaseLeer(z), 'Es fehlt noch eine Wahl');
      naechsteNachtphase(z);
    },
  },
  woelfe: {
    opfer(z, { id }) {
      nurMitTraeger(z);
      verlange(lebt(z, id) && person(z, id).rolle !== 'wolf', 'Diese Person ist nicht wählbar');
      z.aktion.opfer = id;
    },
    weiter(z) {
      verlange(z.aktion.opfer !== null || phaseLeer(z), 'Es fehlt noch eine Wahl');
      naechsteNachtphase(z);
    },
  },
  hexe: {
    trank(z, { heilen = false, gift = null }) {
      nurMitTraeger(z);
      verlange(!heilen || (z.traenke.heil && z.aktion.opfer !== null), 'Dieser Trank ist nicht verfügbar');
      verlange(gift === null || (z.traenke.gift && lebt(z, gift)), 'Dieser Trank ist nicht verfügbar');
      z.aktion.heilen = heilen;
      z.aktion.gift = gift;
      z.aktion.hexeFertig = true;
    },
    weiter(z) {
      verlange(z.aktion.hexeFertig || phaseLeer(z), 'Es fehlt noch eine Wahl');
      naechsteNachtphase(z);
    },
  },
  morgen: { weiter: folgen, korrektur: korrigiere },
  tote: { weiter: folgen, korrektur: korrigiere },
  jaeger: {
    schuss(z, { id }) {
      verlange(lebt(z, id), 'Nur Lebende sind wählbar');
      z.schuesse.shift();
      z.phase = { name: 'tote', anlass: 'jaeger', tote: sterben(z, [{ id, ursache: 'jaeger' }]) };
    },
  },
  nachfolge: {
    wahl(z, { id }) {
      verlange(lebt(z, id), 'Nur Lebende sind wählbar');
      z.hauptmann = id;
      z.chronik.push({ typ: 'hauptmann', nacht: z.nacht, zeit: z.tageszeit, wer: id });
      folgen(z);
    },
  },
  hauptmannwahl: {
    wahl(z, { id }) {
      verlange(lebt(z, id), 'Nur Lebende sind wählbar');
      z.hauptmann = id;
      z.chronik.push({ typ: 'hauptmann', nacht: z.nacht, zeit: z.tageszeit, wer: id });
      z.phase = { name: 'diskussion' };
    },
  },
  diskussion: { weiter(z) { z.phase = { name: 'abstimmung' }; } },
  abstimmung: {
    urteil(z, { id }) {
      verlange(lebt(z, id), 'Nur Lebende sind wählbar');
      richte(z, id);
    },
    gleichstand(z, { ids }) {
      verlange(Array.isArray(ids) && ids.length >= 2 && new Set(ids).size === ids.length, 'Mindestens zwei Personen');
      verlange(ids.every((id) => lebt(z, id)), 'Nur Lebende sind wählbar');
      const sortiert = [...ids].sort((a, b) => a - b);
      const mitHauptmann = z.optionen.hauptmann && z.hauptmann !== null && lebt(z, z.hauptmann);
      z.phase = { name: mitHauptmann ? 'entscheid' : 'stichwahl', ids: sortiert };
    },
  },
  entscheid: {
    urteil(z, { id }) {
      verlange(z.phase.ids.includes(id), 'Diese Person steht nicht zur Wahl');
      richte(z, id);
    },
  },
  stichwahl: {
    urteil(z, { id }) {
      verlange(z.phase.ids.includes(id), 'Diese Person steht nicht zur Wahl');
      richte(z, id);
    },
    gleichstand(z) {
      z.tageszeit = 'abend';
      z.chronik.push({ typ: 'niemand', nacht: z.nacht, zeit: 'abend' });
      z.phase = { name: 'niemand' };
    },
  },
  niemand: { weiter: folgen },
  ende: {},
};

// Einziger Weg, den Zustand zu ändern. Der alte Zustand bleibt unberührt.
export function schritt(alt, aktion) {
  const uebergang = UEBERGAENGE[alt.phase.name]?.[aktion.typ];
  verlange(uebergang, 'Diese Aktion passt nicht zur Phase');
  const z = kopie(alt);
  uebergang(z, aktion);
  return z;
}
