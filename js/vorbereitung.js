// Alles vor dem Spiel: Runde, Sitzplan, Karten, Regeln, Checkliste.

import {
  MIN_SPIELER, MAX_SPIELER, ROLLENNAME, rollenImSpiel, verteilungGueltig, vorschlag,
} from './logik.js';
import { h, knopf, regler, rollenliste, tischrand } from './ansicht.js';
import { wald } from './bilder.js';

const SCHRITTE = ['spieler', 'sitzplan', 'rollen', 'regeln', 'checkliste'];

export class Vorbereitung {
  constructor({ ansicht, ton, speicher, einstellungen, setze }) {
    Object.assign(this, { ansicht, ton, speicher, einstellungen, setze });
    this.runde = speicher.ladeRunde();
  }

  // Liefert { typ: 'fortsetzen' } oder { typ: 'neu', spieler, verteilung, optionen }.
  zeige(schritt = 'start') {
    return new Promise((ok) => {
      this.fertig = ok;
      this.gehe(schritt);
    });
  }

  gehe(schritt) {
    this.ton.hintergrund('aus');
    this[schritt]();
  }

  aktive() { return this.runde.filter((p) => p.aktiv !== false); }

  // Ohne Angabe verteilt sich die Runde gleichmäßig um den Tisch.
  plaetze() {
    const da = this.aktive();
    return da.map((p, i) => ({ name: p.name, platz: i, seite: p.seite ?? Math.round((i / da.length) * 4) % 4, person: p }));
  }

  verteilung() {
    const n = this.aktive().length;
    const gemerkt = this.einstellungen().verteilung;
    return gemerkt && verteilungGueltig(gemerkt, n) ? { ...gemerkt } : vorschlag(n);
  }

  sichereRunde() { this.speicher.sichereRunde(this.runde); }

  schirm(schritt, { titel, text, inhalt, fuss, klasse = '' }) {
    const i = SCHRITTE.indexOf(schritt);
    const zurueck = () => this.gehe(i <= 0 ? 'start' : SCHRITTE[i - 1]);
    const alt = this.ansicht.buehne.querySelector('.inhalt');
    const gleicher = this.ansicht.buehne.querySelector(`[data-schritt=${schritt}]`);
    const stand = gleicher ? alt.scrollTop : 0;
    const el = h('section', { class: `schirm ${klasse}`, 'data-schritt': schritt },
      h('header', { class: 'kopf' },
        h('button', { type: 'button', class: 'ecke', 'aria-label': 'Zurück', onclick: zurueck }, '‹'),
        h('div', { class: 'titel' }, h('h1', {}, titel), text && h('p', {}, text)),
        h('span', { class: 'ecke schrittzahl' }, `${i + 1}/${SCHRITTE.length}`)),
      h('div', { class: 'inhalt' }, inhalt),
      h('footer', { class: 'fuss' }, fuss));
    this.ansicht.zeige('abend', el, { sperre: gleicher ? 0 : 350 });
    el.querySelector('.inhalt').scrollTop = stand;
  }

  // ---------- Start ----------

  start() {
    const spiel = this.speicher.ladeSpiel();
    this.ansicht.zeige('abend', h('section', { class: 'schirm vollbild start' },
      h('div', { class: 'landschaft', html: wald() }),
      h('div', { class: 'inhalt' }, h('h1', { class: 'marke' }, 'Rudelnacht'), h('p', {}, 'Der Erzähler für eure Werwolf-Runde. Alle spielen mit.')),
      h('footer', { class: 'fuss' },
        spiel && knopf('Spiel fortsetzen', () => this.fertig({ typ: 'fortsetzen' }), 'haupt'),
        knopf('Neue Runde', () => this.gehe('spieler'), spiel ? 'neben' : 'haupt'))));
  }

  // ---------- 1 Spieler ----------

  spieler() {
    let meldung = '';
    const zeichne = (fokus = false) => {
      const n = this.aktive().length;
      const eingabe = h('input', { type: 'text', maxlength: 14, placeholder: 'Name', 'aria-label': 'Name', autocomplete: 'off', autocapitalize: 'words', enterkeyhint: 'done' });
      const dazu = (e) => {
        e.preventDefault();
        const name = eingabe.value.trim().replace(/\s+/g, ' ');
        if (!name) return;
        meldung = '';
        if (this.runde.some((p) => p.name.toLowerCase() === name.toLowerCase())) meldung = `${name} ist schon dabei.`;
        else if (n >= MAX_SPIELER) meldung = `Mehr als ${MAX_SPIELER} Personen gehen nicht.`;
        else { this.runde.push({ name, aktiv: true, seite: null }); this.sichereRunde(); }
        zeichne(true);
      };
      const tausche = (i, j) => { [this.runde[i], this.runde[j]] = [this.runde[j], this.runde[i]]; this.sichereRunde(); zeichne(); };
      const liste = h('ul', { class: 'spielerliste' }, this.runde.map((p, i) => h('li', { class: p.aktiv === false ? 'aus' : '' },
        this.bearbeiten
          ? [h('span', { class: 'name' }, p.name),
            h('button', { type: 'button', 'aria-label': `${p.name} nach oben`, disabled: i === 0, onclick: () => tausche(i, i - 1) }, '↑'),
            h('button', { type: 'button', 'aria-label': `${p.name} nach unten`, disabled: i === this.runde.length - 1, onclick: () => tausche(i, i + 1) }, '↓'),
            h('button', { type: 'button', 'aria-label': `${p.name} entfernen`, onclick: () => { this.runde.splice(i, 1); this.sichereRunde(); zeichne(); } }, '×')]
          : h('button', {
            type: 'button', class: 'schalter', role: 'switch', 'aria-checked': String(p.aktiv !== false), onclick: () => { p.aktiv = p.aktiv === false; this.sichereRunde(); zeichne(); },
          }, h('span', { class: 'name' }, p.name), h('i', {})))));
      this.schirm('spieler', {
        titel: 'Wer spielt mit?',
        text: 'Im Uhrzeigersinn, so wie ihr sitzt.',
        inhalt: [
          h('form', { class: 'eingabe', onsubmit: dazu }, eingabe, h('button', { type: 'submit' }, 'Dazu')),
          meldung && h('p', { class: 'meldung', role: 'alert' }, meldung),
          liste,
          this.runde.length > 1 && h('button', { type: 'button', class: 'textknopf', onclick: () => { this.bearbeiten = !this.bearbeiten; zeichne(); } }, this.bearbeiten ? 'Fertig sortiert' : 'Reihenfolge ändern oder entfernen'),
        ],
        fuss: knopf(n < MIN_SPIELER ? `Noch ${MIN_SPIELER - n} ${MIN_SPIELER - n === 1 ? 'Person' : 'Personen'} nötig` : `Weiter mit ${n} Personen`, () => { this.bearbeiten = false; this.gehe('sitzplan'); }, 'haupt', { disabled: n < MIN_SPIELER || n > MAX_SPIELER }),
      });
      if (fokus) this.ansicht.buehne.querySelector('.eingabe input').focus();
    };
    zeichne();
  }

  // ---------- 2 Sitzplan ----------

  sitzplan() {
    const zeichne = () => this.schirm('sitzplan', {
      klasse: 'sitzplan',
      titel: 'Wer sitzt wo?',
      text: 'So dreht sich das Bild nachts von selbst zur richtigen Person.',
      inhalt: h('div', { class: 'tisch' },
        tischrand(this.plaetze(), (p) => { p.person.seite = (p.seite + 1) % 4; this.sichereRunde(); zeichne(); }),
        h('div', { class: 'tischhandy' }, h('span', {}, 'Handy')),
      ),
      fuss: [
        h('p', { class: 'leise klein' }, 'Tippe einen Namen an, um ihn eine Seite weiterzusetzen.'),
        knopf('Passt so', () => this.gehe('rollen'), 'haupt'),
      ],
    });
    zeichne();
  }

  // ---------- 3 Rollen ----------

  rollen() {
    const n = this.aktive().length;
    const v = this.verteilung();
    const merke = () => this.setze({ verteilung: { ...v } });
    this.schirm('rollen', {
      titel: 'Welche Karten?',
      text: `${n} Karten für ${n} Personen`,
      inhalt: rollenliste(v, n, merke),
      fuss: [
        knopf('Weiter', () => { merke(); this.gehe('regeln'); }, 'haupt'),
        knopf('Vorschlag wiederherstellen', () => { this.setze({ verteilung: null }); this.gehe('rollen'); }, 'neben'),
      ],
    });
  }

  // ---------- 4 Regeln ----------

  regeln() {
    const e = this.einstellungen();
    const schalter = (name, titel, text) => h('li', {}, h('button', {
      type: 'button', class: 'schalter', role: 'switch', 'aria-checked': String(e[name]), onclick: () => { this.setze({ [name]: !e[name] }); this.regeln(); },
    }, h('span', {}, h('strong', {}, titel), h('span', { class: 'leise klein' }, text)), h('i', {})));
    const modus = (wert, titel, text) => h('button', { type: 'button', class: 'wahl', 'aria-pressed': String(e.modus === wert), onclick: () => { this.setze({ modus: wert }); this.regeln(); } }, h('strong', {}, titel), h('span', { class: 'klein' }, text));
    const minuten = (d) => { this.setze({ minuten: Math.min(15, Math.max(1, e.minuten + d)) }); this.regeln(); };
    this.schirm('regeln', {
      titel: 'Wie spielt ihr?',
      inhalt: [
        h('div', { class: 'gitter wenige modus' }, modus('karten', 'Echte Karten', 'Ihr teilt aus'), modus('app', 'App verteilt', 'Ohne Karten')),
        h('h2', {}, 'Ruhige Nacht'),
        h('ul', { class: 'schalterliste' },
          schalter('drehen', 'Bild dreht sich mit', 'Niemand muss das Handy anfassen oder drehen.'),
          schalter('haende', 'Hände in der Mitte', 'Alle legen eine Hand ans Handy, die ganze Nacht.'),
          schalter('klopfen', 'Klopfmodus', 'Alle klopfen leise auf den Oberschenkel.')),
        h('h2', {}, 'Regeln'),
        h('ul', { class: 'schalterliste' },
          schalter('aufdecken', 'Tote decken auf', 'Aus: Tote Rollen werden zum Schein weiter aufgerufen.'),
          schalter('hauptmann', 'Hauptmann', 'Wird am ersten Tag gewählt, zählt doppelt.'),
          schalter('gleichstandEnde', 'Ende bei Gleichstand', 'Wölfe gewinnen, sobald sie so viele sind wie der Rest.'),
          h('li', { class: 'zeile' }, h('span', {}, h('strong', {}, 'Diskussion'), h('span', { class: 'leise klein' }, 'Minuten pro Tag')),
            h('div', { class: 'zaehler' }, h('button', { type: 'button', 'aria-label': 'Weniger Minuten', disabled: e.minuten <= 1, onclick: () => minuten(-1) }, '−'), h('span', { class: 'anzahl' }, String(e.minuten)), h('button', { type: 'button', 'aria-label': 'Mehr Minuten', disabled: e.minuten >= 15, onclick: () => minuten(1) }, '+')))),
      ],
      fuss: knopf('Weiter', () => this.gehe('checkliste'), 'haupt'),
    });
  }

  // ---------- 5 Checkliste ----------

  checkliste() {
    if (this.aktive().length < MIN_SPIELER) { this.gehe('spieler'); return; }
    const e = this.einstellungen();
    const v = this.verteilung();
    const punkt = (titel, text) => h('li', {}, h('label', {}, h('input', { type: 'checkbox' }), h('span', {}, h('strong', {}, titel), text && h('span', { class: 'leise klein' }, text))));
    const karten = rollenImSpiel(v).map((r) => `${v[r]}× ${ROLLENNAME[r]}`).join(', ');
    const status = h('div', {});
    const zeigeStimmen = () => {
      const { stimmliste } = this.ton;
      status.replaceChildren(...(this.ton.hatStimme()
        ? [stimmliste.length > 1 && !this.ton.aufnahmen.size
          ? h('label', { class: 'regler' }, h('span', {}, 'Sprecher'), h('select', { onchange: (ev) => this.setze({ stimmname: ev.target.value }) },
            h('option', { value: '' }, 'Automatisch'), stimmliste.map((s) => h('option', { value: s.name, selected: s.name === this.einstellungen().stimmname }, s.name))))
          : null].filter(Boolean)
        : [h('div', { class: 'warnung', role: 'alert' }, h('strong', {}, 'Keine deutsche Stimme gefunden'),
          h('p', {}, 'Ohne Stimme kann die App nachts niemanden aufrufen. Android: Einstellungen, „Text-in-Sprache“ suchen, bei Google die Sprache Deutsch installieren. Danach die App neu öffnen.'))]));
    };
    this.ton.beiStimmen = () => { if (status.isConnected) zeigeStimmen(); };
    zeigeStimmen();

    let klangAn = false;
    const klang = knopf('Nachtklang testen', () => {
      klangAn = !klangAn;
      this.ton.hintergrund(klangAn ? 'phase' : 'aus');
      klang.textContent = klangAn ? 'Nachtklang aus' : 'Nachtklang testen';
    }, 'neben');

    this.schirm('checkliste', {
      titel: 'Bevor es dunkel wird',
      inhalt: [
        h('ul', { class: 'checkliste' },
          e.modus === 'karten' && punkt('Karten austeilen', `Genau diese: ${karten}.`),
          punkt('Rückt zusammen', 'Alle erreichen das Handy im Sitzen mit einer Hand. Wer sich nachts strecken muss, verrät sich.'),
          punkt('„Nicht stören“ an'),
          punkt('Tastentöne und Vibration aus'),
          punkt('Helligkeit runter, Medienlautstärke hoch')),
        h('h2', {}, 'Ton'),
        status,
        regler('Stimme', e.stimme, (w) => this.setze({ stimme: w })),
        regler('Hintergrund', e.hintergrund, (w) => { this.setze({ hintergrund: w }); this.ton.lautstaerkeGeaendert(); }),
        h('div', { class: 'paar' }, knopf('Stimme testen', () => this.ton.sage('stimme_test').catch(() => {}), 'neben'), klang),
        h('p', { class: 'leise klein' }, 'Falls etwas klemmt: Die drei Punkte oben rechts zwei Sekunden halten. Das geht auch, wenn das Bild schwarz ist.'),
      ],
      fuss: knopf('Handy reihum geben', () => this.beginne(v), 'haupt'),
    });
  }

  beginne(verteilung) {
    const e = this.einstellungen();
    this.ton.stopp();
    this.fertig({
      typ: 'neu',
      spieler: this.plaetze().map(({ name, seite }) => ({ name, seite })),
      verteilung,
      optionen: { modus: e.modus, aufdecken: e.aufdecken, hauptmann: e.hauptmann, gleichstandEnde: e.gleichstandEnde },
    });
  }
}
