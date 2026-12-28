// Prüft den Ablauf mit Attrappen: virtuelle Uhr, mitschreibende Ansicht, stummer Ton.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Ablauf, Abbruch, ZEITEN } from '../js/ablauf.js';
import { neuesSpiel, ROLLEN, ROLLENNAME } from '../js/logik.js';
import { ANSAGEN } from '../js/texte.js';
import { STANDARD_EINSTELLUNGEN } from '../js/speicher.js';

const NAMEN = ['Ada', 'Ben', 'Cem', 'Dora', 'Emil', 'Finn', 'Gabi'];

function aufbau(rollen, { optionen = {}, einstellungen = {}, antworten = {}, bis = () => false, nachgedreht = 0 } = {}) {
  const verteilung = Object.fromEntries(ROLLEN.map((r) => [r, rollen.filter((x) => x === r).length]));
  const protokoll = [];
  let zeit = 0;
  let ablauf;
  const log = (art, inhalt) => protokoll.push({ zeit, art, inhalt, phase: ablauf?.z?.phase.name });
  const uhr = {
    jetzt: () => zeit,
    async warte(ms, s) {
      await null;
      if (s?.aborted) throw new Abbruch();
      zeit += ms;
      if (bis(ablauf, zeit)) ablauf.unterbrich(() => 'abbrechen');
      if (s?.aborted) throw new Abbruch();
    },
  };
  const ton = {
    async sage(id, s) { if (s?.aborted) throw new Abbruch(); log('sage', id); zeit += 2000; },
    hintergrund(stufe) { log('klang', stufe); },
    stopp() { log('stopp'); },
  };
  const standard = {
    uebergabe: () => undefined,
    rolleEingeben: () => rollen[ablauf.z.umlauf.wer[ablauf.z.umlauf.pos]],
    rolleZeigen: () => undefined,
    liebeZeigen: () => undefined,
    tischmitte: () => undefined,
    nachtknopf: () => undefined,
    ergebnis: () => undefined,
    bereit: () => undefined,
    umlaufFehler: () => ({ typ: 'weiter' }),
    tote: () => ({ typ: 'weiter' }),
    hexe: () => ({ heilen: false, gift: null }),
    personenwahl: ({ personen, anzahl = 1, gesperrt = [] }) => personen.filter((p) => !gesperrt.includes(p.id)).slice(-anzahl).map((p) => p.id),
    abstimmung: ({ personen }) => ({ typ: 'urteil', id: personen.find((p) => rollen[p.id] !== 'wolf')?.id ?? personen[0].id }),
    ende: () => 'start',
    ...antworten,
  };
  const ansicht = new Proxy({}, {
    get: (_, name) => {
      if (['schwarz', 'augenZu', 'sonnenaufgang', 'zahl', 'leere'].includes(name)) return (d) => log(name, d);
      if (name === 'nachgedreht') return () => nachgedreht;
      if (name === 'diskussion') {
        return () => { log('diskussion'); return { fertig: new Promise(() => {}), pausiert: () => false, zeigeRest() {} }; };
      }
      return async (daten, s) => {
        if (s?.aborted) throw new Abbruch();
        log(name, daten);
        const antwort = standard[name](daten);
        if (antwort instanceof Error) throw antwort;
        // Aktionen dauern eine Sekunde, wenn nichts anderes vorgegeben ist.
        zeit += daten?.dauer ?? 1000;
        return antwort;
      };
    },
  });
  let saat = 7;
  const zufall = () => { saat = (saat * 16807) % 2147483647; return saat / 2147483647; };
  const e = { ...STANDARD_EINSTELLUNGEN, ...einstellungen };
  ablauf = new Ablauf({ ansicht, ton, uhr, zufall, einstellungen: () => e });
  const z = neuesSpiel({ spieler: rollen.map((_, i) => ({ name: NAMEN[i], seite: i % 4 })), verteilung, optionen }, zufall);
  return { ablauf, z, protokoll };
}

const ROLLEN7 = ['wolf', 'wolf', 'seherin', 'hexe', 'dorf', 'dorf', 'dorf'];

test('Alle Ansagen, die im Spiel fallen, gibt es und sie nennen nie Namen', async () => {
  for (const optionen of [{}, { aufdecken: false }, { hauptmann: false }]) {
    const { ablauf, z, protokoll } = aufbau(ROLLEN7, { optionen });
    assert.equal(await ablauf.spiele(z), 'start');
    protokoll.filter((p) => p.art === 'sage').forEach((p) => assert.ok(ANSAGEN[p.inhalt], `Ansage fehlt: ${p.inhalt}`));
  }
  for (const [id, varianten] of Object.entries(ANSAGEN)) {
    assert.ok(varianten.length >= 1 && varianten.every((t) => t.length > 2), id);
    varianten.forEach((t) => NAMEN.forEach((n) => assert.ok(!t.includes(n))));
  }
});

test('Vor „schläft wieder ein“ ist der Bildschirm immer schwarz', async () => {
  const { ablauf, z, protokoll } = aufbau(ROLLEN7, { optionen: { aufdecken: false } });
  await ablauf.spiele(z);
  let geprueft = 0;
  protokoll.forEach((p, i) => {
    if (p.art !== 'sage' || !p.inhalt.endsWith('_schlaf')) return;
    const letztesBild = protokoll.slice(0, i).reverse().find((q) => !['sage', 'klang'].includes(q.art));
    assert.equal(letztesBild.art, 'schwarz');
    geprueft += 1;
  });
  assert.ok(geprueft >= 3);
});

test('Jede Rollenphase dauert mindestens 12 Sekunden, auch bei sofortiger Wahl und bei toten Rollen', async () => {
  const { ablauf, z, protokoll } = aufbau(ROLLEN7, { optionen: { aufdecken: false } });
  await ablauf.spiele(z);
  const phasen = protokoll.filter((p) => p.art === 'sage' && /_(wach|schlaf)$/.test(p.inhalt));
  for (let i = 0; i < phasen.length; i += 2) {
    const wach = phasen[i]; const schlaf = phasen[i + 1];
    assert.equal(wach.inhalt.replace('_wach', '_schlaf'), schlaf.inhalt);
    const dauer = schlaf.zeit - wach.zeit - 2000;
    assert.ok(dauer >= ZEITEN.mindest && dauer <= ZEITEN.totMax + 1000, `${wach.inhalt}: ${dauer}`);
  }
});

test('Tote Rolle bei verdeckten Toten: gleiche Ansagen, gleicher Klang, nur schwarzes Bild', async () => {
  // Die Wölfe holen in Nacht 1 die Seherin.
  const { ablauf, z, protokoll } = aufbau(ROLLEN7, {
    optionen: { aufdecken: false },
    antworten: {
      personenwahl: ({ personen, gesperrt = [], titel }) => {
        const frei = personen.filter((p) => !gesperrt.includes(p.id));
        return [(titel.startsWith('Wen holt') && frei.find((p) => p.name === 'Cem')) || frei.at(-1)].map((p) => p.id);
      },
    },
  });
  await ablauf.spiele(z);
  const starts = protokoll.map((p, i) => (p.inhalt === 'seherin_wach' ? i : -1)).filter((i) => i >= 0);
  assert.ok(starts.length >= 2);
  const ausschnitt = (i) => protokoll.slice(i, protokoll.findIndex((p, j) => j > i && p.inhalt === 'seherin_schlaf') + 1);
  const lebendig = ausschnitt(starts[0]); const tot = ausschnitt(starts[1]);
  assert.ok(lebendig.some((p) => p.art === 'ergebnis'));
  assert.deepEqual([...new Set(tot.map((p) => p.art))].sort(), ['sage', 'schwarz']);
  const hoerbar = (l) => l.filter((p) => ['sage', 'klang'].includes(p.art)).map((p) => p.inhalt);
  assert.deepEqual(hoerbar(lebendig), hoerbar(tot));
});

test('Wolfsliste enthält alle Lebenden, damit niemand das Rudel vom Bildschirm abliest', async () => {
  const { ablauf, z, protokoll } = aufbau(ROLLEN7);
  await ablauf.spiele(z);
  const wahl = protokoll.find((p) => p.phase === 'woelfe' && p.art === 'personenwahl');
  assert.equal(wahl.inhalt.personen.length, 7);
  assert.deepEqual(wahl.inhalt.gesperrt, [0, 1]);
});

test('Bild dreht sich zur handelnden Person, abschaltbar', async () => {
  for (const drehen of [true, false]) {
    const { ablauf, z, protokoll } = aufbau(ROLLEN7, { einstellungen: { drehen } });
    await ablauf.spiele(z);
    const seherin = protokoll.find((p) => p.phase === 'seherin' && p.art === 'personenwahl');
    assert.equal(seherin.inhalt.drehung, drehen ? 180 : 0); // Cem sitzt gegenüber
    const wolf = protokoll.find((p) => p.phase === 'woelfe' && p.art === 'personenwahl');
    assert.ok((drehen ? [0, 90] : [0]).includes(wolf.inhalt.drehung));
  }
});

test('Nachgedrehtes Bild wird gemerkt, taucht aber nie im öffentlichen Sitzplan auf', async () => {
  const { ablauf, z, protokoll } = aufbau(ROLLEN7, {
    nachgedreht: 90, optionen: { aufdecken: false }, antworten: { abstimmung: ({ personen }) => ({ typ: 'urteil', id: personen.at(-1).id }) },
  });
  await ablauf.spiele(z);
  const seherin = protokoll.filter((p) => p.phase === 'seherin' && p.art === 'personenwahl').map((p) => p.inhalt.drehung);
  assert.deepEqual(seherin.slice(0, 2), [180, 270]);
  const plaene = protokoll.filter((p) => p.art === 'tischmitte').map((p) => p.inhalt.plaetze);
  assert.ok(plaene.length >= 2);
  plaene.forEach((plan) => plan.forEach((p, i) => { assert.equal(p.seite, i % 4); assert.equal(p.blick, undefined); }));
});

test('Falsche Eingabe: Bildschirm bekommt keine Rollen und Namen zu sehen', async () => {
  let runde = 0;
  const { ablauf, z, protokoll } = aufbau(ROLLEN7, {
    antworten: {
      rolleEingeben: ({ name }) => { if (name === 'Ada') runde += 1; return runde === 1 ? 'dorf' : ROLLEN7[NAMEN.indexOf(name)]; },
    },
  });
  await ablauf.spiele(z);
  const fehler = protokoll.filter((p) => p.art === 'umlaufFehler');
  assert.equal(fehler.length, 1);
  assert.deepEqual(fehler[0].inhalt.tote, []);
  assert.ok(!NAMEN.some((n) => JSON.stringify(fehler[0].inhalt).includes(n)));
  const [text] = ANSAGEN.umlauf_fehler;
  assert.ok(![...Object.values(ROLLENNAME), ...NAMEN].some((w) => text.includes(w)));
});

test('Morgens nennt der Bildschirm keine Todesursache', async () => {
  const { ablauf, z, protokoll } = aufbau(['wolf', 'amor', 'hexe', 'dorf', 'dorf', 'dorf', 'dorf']);
  await ablauf.spiele(z);
  const morgen = protokoll.find((p) => p.art === 'tote' && p.inhalt.anlass === 'morgen');
  assert.equal(morgen.inhalt.tote.length, 2); // Opfer und Liebe
  assert.ok(morgen.inhalt.tote.every((t) => t.kummer === false));
  assert.ok(!/woelfe|gift/.test(JSON.stringify(morgen.inhalt.tote)));
});

test('Unterbrechung nachts: alle schlafen erst wieder ein, Seherin sieht nur ihr altes Ergebnis', async () => {
  let unterbrochen = false;
  const { ablauf, z, protokoll } = aufbau(ROLLEN7, {
    antworten: {
      ergebnis: () => {
        if (!unterbrochen) { unterbrochen = true; ablauf.unterbrich(() => 'weiter'); return new Abbruch(); }
        return undefined;
      },
    },
  });
  await ablauf.spiele(z);
  const i = protokoll.findIndex((p) => p.art === 'stopp');
  const danach = protokoll.slice(i).filter((p) => p.phase === 'seherin').map((p) => (p.art === 'sage' ? p.inhalt : p.art));
  const nur = danach.filter((x) => ['tischmitte', 'unterbrechung', 'seherin_wach', 'nachtknopf', 'ergebnis', 'personenwahl'].includes(x));
  assert.deepEqual(nur.slice(0, 5), ['tischmitte', 'unterbrechung', 'seherin_wach', 'nachtknopf', 'ergebnis']);
});

test('Abbrechen beendet das Spiel mitten in der Nacht', async () => {
  const { ablauf, z } = aufbau(ROLLEN7, { bis: (a) => a.z.phase.name === 'woelfe' });
  assert.equal(await ablauf.spiele(z), 'abgebrochen');
  assert.equal(ablauf.laeuft, false);
});

test('Diskussion: Ansage bei einer Minute Rest, danach Abstimmung', async () => {
  const { ablauf, z, protokoll } = aufbau(ROLLEN7, { einstellungen: { minuten: 2 } });
  await ablauf.spiele(z);
  const start = protokoll.find((p) => p.art === 'diskussion');
  const minute = protokoll.find((p) => p.inhalt === 'diskussion_minute');
  const ende = protokoll.find((p) => p.inhalt === 'diskussion_ende');
  assert.ok(Math.abs(minute.zeit - start.zeit - 60000) < 3000);
  assert.ok(ende.zeit > minute.zeit);
});
