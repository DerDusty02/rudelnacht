import test from 'node:test';
import assert from 'node:assert/strict';
import {
  neuesSpiel, schritt, vorschlag, summe, verteilungGueltig, nachtplan, lebende, pruefeSieg, phaseLeer, ROLLENNAME,
} from '../js/logik.js';
import { erstelleSpeicher } from '../js/speicher.js';

const NAMEN = ['Ada', 'Ben', 'Cem', 'Dora', 'Emil', 'Finn', 'Gabi', 'Hugo', 'Ines', 'Jan', 'Kira', 'Leo'];

// Baut ein Spiel mit festen Rollen (echte Karten) und führt den Umlauf durch.
function spielMit(rollen, optionen = {}) {
  const verteilung = { wolf: 0, seherin: 0, hexe: 0, jaeger: 0, amor: 0, maedchen: 0, dorf: 0 };
  rollen.forEach((r) => { verteilung[r] += 1; });
  let z = neuesSpiel({ spieler: rollen.map((_, i) => ({ name: NAMEN[i] })), verteilung, optionen }, Math.random);
  rollen.forEach((rolle) => { z = schritt(z, { typ: 'rolle', rolle }); });
  return z;
}

// Spielt eine Nacht mit den angegebenen Aktionen bis zum Morgen.
function nacht(z, { paar, sieht = 0, opfer, heilen = false, gift = null }) {
  while (z.phase.name !== 'morgen') {
    const { name } = z.phase;
    if (name === 'verliebte') { z = schritt(z, { typ: 'gesehen' }); continue; }
    if (!phaseLeer(z)) {
      if (name === 'amor') z = schritt(z, { typ: 'paar', ids: paar });
      if (name === 'seherin') z = schritt(z, { typ: 'sehen', id: lebende(z).some((p) => p.id === sieht) ? sieht : lebende(z)[0].id });
      if (name === 'woelfe') z = schritt(z, { typ: 'opfer', id: opfer });
      if (name === 'hexe') z = schritt(z, { typ: 'trank', heilen, gift });
    }
    z = schritt(z, { typ: 'weiter' });
  }
  return z;
}

const weiter = (z) => schritt(z, { typ: 'weiter' });
const tote = (z) => z.spieler.filter((p) => !p.lebt).map((p) => p.id);

test('Vorschlag passt für 5 bis 20 Spieler zur Tabelle', () => {
  for (let n = 5; n <= 20; n++) {
    const v = vorschlag(n);
    assert.equal(summe(v), n);
    assert.ok(verteilungGueltig(v, n));
    assert.equal(v.wolf, n <= 7 ? 1 : n <= 11 ? 2 : n <= 18 ? 3 : 4);
    assert.equal(v.jaeger, n >= 7 ? 1 : 0);
    assert.equal(v.amor, n >= 10 ? 1 : 0);
  }
});

test('01 Hexe heilt das Opfer: niemand stirbt', () => {
  const z = nacht(spielMit(['wolf', 'seherin', 'hexe', 'dorf', 'dorf']), { opfer: 3, heilen: true });
  assert.deepEqual(z.phase.tote, []);
  assert.equal(z.traenke.heil, false);
  assert.equal(z.traenke.gift, true);
});

test('02 Hexe heilt und vergiftet in derselben Nacht: nur das Giftopfer stirbt', () => {
  const z = nacht(spielMit(['wolf', 'seherin', 'hexe', 'dorf', 'dorf']), { opfer: 3, heilen: true, gift: 4 });
  assert.deepEqual(z.phase.tote, [4]);
  assert.deepEqual(z.traenke, { heil: false, gift: false });
});

test('03 Hexe ist selbst das Opfer und heilt sich', () => {
  const z = nacht(spielMit(['wolf', 'seherin', 'hexe', 'dorf', 'dorf']), { opfer: 2, heilen: true });
  assert.deepEqual(tote(z), []);
});

test('03b Hexe ist Opfer, heilt sich nicht, vergiftet aber noch', () => {
  const z = nacht(spielMit(['wolf', 'wolf', 'hexe', 'dorf', 'dorf']), { opfer: 2, gift: 0 });
  assert.deepEqual(z.phase.tote, [0, 2]);
});

test('04 Wolfsopfer und Giftopfer sind dieselbe Person: ein Tod', () => {
  const z = nacht(spielMit(['wolf', 'seherin', 'hexe', 'dorf', 'dorf']), { opfer: 3, gift: 3 });
  assert.deepEqual(z.phase.tote, [3]);
  assert.equal(z.chronik.filter((c) => c.typ === 'tod').length, 1);
});

test('05 Ein Verliebter stirbt, der andere folgt', () => {
  const z = nacht(spielMit(['wolf', 'amor', 'hexe', 'dorf', 'dorf', 'dorf']), { paar: [3, 4], opfer: 3 });
  assert.deepEqual(z.phase.tote, [3, 4]);
  assert.equal(z.chronik.find((c) => c.typ === 'tod' && c.wer === 4).ursache, 'kummer');
});

test('06 Der Jäger stirbt durch Liebeskummer und schießt trotzdem', () => {
  let z = nacht(spielMit(['wolf', 'amor', 'jaeger', 'dorf', 'dorf', 'dorf']), { paar: [2, 3], opfer: 3 });
  assert.deepEqual(z.phase.tote, [2, 3]);
  z = weiter(z);
  assert.equal(z.phase.name, 'jaeger');
  assert.equal(z.phase.wer, 2);
  z = schritt(z, { typ: 'schuss', id: 0 });
  assert.deepEqual(z.phase.tote, [0]);
  z = weiter(z);
  assert.equal(z.ergebnis, 'dorf');
});

test('07 Jäger ist Hauptmann: erst Schuss, dann Nachfolge, Erschossener ist nicht wählbar', () => {
  let z = nacht(spielMit(['wolf', 'jaeger', 'dorf', 'dorf', 'dorf', 'dorf']), { opfer: 5 });
  z = weiter(z);
  assert.equal(z.phase.name, 'hauptmannwahl');
  z = schritt(z, { typ: 'wahl', id: 1 });
  z = weiter(z);
  z = schritt(z, { typ: 'urteil', id: 1 });
  z = weiter(z);
  assert.equal(z.phase.name, 'jaeger');
  z = schritt(z, { typ: 'schuss', id: 3 });
  z = weiter(z);
  assert.equal(z.phase.name, 'nachfolge');
  assert.throws(() => schritt(z, { typ: 'wahl', id: 3 }));
  z = schritt(z, { typ: 'wahl', id: 4 });
  assert.equal(z.hauptmann, 4);
  assert.equal(z.phase.name, 'einschlafen');
  assert.equal(z.nacht, 2);
});

test('08 Letzter Wolf und letzter Dorfbewohner sterben zusammen: niemand gewinnt', () => {
  let z = spielMit(['wolf', 'amor', 'jaeger', 'dorf', 'dorf']);
  z = nacht(z, { paar: [0, 2], opfer: 3 });
  z = weiter(z); // Hauptmannwahl
  z = schritt(z, { typ: 'wahl', id: 4 });
  z = weiter(z);
  z = schritt(z, { typ: 'urteil', id: 1 });
  z = weiter(z); // Nacht 2, es leben 0, 2, 4
  z = nacht(z, { opfer: 4 });
  z = weiter(z); // nur noch das gemischte Paar
  assert.equal(z.ergebnis, 'verliebte');

  // Dieselbe Lage, aber der Jäger wird mit seiner Liebe zusammen umgebracht.
  let y = spielMit(['wolf', 'hexe', 'dorf', 'dorf', 'dorf']);
  y.spieler[2].lebt = false; y.spieler[3].lebt = false; y.spieler[4].lebt = false;
  y = nacht(y, { opfer: 1, gift: 0 });
  assert.deepEqual(y.phase.tote, [0, 1]);
  y = weiter(y);
  assert.equal(y.ergebnis, 'niemand');
});

test('09 Paar aus Wolf und Dorfbewohner, nur beide leben: Verliebte gewinnen', () => {
  const z = spielMit(['wolf', 'dorf', 'dorf', 'dorf', 'dorf']);
  z.verliebte = [0, 1];
  [2, 3, 4].forEach((i) => { z.spieler[i].lebt = false; });
  assert.equal(pruefeSieg(z), 'verliebte');
});

test('10 Dasselbe Paar plus ein weiterer Lebender: Spiel geht weiter, auch mit Gleichstand-Option', () => {
  for (const rolle of ['dorf', 'wolf']) {
    for (const gleichstandEnde of [false, true]) {
      const z = spielMit(['wolf', 'dorf', rolle, 'dorf', 'dorf'], { gleichstandEnde });
      z.verliebte = [0, 1];
      [3, 4].forEach((i) => { z.spieler[i].lebt = false; });
      assert.equal(pruefeSieg(z), null);
    }
  }
});

test('11 Zwei verliebte Dorfbewohner: normale Siegregeln', () => {
  const z = spielMit(['wolf', 'dorf', 'dorf', 'dorf', 'dorf']);
  z.verliebte = [1, 2];
  assert.equal(pruefeSieg(z), null);
  z.spieler[0].lebt = false;
  assert.equal(pruefeSieg(z), 'dorf');
});

test('Ende bei Gleichstand greift nur mit der Option', () => {
  for (const [option, erwartet] of [[false, null], [true, 'woelfe']]) {
    const z = spielMit(['wolf', 'dorf', 'dorf', 'dorf', 'dorf'], { gleichstandEnde: option });
    [2, 3, 4].forEach((i) => { z.spieler[i].lebt = false; });
    assert.equal(pruefeSieg(z), erwartet);
  }
});

test('12 Hexe ohne Tränke wird weiterhin aufgerufen', () => {
  let z = nacht(spielMit(['wolf', 'seherin', 'hexe', 'dorf', 'dorf', 'dorf', 'dorf']), { opfer: 3, heilen: true, gift: 4 });
  z = weiter(z);
  z = schritt(z, { typ: 'wahl', id: 0 });
  z = weiter(z);
  z = schritt(z, { typ: 'urteil', id: 5 });
  z = weiter(z);
  assert.equal(z.phase.name, 'einschlafen');
  assert.ok(nachtplan(z).includes('hexe'));
  assert.equal(z.traenke.heil || z.traenke.gift, false);
});

test('Tote Rollen: aufgedeckt entfallen sie, verdeckt werden sie zum Schein aufgerufen', () => {
  for (const aufdecken of [true, false]) {
    const z = spielMit(['wolf', 'seherin', 'hexe', 'dorf', 'dorf'], { aufdecken });
    z.spieler[1].lebt = false;
    assert.equal(nachtplan(z).includes('seherin'), !aufdecken);
    if (!aufdecken) {
      let y = weiter(z);
      assert.equal(y.phase.name, 'seherin');
      assert.equal(phaseLeer(y), true);
      assert.throws(() => schritt(y, { typ: 'sehen', id: 0 }));
      y = weiter(y);
      assert.equal(y.phase.name, 'woelfe');
    }
  }
});

test('13 Spielstand speichern und laden ergibt denselben Zustand', () => {
  const daten = new Map();
  const speicher = erstelleSpeicher({
    getItem: (k) => (daten.has(k) ? daten.get(k) : null),
    setItem: (k, v) => daten.set(k, String(v)),
    removeItem: (k) => daten.delete(k),
  });
  const z = nacht(spielMit(['wolf', 'amor', 'jaeger', 'hexe', 'dorf', 'dorf']), { paar: [2, 4], opfer: 4, gift: 5 });
  speicher.sichereSpiel(z);
  assert.deepEqual(speicher.ladeSpiel(), z);
  assert.deepEqual(weiter(speicher.ladeSpiel()), weiter(z));
  speicher.loescheSpiel();
  assert.equal(speicher.ladeSpiel(), null);
});

test('Speicher übersteht gesperrten oder kaputten localStorage', () => {
  const kaputt = erstelleSpeicher({
    getItem() { throw new Error('gesperrt'); }, setItem() { throw new Error('voll'); }, removeItem() { throw new Error('gesperrt'); },
  });
  kaputt.sichereSpiel({ a: 1 });
  kaputt.loescheSpiel();
  assert.equal(kaputt.ladeSpiel(), null);
  const muell = erstelleSpeicher({ getItem: () => '{kein json', setItem() {}, removeItem() {} });
  assert.equal(muell.ladeSpiel(), null);
});

test('14 Falsche Eingabe im Umlauf: Phase und Fehler nennen weder Rolle noch Namen', () => {
  const verteilung = { wolf: 1, seherin: 1, hexe: 1, jaeger: 0, amor: 0, maedchen: 0, dorf: 2 };
  let z = neuesSpiel({ spieler: NAMEN.slice(0, 5).map((name) => ({ name })), verteilung }, Math.random);
  ['wolf', 'wolf', 'hexe', 'dorf', 'dorf'].forEach((rolle) => { z = schritt(z, { typ: 'rolle', rolle }); });
  assert.equal(z.phase.name, 'umlauf_fehler');
  assert.deepEqual(Object.keys(z.phase), ['name']);
  assert.deepEqual(z.umlauf.eingaben, []);
  assert.ok(z.spieler.every((p) => p.rolle === null));
  z = weiter(z);
  assert.equal(z.phase.name, 'umlauf');
  assert.equal(z.umlauf.pos, 0);

  const geheim = [...Object.values(ROLLENNAME), ...NAMEN];
  try { schritt(z, { typ: 'rolle', rolle: 'jaeger' }); assert.ok(false, 'hätte scheitern müssen'); } catch (e) {
    assert.ok(geheim.every((wort) => !e.message.includes(wort)));
  }
});

test('App verteilt: Rollen passen zur Verteilung und hängen nur am Zufall', () => {
  const v = vorschlag(12);
  const spieler = NAMEN.map((name) => ({ name }));
  const z = neuesSpiel({ spieler, verteilung: v, optionen: { modus: 'app' } }, () => 0.3);
  const y = neuesSpiel({ spieler, verteilung: v, optionen: { modus: 'app' } }, () => 0.3);
  assert.deepEqual(z, y);
  for (const r of Object.keys(v)) assert.equal(z.spieler.filter((p) => p.rolle === r).length, v[r]);
});

test('Gleichstand: Hauptmann entscheidet, sonst Stichwahl, dann stirbt niemand', () => {
  const rollen = ['wolf', 'dorf', 'dorf', 'dorf', 'dorf', 'dorf'];
  let z = weiter(nacht(spielMit(rollen), { opfer: 5 }));
  z = weiter(schritt(z, { typ: 'wahl', id: 1 }));
  z = schritt(z, { typ: 'gleichstand', ids: [3, 2] });
  assert.deepEqual(z.phase, { name: 'entscheid', ids: [2, 3] });
  assert.throws(() => schritt(z, { typ: 'urteil', id: 4 }));
  assert.deepEqual(schritt(z, { typ: 'urteil', id: 2 }).phase.tote, [2]);

  let y = weiter(nacht(spielMit(rollen, { hauptmann: false }), { opfer: 5 }));
  assert.equal(y.phase.name, 'diskussion');
  y = schritt(weiter(y), { typ: 'gleichstand', ids: [2, 3] });
  assert.equal(y.phase.name, 'stichwahl');
  y = schritt(y, { typ: 'gleichstand' });
  assert.equal(y.phase.name, 'niemand');
  y = weiter(y);
  assert.equal(y.phase.name, 'einschlafen');
  assert.equal(lebende(y).length, 5);
});

test('Karte stimmt nicht: Korrektur löst nötigen Schuss und neuen Umlauf aus', () => {
  // Person 1 und 2 haben ihre Rollen vertauscht eingetippt: 1 ist in Wahrheit der Jäger.
  let z = nacht(spielMit(['wolf', 'dorf', 'jaeger', 'dorf', 'dorf', 'dorf']), { opfer: 1 });
  z = schritt(z, { typ: 'korrektur', id: 1, rolle: 'jaeger' });
  assert.equal(z.umlaufNoetig, true);
  z = weiter(z);
  assert.equal(z.phase.name, 'umlauf');
  assert.deepEqual(z.umlauf.wer, [0, 2, 3, 4, 5]);
  ['wolf', 'dorf', 'dorf', 'dorf', 'dorf'].forEach((rolle) => { z = schritt(z, { typ: 'rolle', rolle }); });
  assert.equal(z.phase.name, 'jaeger');
  assert.equal(z.phase.wer, 1);
  assert.equal(z.spieler[2].rolle, 'dorf');
});

test('Korrektur nimmt einen falschen Schuss zurück und gilt nur für Tote', () => {
  const z = nacht(spielMit(['wolf', 'jaeger', 'dorf', 'dorf', 'dorf', 'dorf']), { opfer: 1 });
  assert.deepEqual(z.schuesse, [1]);
  assert.deepEqual(schritt(z, { typ: 'korrektur', id: 1, rolle: 'dorf' }).schuesse, []);
  assert.throws(() => schritt(z, { typ: 'korrektur', id: 0, rolle: 'dorf' }));
});

test('Regelverstöße: Wölfe fressen keinen Wolf, Seherin sieht nur eine Person', () => {
  let z = weiter(spielMit(['wolf', 'wolf', 'seherin', 'hexe', 'dorf', 'dorf']));
  z = schritt(z, { typ: 'sehen', id: 0 });
  assert.equal(z.aktion.gesehen.rolle, 'wolf');
  assert.throws(() => schritt(z, { typ: 'sehen', id: 1 }));
  z = weiter(z);
  assert.throws(() => schritt(z, { typ: 'opfer', id: 1 }));
  assert.throws(() => weiter(z));
});

test('schritt lässt den alten Zustand unberührt', () => {
  const z = spielMit(['wolf', 'seherin', 'hexe', 'dorf', 'dorf']);
  const vorher = JSON.stringify(z);
  weiter(z);
  assert.equal(JSON.stringify(z), vorher);
});
