// Prüft, dass offline nichts fehlt und nichts von außen geladen wird.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const lies = (pfad) => readFileSync(pfad, 'utf8');
const sw = lies('sw.js');

test('Der Offline-Speicher enthält jede Datei der App', () => {
  const erwartet = [
    'index.html', 'manifest.webmanifest', 'audio/liste.json',
    ...['js', 'css', 'bilder'].flatMap((o) => readdirSync(o).map((d) => `${o}/${d}`)),
  ];
  erwartet.forEach((d) => assert.ok(sw.includes(`'${d}'`), `fehlt in sw.js: ${d}`));
});

test('Keine fremden Adressen, alle Pfade relativ', () => {
  const dateien = ['index.html', 'manifest.webmanifest', 'sw.js', 'css/stil.css', ...readdirSync('js').map((d) => `js/${d}`)];
  for (const d of dateien) {
    const text = lies(d).replaceAll('http://www.w3.org/2000/svg', '');
    assert.doesNotMatch(text, /https?:\/\//, d);
    assert.doesNotMatch(text, /(src|href)="\//, d);
  }
});

test('Jede Aufnahme in der Liste gehört zu einer Ansage und liegt vor', async () => {
  const { ANSAGEN } = await import('../js/texte.js');
  const vorhanden = new Set(readdirSync('audio'));
  for (const name of JSON.parse(lies('audio/liste.json'))) {
    const [, id, nr] = name.match(/^(.+)-(\d+)$/);
    assert.ok(ANSAGEN[id]?.[nr - 1], name);
    assert.ok(vorhanden.has(`${name}.mp3`), name);
  }
});
