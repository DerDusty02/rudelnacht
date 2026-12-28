// Alle Bildschirme während des Spiels.
// Geheimes steht nur so lange im Dokument, wie es jemand sehen soll.

import { Abbruch } from './ablauf.js';
import { ROLLENNAME, ROLLEN, summe, verteilungGueltig } from './logik.js';
import { sonne, sonnenlauf, drehpfeil } from './bilder.js';

const THEMENFARBE = { abend: '#12241f', tag: '#dfe4d8', nacht: '#040302', schwarz: '#000000' };

export const ROLLENHILFE = {
  wolf: 'Wählt nachts mit dem Rudel ein Opfer.',
  seherin: 'Sieht jede Nacht eine Rolle.',
  hexe: 'Hat einen Heiltrank und einen Gifttrank.',
  jaeger: 'Reißt beim Sterben jemanden mit.',
  amor: 'Verliebt in Nacht 1 zwei Personen.',
  maedchen: 'Darf bei den Wölfen blinzeln.',
  dorf: 'Schläft nachts, streitet tags.',
};

export function h(tag, attribute = {}, ...kinder) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attribute ?? {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v; // nur für eigene SVGs
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kinder.flat(3).filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}

export const knopf = (text, onclick, klasse = '', attribute = {}) => h('button', { type: 'button', class: `knopf ${klasse}`, onclick, ...attribute }, text);

// Namen an den vier Rändern, jeweils lesbar für die Person, die dort sitzt.
// seite: 0 unten, 1 links, 2 oben, 3 rechts (im Uhrzeigersinn um den Tisch).
export function tischrand(plaetze, beiTipp = null) {
  const n = plaetze.length;
  return [0, 1, 2, 3].map((seite) => {
    const lage = (p) => ((p.platz / n) * 4 - seite + 6) % 4;
    const leute = plaetze.filter((p) => p.seite === seite && p.lebt !== false).sort((a, b) => lage(b) - lage(a));
    return h('div', { class: `rand rand-${seite}` }, leute.map((p) => (beiTipp
      ? h('button', { type: 'button', class: 'randname', onclick: () => beiTipp(p) }, p.name)
      : h('span', { class: 'randname' }, p.name))));
  });
}

export function regler(name, wert, beiAenderung) {
  const eingabe = h('input', { type: 'range', min: 0, max: 100, value: Math.round(wert * 100), 'aria-label': name, oninput: () => beiAenderung(eingabe.value / 100) });
  return h('label', { class: 'regler' }, h('span', {}, name), eingabe);
}

export class Ansicht {
  constructor({ buehne, ebene, beiMenue, einstellungen, beiLautstaerke }) {
    Object.assign(this, { buehne, ebene, beiMenue, einstellungen, beiLautstaerke });
    this.sperreBis = 0;
    this.grunddrehung = 0;
    this.nachdreh = 0;
    // Kurz nach jedem Bildwechsel zählt kein Tippen. Das fängt Doppeltipper ab.
    const pruefe = (e) => {
      if (performance.now() < this.sperreBis) { e.stopPropagation(); e.preventDefault(); }
    };
    ['click', 'pointerdown'].forEach((art) => document.addEventListener(art, pruefe, true));
  }

  // ---------- Grundgerüst ----------

  sperre(ms = 450) { this.sperreBis = performance.now() + ms; }

  thema(name) {
    document.documentElement.dataset.thema = name;
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', THEMENFARBE[name]);
  }

  #drehe() {
    const grad = (this.grunddrehung + this.nachdreh) % 360;
    this.buehne.style.setProperty('--dreh', `${grad}deg`);
    this.buehne.classList.toggle('quer', grad % 180 !== 0);
  }

  nachgedreht() { return this.nachdreh; }

  zeige(thema, inhalt, { drehung = 0, sperre = 450 } = {}) {
    this.thema(thema);
    this.grunddrehung = drehung;
    this.#drehe();
    this.buehne.replaceChildren(inhalt);
    this.sperre(sperre);
  }

  #notfallknopf() {
    let wecker = null;
    const stopp = () => { clearTimeout(wecker); wecker = null; el.classList.remove('haelt'); };
    const start = (e) => {
      if (e.type === 'keydown' && (e.repeat || !['Enter', ' '].includes(e.key))) return;
      stopp();
      el.classList.add('haelt');
      wecker = setTimeout(() => { stopp(); this.beiMenue(); }, 2000);
    };
    const el = h('button', {
      type: 'button', class: 'ecke notfall', 'aria-label': 'Notfallmenü, zwei Sekunden halten', onpointerdown: start, onpointerup: stopp, onpointerleave: stopp, onpointercancel: stopp, onkeydown: start, onkeyup: stopp,
    }, h('span', { class: 'punkte' }, '•••'));
    return el;
  }

  // Kopf mit Titel, Inhalt, Fuß mit Knöpfen. `drehbar` zeigt den Knopf zum Nachdrehen.
  schirm({ titel, text, inhalt = [], fuss = [], drehbar = false, klasse = '' }) {
    const drehen = drehbar && this.einstellungen().drehen
      ? h('button', { type: 'button', class: 'ecke', 'aria-label': 'Bild drehen', html: drehpfeil, onclick: () => { this.nachdreh = (this.nachdreh + 90) % 360; this.#drehe(); this.sperre(200); } })
      : h('span', { class: 'ecke' });
    return h('section', { class: `schirm ${klasse}` },
      h('header', { class: 'kopf' }, drehen, h('div', { class: 'titel' }, titel && h('h1', {}, titel), text && h('p', {}, text)), this.#notfallknopf()),
      h('div', { class: 'inhalt' }, inhalt),
      h('footer', { class: 'fuss' }, fuss));
  }

  // Wartet auf eine Antwort und bricht sauber ab, wenn die Phase unterbrochen wird.
  frage(signal, bau) {
    return new Promise((ok, nein) => {
      if (signal?.aborted) { nein(new Abbruch()); return; }
      const abbruch = () => nein(new Abbruch());
      signal?.addEventListener('abort', abbruch, { once: true });
      let offen = true;
      bau((wert) => {
        if (!offen) return;
        offen = false;
        signal?.removeEventListener('abort', abbruch);
        ok(wert);
      });
    });
  }

  schwarz() {
    this.nachdreh = 0;
    this.zeige('schwarz', h('section', { class: 'schirm' }, h('header', { class: 'kopf' }, h('span', { class: 'ecke' }), h('div'), this.#notfallknopf())), { sperre: 0 });
  }

  leere() {
    this.nachdreh = 0;
    this.grunddrehung = 0;
    this.#drehe();
    this.buehne.replaceChildren();
  }

  // ---------- Auswahl von Personen ----------

  #gitter(eintraege, beiTipp) {
    const knoepfe = new Map();
    const gitter = h('div', { class: `gitter ${eintraege.length > 12 ? 'viele' : ''} ${eintraege.length > 20 ? 'sehrviele' : ''} ${eintraege.length <= 4 ? 'wenige' : ''}` }, eintraege.map((p) => {
      const b = h('button', { type: 'button', class: `wahl ${p.klasse ?? ''}`, 'aria-pressed': 'false', onclick: () => beiTipp(p.id) }, p.name);
      knoepfe.set(p.id, b);
      return b;
    }));
    return { gitter, markiere: (ids) => knoepfe.forEach((b, id) => b.setAttribute('aria-pressed', String(ids.includes(id)))) };
  }

  personenwahl({ thema, titel, text, personen, anzahl = 1, gesperrt = [], drehung = 0, knopf: beschriftung = 'Bestätigen' }, signal) {
    return this.frage(signal, (fertig) => {
      let wahl = [];
      const bestaetigen = knopf(beschriftung, () => fertig(wahl), 'haupt', { disabled: true });
      const { gitter, markiere } = this.#gitter(personen, (id) => {
        if (gesperrt.includes(id)) return; // bewusst ohne Reaktion
        if (wahl.includes(id)) wahl = wahl.filter((x) => x !== id);
        else wahl = [...wahl, id].slice(-anzahl);
        markiere(wahl);
        bestaetigen.disabled = wahl.length !== anzahl;
      });
      this.zeige(thema, this.schirm({ titel, text, inhalt: gitter, fuss: bestaetigen, drehbar: thema === 'nacht' }), { drehung });
    });
  }

  // ---------- Umlauf ----------

  uebergabe({ name, nr, von }, signal) {
    return this.frage(signal, (fertig) => this.zeige('abend', this.schirm({
      klasse: 'mitte',
      inhalt: [h('p', { class: 'leise' }, 'Gib das Handy an'), h('p', { class: 'riesig' }, name), h('p', { class: 'leise klein' }, `${nr} von ${von}`)],
      fuss: knopf(`Ich bin ${name}`, () => fertig(), 'haupt'),
    }), { sperre: 700 }));
  }

  rolleEingeben({ name, rollen }, signal) {
    return this.frage(signal, (fertig) => {
      let wahl = null;
      const weiter = knopf('Bestätigen und weitergeben', () => fertig(wahl), 'haupt', { disabled: true });
      const { gitter, markiere } = this.#gitter(rollen.map((r) => ({ id: r, name: ROLLENNAME[r] })), (r) => {
        wahl = r;
        markiere([r]);
        weiter.disabled = false;
      });
      gitter.classList.add('einspaltig');
      this.zeige('abend', this.schirm({ titel: name, text: 'Welche Karte hast du?', inhalt: gitter, fuss: weiter }));
    });
  }

  // Inhalt nur sichtbar, solange der Finger liegt. Von der Seite sieht alles gleich aus.
  #halten({ titel, text, zeilen, klasse = '' }, signal) {
    return this.frage(signal, (fertig) => {
      let begonnen = false;
      const weiter = knopf('Weitergeben', () => fertig(), 'haupt', { disabled: true });
      const feld = h('button', { type: 'button', class: `halten ${klasse}` });
      const verdeckt = () => { feld.classList.remove('offen'); feld.replaceChildren(h('span', { class: 'aufforderung' }, 'Halten zum Lesen')); };
      const offen = (e) => {
        if (e.type === 'keydown' && (e.repeat || !['Enter', ' '].includes(e.key))) return;
        e.preventDefault();
        if (e.pointerId !== undefined) { try { feld.setPointerCapture(e.pointerId); } catch { /* egal */ } }
        feld.classList.add('offen');
        feld.replaceChildren(...zeilen.map((z, i) => h('span', { class: `zeile-${i + 1}` }, z)));
        if (!begonnen) {
          begonnen = true;
          // Für alle gleich lange, damit die Lesezeit nichts verrät.
          setTimeout(() => { weiter.disabled = false; }, this.haltezeit ?? 3500);
        }
      };
      feld.addEventListener('pointerdown', offen);
      feld.addEventListener('keydown', offen);
      ['pointerup', 'pointercancel', 'lostpointercapture', 'keyup', 'blur'].forEach((art) => feld.addEventListener(art, verdeckt));
      verdeckt();
      this.zeige('abend', this.schirm({ titel, text, inhalt: feld, fuss: weiter }));
    });
  }

  rolleZeigen({ name, rolle }, signal) {
    return this.#halten({ titel: name, text: 'Schirm das Display mit der Hand ab.', zeilen: [ROLLENNAME[rolle], ROLLENHILFE[rolle]] }, signal);
  }

  liebeZeigen({ name, partner }, signal) {
    // Gleiche Zeilenzahl und ähnliche Länge, damit von der Seite beides gleich aussieht.
    const zeilen = partner
      ? ['Du bist verliebt in', `${partner}.`, 'Ihr dürft nicht gegeneinander stimmen.']
      : ['Du bist in niemanden', 'verliebt.', 'Du darfst gegen alle am Tisch stimmen.'];
    return this.#halten({ titel: name, text: 'Schirm das Display mit der Hand ab.', zeilen, klasse: 'liebe' }, signal);
  }

  umlaufFehler({ nachpruefung, verteilung, anzahl, tote, rollen }, signal) {
    return this.frage(signal, (fertig) => {
      const start = () => this.zeige('abend', this.schirm({
        klasse: 'mitte',
        titel: 'Eine Eingabe passt nicht',
        inhalt: h('p', {}, 'Schaut alle noch einmal auf eure Karte. Das Handy geht danach noch einmal reihum.'),
        fuss: [
          knopf('Umlauf neu starten', () => fertig({ typ: 'weiter' }), 'haupt'),
          nachpruefung
            ? knopf('Karte stimmt nicht', () => this.#korrektur(tote, rollen, start, fertig), 'neben')
            : knopf('Kartenauswahl prüfen', auswahl, 'neben'),
        ],
      }));
      const auswahl = () => {
        const neu = { ...verteilung };
        const ok = knopf('So liegen die Karten', () => fertig({ typ: 'verteilung', verteilung: neu }), 'haupt');
        this.zeige('abend', this.schirm({
          titel: 'Welche Karten sind im Spiel?',
          inhalt: rollenliste(neu, anzahl, () => { ok.disabled = !verteilungGueltig(neu, anzahl); }),
          fuss: [ok, knopf('Zurück', start, 'neben')],
        }));
      };
      start();
    });
  }

  // ---------- Nacht ----------

  tischmitte({ nacht, erste, drehen, haende, klopfen, plaetze }, signal) {
    return this.frage(signal, (fertig) => {
      const punkte = [
        drehen && 'Die Namen am Rand zeigen zu ihren Plätzen.',
        haende && 'Eine Hand liegt neben dem Handy und bleibt dort.',
        klopfen && 'Mit der anderen klopft ihr leise auf den Oberschenkel.',
        'Nachts hebt niemand das Handy hoch.',
      ].filter(Boolean);
      this.zeige('abend', this.schirm({
        klasse: `mitte tischmitte ${drehen ? 'mitrand' : ''}`,
        inhalt: [
          drehen && tischrand(plaetze),
          h('p', { class: 'leise klein' }, `Nacht ${nacht}`),
          h('h1', {}, 'Handy in die Mitte'),
          h('ul', { class: 'punkte-liste' }, (erste || nacht < 3 ? punkte : punkte.slice(0, 1)).map((p) => h('li', {}, p))),
          knopf('Alle bereit', () => fertig(), 'haupt'),
        ],
      }), { sperre: 700 });
    });
  }

  nachtknopf({ drehung, titel, knopf: text }, signal) {
    return this.frage(signal, (fertig) => this.zeige('nacht', this.schirm({ titel, drehbar: true, fuss: knopf(text, () => fertig(), 'haupt') }), { drehung }));
  }

  ergebnis({ drehung, name, rolle }, signal) {
    return this.frage(signal, (fertig) => this.zeige('nacht', this.schirm({
      klasse: 'mitte',
      drehbar: true,
      inhalt: [h('p', { class: 'leise' }, name), h('p', { class: 'riesig' }, ROLLENNAME[rolle])],
      fuss: knopf('Verstanden', () => fertig(), 'haupt'),
    }), { drehung }));
  }

  hexe({ drehung, opfer, heil, gift, personen }, signal) {
    return this.frage(signal, (fertig) => {
      let heilen = null;
      let ziel = null; // null = noch offen, 'niemand' oder ID
      const ende = () => fertig({ heilen: heilen === true, gift: typeof ziel === 'number' ? ziel : null });

      const heilschritt = () => {
        const weiter = knopf(gift ? 'Weiter' : 'Bestätigen', gift ? giftschritt : ende, 'haupt', { disabled: heil && heilen === null });
        const { gitter, markiere } = this.#gitter([{ id: true, name: 'Retten' }, { id: false, name: 'Nicht retten' }], (w) => {
          heilen = w;
          markiere([w]);
          weiter.disabled = false;
        });
        if (heilen !== null) markiere([heilen]);
        this.zeige('nacht', this.schirm({
          drehbar: true,
          klasse: 'mitte unten',
          inhalt: [
            h('p', { class: 'leise' }, 'Diese Nacht trifft es'),
            h('p', { class: 'riesig' }, opfer ?? 'niemanden'),
            heil ? gitter : h('p', { class: 'leise' }, 'Dein Heiltrank ist verbraucht.'),
          ],
          fuss: weiter,
        }), { drehung });
      };

      const giftschritt = () => {
        const bestaetigen = knopf('Bestätigen', ende, 'haupt', { disabled: ziel === null });
        const { gitter, markiere } = this.#gitter([{ id: 'niemand', name: 'Niemanden', klasse: 'breit' }, ...personen], (id) => {
          ziel = id;
          markiere([id]);
          bestaetigen.disabled = false;
        });
        if (ziel !== null) markiere([ziel]);
        this.zeige('nacht', this.schirm({ titel: 'Wen vergiften?', drehbar: true, inhalt: gitter, fuss: h('div', { class: 'paar' }, knopf('Zurück', heilschritt, 'neben'), bestaetigen) }), { drehung });
      };
      heilschritt();
    });
  }

  augenZu({ drehung, haende }) {
    this.zeige('nacht', this.schirm({ klasse: 'mitte', inhalt: h('p', { class: 'leise' }, haende ? 'Augen zu. Die Hand bleibt liegen.' : 'Augen zu.') }), { drehung });
  }

  // ---------- Tag ----------

  sonnenaufgang() {
    this.zeige('tag', h('section', { class: 'schirm vollbild' }, h('div', { class: 'landschaft', html: sonne() }), h('header', { class: 'kopf' }, h('span', { class: 'ecke' }), h('div'), this.#notfallknopf())));
  }

  #korrektur(tote, rollen, zurueck, fertig) {
    const rolleWaehlen = (person) => {
      let wahl = null;
      const ok = knopf('Rolle ändern', () => fertig({ typ: 'korrektur', id: person.id, rolle: wahl }), 'haupt', { disabled: true });
      const { gitter, markiere } = this.#gitter(rollen.map((r) => ({ id: r, name: ROLLENNAME[r] })), (r) => { wahl = r; markiere([r]); ok.disabled = r === person.rolle; });
      gitter.classList.add('einspaltig');
      this.zeige('tag', this.schirm({ titel: `Welche Karte hatte ${person.name}?`, inhalt: gitter, fuss: [ok, knopf('Zurück', zurueck, 'neben')] }));
    };
    if (tote.length === 1) { rolleWaehlen(tote[0]); return; }
    const { gitter } = this.#gitter(tote, (id) => rolleWaehlen(tote.find((t) => t.id === id)));
    this.zeige('tag', this.schirm({ titel: 'Wessen Karte stimmt nicht?', inhalt: gitter, fuss: knopf('Zurück', zurueck, 'neben') }));
  }

  tote({ anlass, tote, korrigierbar, rollen }, signal) {
    const titel = {
      morgen: tote.length ? 'Heute wachen nicht alle auf' : 'Alle haben überlebt', dorf: 'Das Urteil', jaeger: 'Der letzte Schuss',
    }[anlass];
    return this.frage(signal, (fertig) => {
      const start = () => this.zeige('tag', this.schirm({
        titel,
        klasse: tote.length ? 'mitte' : 'vollbild ruhig',
        inhalt: tote.length === 0 ? h('div', { class: 'landschaft', html: sonne() }) : tote.map((t) => h('article', { class: 'grab' },
          h('p', { class: 'riesig' }, t.name),
          t.kummer && h('p', { class: 'leise' }, 'stirbt an gebrochenem Herzen'),
          t.rolle && h('p', { class: 'rolle' }, ROLLENNAME[t.rolle]))),
        fuss: [knopf('Weiter', () => fertig({ typ: 'weiter' }), 'haupt'), korrigierbar && knopf('Karte stimmt nicht', () => this.#korrektur(tote, rollen, start, fertig), 'neben')],
      }), { sperre: 700 });
      start();
    });
  }

  bereit({ titel, text, knopf: beschriftung, hauptmann }, signal) {
    return this.frage(signal, (fertig) => this.zeige('tag', this.schirm({
      titel, klasse: 'mitte', inhalt: [h('p', { class: 'gross' }, text), hauptmann && h('p', { class: 'leise' }, `Die Stimme von ${hauptmann} zählt doppelt.`)], fuss: knopf(beschriftung, () => fertig(), 'haupt'),
    }), { sperre: 700 }));
  }

  zahl(wert) {
    this.zeige('tag', this.schirm({ klasse: 'mitte', inhalt: h('p', { class: `countdown ${wert.length > 2 ? 'wort' : ''}` }, wert) }));
  }

  diskussion({ tag, rest, hauptmann, lebende }, signal) {
    let pausiert = false;
    const gesamt = this.einstellungen().minuten * 60000;
    const uhr = h('p', { class: 'uhr', role: 'timer' });
    const lauf = sonnenlauf();
    const zeigeRest = (ms) => {
      const s = Math.ceil(ms / 1000);
      uhr.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      lauf.setze(1 - ms / gesamt);
    };
    const fertig = this.frage(signal, (ok) => {
      const pause = knopf('Uhr anhalten', () => {
        pausiert = !pausiert;
        pause.textContent = pausiert ? 'Uhr weiterlaufen lassen' : 'Uhr anhalten';
        uhr.classList.toggle('steht', pausiert);
      }, 'neben');
      this.zeige('tag', this.schirm({
        titel: `Tag ${tag}`,
        text: [`${lebende} leben noch`, hauptmann && `Hauptmann: ${hauptmann}`].filter(Boolean).join(' · '),
        klasse: 'mitte diskussion',
        inhalt: [lauf.svg, uhr],
        fuss: [knopf('Zur Abstimmung', () => ok(), 'haupt'), pause],
      }), { sperre: 700 });
    });
    zeigeRest(rest);
    return { fertig, zeigeRest, pausiert: () => pausiert };
  }

  abstimmung({ personen, hauptmann, stichwahl }, signal) {
    return this.frage(signal, (fertig) => {
      const nochmal = knopf('Nochmal zählen', () => fertig({ typ: 'nochmal' }), 'neben');
      const hinweis = hauptmann ? `Die Stimme von ${hauptmann} zählt doppelt.` : null;
      const einer = () => {
        let wahl = null;
        const ok = knopf('Bestätigen', () => fertig(wahl === 'gleich' ? { typ: 'gleichstand' } : { typ: 'urteil', id: wahl }), 'haupt', { disabled: true });
        const eintraege = stichwahl ? [...personen, { id: 'gleich', name: 'Wieder Gleichstand', klasse: 'breit' }] : personen;
        const { gitter, markiere } = this.#gitter(eintraege, (id) => { wahl = id; markiere([id]); ok.disabled = false; });
        this.zeige('tag', this.schirm({
          titel: 'Wer hat die meisten Stimmen?', text: hinweis, inhalt: gitter, fuss: [ok, h('div', { class: 'paar' }, nochmal, !stichwahl && knopf('Gleichstand', mehrere, 'neben'))],
        }));
      };
      const mehrere = () => {
        let wahl = [];
        const ok = knopf('Bestätigen', () => fertig({ typ: 'gleichstand', ids: wahl }), 'haupt', { disabled: true });
        const { gitter, markiere } = this.#gitter(personen, (id) => {
          wahl = wahl.includes(id) ? wahl.filter((x) => x !== id) : [...wahl, id];
          markiere(wahl);
          ok.disabled = wahl.length < 2;
        });
        this.zeige('tag', this.schirm({ titel: 'Wer liegt gleichauf?', text: 'Tippe alle mit den meisten Stimmen an.', inhalt: gitter, fuss: [ok, knopf('Zurück', einer, 'neben')] }));
      };
      einer();
    });
  }

  ende(z, signal) {
    const name = (id) => z.spieler[id].name;
    const titel = { dorf: 'Das Dorf gewinnt', woelfe: 'Die Werwölfe gewinnen', verliebte: 'Die Verliebten gewinnen', niemand: 'Niemand gewinnt' }[z.ergebnis];
    return this.frage(signal, (fertig) => this.zeige(z.ergebnis === 'dorf' ? 'tag' : 'abend', this.schirm({
      titel,
      klasse: 'ende',
      inhalt: [
        h('ul', { class: 'aufloesung' }, z.spieler.map((p) => h('li', { class: p.lebt ? '' : 'tot' },
          h('span', {}, p.name), h('span', { class: 'rolle' }, ROLLENNAME[p.rolle] + (z.verliebte?.includes(p.id) ? ', verliebt' : ''))))),
        h('h2', {}, 'Was wirklich geschah'),
        chronik(z, name).map(([wann, saetze]) => h('div', { class: 'kapitel' }, h('h3', {}, wann), h('ul', {}, saetze.map((s) => h('li', {}, s))))),
      ],
      fuss: [knopf('Nochmal mit derselben Runde', () => fertig('nochmal'), 'haupt'), knopf('Zum Start', () => fertig('start'), 'neben')],
    }), { sperre: 700 }));
  }

  // ---------- Ebenen über dem Spiel ----------

  #ebene(nacht, inhalt) {
    this.thema(nacht ? 'nacht' : 'abend');
    this.ebene.replaceChildren(inhalt);
    this.ebene.hidden = false;
    this.sperre();
  }

  #schliesse(ok, antwort) {
    this.ebene.hidden = true;
    this.ebene.replaceChildren();
    ok(antwort);
  }

  pause({ nacht }) {
    return new Promise((ok) => {
      this.#ebene(nacht, h('section', { class: 'schirm mitte' }, h('div', { class: 'inhalt' }, h('h1', {}, 'Pause'), h('p', { class: 'leise' }, 'Die aktuelle Phase beginnt gleich neu.')),
        h('footer', { class: 'fuss' }, knopf('Spiel fortsetzen', () => this.#schliesse(ok, 'weiter'), 'haupt'))));
    });
  }

  menue({ nacht }) {
    return new Promise((ok) => {
      const e = this.einstellungen();
      let sicher = false;
      const abbrechen = knopf('Spiel abbrechen', () => {
        if (sicher) { this.#schliesse(ok, 'abbrechen'); return; }
        sicher = true;
        abbrechen.textContent = 'Wirklich abbrechen? Der Spielstand geht verloren.';
        this.sperre(800);
      }, 'neben gefahr');
      this.#ebene(nacht, h('section', { class: 'schirm mitte' },
        h('div', { class: 'inhalt' }, h('h1', {}, 'Pause'),
          regler('Stimme', e.stimme, (w) => this.beiLautstaerke('stimme', w)),
          regler('Hintergrund', e.hintergrund, (w) => this.beiLautstaerke('hintergrund', w))),
        h('footer', { class: 'fuss' },
          knopf('Weiterspielen', () => this.#schliesse(ok, 'weiter'), 'haupt'),
          knopf('Phase wiederholen', () => this.#schliesse(ok, 'wiederholen'), 'neben'),
          abbrechen)));
    });
  }
}

// ---------- Bausteine, die auch die Vorbereitung nutzt ----------

// Plus/Minus pro Rolle. Dorfbewohner füllen immer auf, so stimmt die Summe von selbst.
export function rollenliste(verteilung, anzahl, beiAenderung = () => {}) {
  const liste = h('ul', { class: 'rollenliste' });
  const fuelle = () => { verteilung.dorf = 0; verteilung.dorf = Math.max(0, anzahl - summe(verteilung)); };
  const zeichne = () => {
    liste.replaceChildren(...ROLLEN.map((r) => {
      const aendere = (d) => { verteilung[r] += d; fuelle(); zeichne(); beiAenderung(); };
      const hoechstens = r === 'wolf' ? anzahl - 1 : 1;
      return h('li', {},
        h('div', { class: 'rollentext' }, h('strong', {}, ROLLENNAME[r]), h('span', { class: 'leise klein' }, r === 'dorf' ? 'Füllt die Runde auf.' : ROLLENHILFE[r])),
        r === 'dorf'
          ? h('span', { class: 'anzahl fest' }, String(verteilung[r]))
          : h('div', { class: 'zaehler' },
            h('button', { type: 'button', 'aria-label': `${ROLLENNAME[r]} weniger`, disabled: verteilung[r] <= (r === 'wolf' ? 1 : 0), onclick: () => aendere(-1) }, '−'),
            h('span', { class: 'anzahl' }, String(verteilung[r])),
            h('button', { type: 'button', 'aria-label': `${ROLLENNAME[r]} mehr`, disabled: verteilung[r] >= hoechstens || verteilung.dorf < 1, onclick: () => aendere(1) }, '+')));
    }));
  };
  zeichne();
  return liste;
}

function chronik(z, name) {
  const kapitel = new Map();
  const ursache = {
    woelfe: (n) => `${n} wird von den Werwölfen geholt.`,
    gift: (n) => `${n} stirbt am Gift der Hexe.`,
    kummer: (n) => `${n} stirbt aus Liebeskummer.`,
    jaeger: (n) => `${n} wird vom Jäger mitgerissen.`,
    dorf: (n) => `${n} wird vom Dorf verurteilt.`,
  };
  for (const c of z.chronik) {
    const wann = `${!c.zeit ? 'Nacht' : c.zeit === 'morgen' && c.typ === 'tod' && c.ursache !== 'jaeger' ? 'Nacht' : 'Tag'} ${c.nacht}`;
    const satz = {
      amor: () => `Amor verbindet ${name(c.wer[0])} und ${name(c.wer[1])}.`,
      seherin: () => `Die Seherin sieht ${name(c.wer)}: ${ROLLENNAME[c.rolle]}.`,
      opfer: () => `Die Werwölfe wählen ${name(c.wer)}.`,
      heil: () => `Die Hexe rettet ${name(c.wer)}.`,
      gift: () => `Die Hexe vergiftet ${name(c.wer)}.`,
      hauptmann: () => `${name(c.wer)} wird Hauptmann.`,
      niemand: () => 'Gleichstand, niemand stirbt.',
      tod: () => ursache[c.ursache](name(c.wer)),
    }[c.typ]();
    if (!kapitel.has(wann)) kapitel.set(wann, []);
    kapitel.get(wann).push(satz);
  }
  return [...kapitel];
}
