// Startpunkt: verbindet Speicher, Ton, Ansicht und Ablauf mit dem Browser.

import { Ablauf, echteUhr } from './ablauf.js';
import { Ansicht } from './ansicht.js';
import { neuesSpiel } from './logik.js';
import { erstelleSpeicher } from './speicher.js';
import { Ton } from './ton.js';
import { Vorbereitung } from './vorbereitung.js';

const schnell = new URLSearchParams(location.search).has('schnell');
const tempo = schnell ? 0.04 : 1;

const speicher = erstelleSpeicher();
let einstellungen = speicher.ladeEinstellungen();
const holeEinstellungen = () => einstellungen;
const setze = (neu) => {
  einstellungen = { ...einstellungen, ...neu };
  speicher.sichereEinstellungen(einstellungen);
};

const zufall = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;

const ton = new Ton({ einstellungen: holeEinstellungen, tempo });
const ansicht = new Ansicht({
  buehne: document.getElementById('buehne'),
  ebene: document.getElementById('ebene'),
  einstellungen: holeEinstellungen,
  beiMenue: () => ablauf.oeffneMenue(),
  beiLautstaerke: (name, wert) => { setze({ [name]: wert }); ton.lautstaerkeGeaendert(); },
});
if (schnell) ansicht.haltezeit = 150;
const ablauf = new Ablauf({
  ansicht, ton, uhr: echteUhr(tempo), zufall, sichere: (z) => speicher.sichereSpiel(z), einstellungen: holeEinstellungen,
});
const vorbereitung = new Vorbereitung({ ansicht, ton, speicher, einstellungen: holeEinstellungen, setze });

// ---------- Handy wach halten ----------

let wachsperre = null;
async function bleibWach() {
  if (!navigator.wakeLock || document.visibilityState !== 'visible' || (wachsperre && !wachsperre.released)) return;
  try { wachsperre = await navigator.wakeLock.request('screen'); } catch { wachsperre = null; }
}

// ---------- Zurück-Taste und Wischgesten ----------

// Ein zusätzlicher Verlaufseintrag fängt „Zurück“ ab. Chrome zählt nur Einträge,
// die nach einem Tippen entstanden sind, deshalb wird er dabei erneuert.
let falle = false;
function stelleFalle() {
  if (falle) return;
  try { history.pushState({ rudelnacht: true }, ''); falle = true; } catch { /* egal */ }
}
addEventListener('popstate', () => { falle = false; stelleFalle(); falle = false; });

document.addEventListener('pointerup', () => { ton.freischalten(); bleibWach(); stelleFalle(); }, true);
document.addEventListener('keydown', () => ton.freischalten(), true);
document.addEventListener('contextmenu', (e) => e.preventDefault());

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    ablauf.verlassen();
  } else {
    bleibWach();
    if (ton.ctx) ton.freischalten();
  }
});

// Vollbild versteckt Adressleiste und Uhr und erlaubt es, das Hochformat festzuhalten.
// Sonst würde ein Kippen des Handys die Drehung zur Person durcheinanderbringen.
async function vollbild() {
  const mobil = matchMedia('(pointer: coarse)').matches;
  try { if (mobil && !document.fullscreenElement) await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }); } catch { /* egal */ }
  try { await screen.orientation?.lock?.('portrait'); } catch { /* egal */ }
}

// ---------- Offline-Betrieb ----------

if ('serviceWorker' in navigator && !schnell) {
  const gabEsSchon = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // Neue Version: nur neu laden, solange nichts läuft.
    if (gabEsSchon && !ablauf.laeuft && document.querySelector('.start')) location.reload();
  });
}

// ---------- Los ----------

async function haupt() {
  await ton.ladeAufnahmen();
  let schritt = 'start';
  for (;;) {
    const wahl = await vorbereitung.zeige(schritt);
    vollbild();
    bleibWach();
    const gespeichert = wahl.typ === 'fortsetzen' ? speicher.ladeSpiel() : null;
    const ergebnis = gespeichert
      ? await ablauf.spiele(gespeichert, 'fortsetzen')
      : await ablauf.spiele(neuesSpiel(wahl, zufall), 'neu');
    speicher.loescheSpiel();
    schritt = ergebnis === 'nochmal' ? 'checkliste' : 'start';
  }
}
haupt();
