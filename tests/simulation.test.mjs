// 2.000 Zufallsspiele mit gemischten Optionen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { neuesSpiel, schritt, lebende, handelnde, phaseLeer, ROLLEN, verteilungGueltig } from '../js/logik.js';

const SPIELE = 2000;

// Fester Zufall, damit ein Fehler wiederholbar ist.
function wuerfel(saat) {
  let a = saat >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function zufallsspiel(saat) {
  const z01 = wuerfel(saat);
  const eins = (liste) => liste[Math.floor(z01() * liste.length)];
  const muenze = () => z01() < 0.5;
  const n = 5 + Math.floor(z01() * 16);
  const v = { wolf: 1 + Math.floor(z01() * Math.max(1, Math.floor(n / 3))), dorf: 0 };
  let rest = n - v.wolf;
  for (const r of ['seherin', 'hexe', 'jaeger', 'amor', 'maedchen']) { v[r] = rest > 0 && z01() < 0.75 ? 1 : 0; rest -= v[r]; }
  v.dorf = rest;
  assert.ok(verteilungGueltig(v, n));
  const optionen = {
    modus: muenze() ? 'karten' : 'app', aufdecken: muenze(), hauptmann: muenze(), gleichstandEnde: muenze(),
  };
  let z = neuesSpiel({ spieler: Array.from({ length: n }, (_, i) => ({ name: `P${i}` })), verteilung: v, optionen }, z01);

  // Karten, die die Gruppe wirklich in der Hand hat.
  const karten = ROLLEN.flatMap((r) => Array(v[r] || 0).fill(r)).sort(() => z01() - 0.5);
  const gestorben = new Set();
  let schritte = 0;

  while (z.phase.name !== 'ende') {
    assert.ok(++schritte < 5000, `Spiel ${saat} endet nicht`);
    const { name } = z.phase;
    const da = lebende(z).map((p) => p.id);
    if (!['jaeger', 'nachfolge'].includes(name)) {
      assert.ok(handelnde(z).every((id) => z.spieler[id].lebt), `Spiel ${saat}: Tote handeln in ${name}`);
    }
    let aktion = { typ: 'weiter' };
    if (name === 'umlauf') {
      const wer = z.umlauf.wer[z.umlauf.pos];
      aktion = optionen.modus === 'app' ? { typ: 'gesehen' }
        : { typ: 'rolle', rolle: z01() < 0.004 ? eins(ROLLEN.filter((r) => v[r])) : karten[wer] };
    }
    if (name === 'verliebte') aktion = { typ: 'gesehen' };
    if (!phaseLeer(z)) {
      if (name === 'amor' && !z.verliebte) { const a = eins(da); aktion = { typ: 'paar', ids: [a, eins(da.filter((x) => x !== a))] }; }
      if (name === 'seherin' && !z.aktion.gesehen) aktion = { typ: 'sehen', id: eins(da) };
      if (name === 'woelfe' && z.aktion.opfer === null) aktion = { typ: 'opfer', id: eins(da.filter((id) => z.spieler[id].rolle !== 'wolf')) };
      if (name === 'hexe' && !z.aktion.hexeFertig) {
        aktion = { typ: 'trank', heilen: z.traenke.heil && z01() < 0.3, gift: z.traenke.gift && z01() < 0.3 ? eins(da) : null };
      }
    }
    if (name === 'jaeger') {
      assert.equal(z.spieler[z.phase.wer].rolle, 'jaeger');
      aktion = { typ: 'schuss', id: eins(da) };
    }
    if (name === 'nachfolge' || name === 'hauptmannwahl') aktion = { typ: 'wahl', id: eins(da) };
    if (name === 'abstimmung') {
      aktion = z01() < 0.2 && da.length > 1
        ? { typ: 'gleichstand', ids: (() => { const a = eins(da); return [a, eins(da.filter((x) => x !== a))]; })() }
        : { typ: 'urteil', id: eins(da) };
    }
    if (name === 'entscheid') aktion = { typ: 'urteil', id: eins(z.phase.ids) };
    if (name === 'stichwahl') aktion = z01() < 0.3 ? { typ: 'gleichstand' } : { typ: 'urteil', id: eins(z.phase.ids) };

    z = schritt(z, aktion);

    if (aktion.typ !== 'korrektur' && z.phase.tote && !(name === z.phase.name)) {
      for (const id of z.phase.tote) {
        assert.ok(!gestorben.has(id), `Spiel ${saat}: jemand stirbt zweimal`);
        gestorben.add(id);
      }
    } else if (z.phase.tote) {
      z.phase.tote.forEach((id) => gestorben.add(id));
    }
    if (z.phase.name !== 'ende') assert.equal(z.ergebnis, null);
  }
  assert.ok(['dorf', 'woelfe', 'verliebte', 'niemand'].includes(z.ergebnis));
  const todesfaelle = z.chronik.filter((c) => c.typ === 'tod').map((c) => c.wer);
  assert.equal(new Set(todesfaelle).size, todesfaelle.length);
  assert.deepEqual([...todesfaelle].sort((a, b) => a - b), z.spieler.filter((p) => !p.lebt).map((p) => p.id));
  return z.ergebnis;
}

test(`${SPIELE} Zufallsspiele enden sauber`, () => {
  const zaehler = {};
  for (let i = 1; i <= SPIELE; i++) { const e = zufallsspiel(i); zaehler[e] = (zaehler[e] || 0) + 1; }
  // Jeder Ausgang muss vorkommen, sonst prüft die Simulation nicht alles.
  assert.deepEqual(Object.keys(zaehler).sort(), ['dorf', 'niemand', 'verliebte', 'woelfe']);
  console.log('Ausgänge:', JSON.stringify(zaehler));
});
