// Reihenfolge innerhalb der Phasen, Ansagen und Wartezeiten.
// Kennt weder DOM noch Audio: Ansicht, Ton und Uhr werden hereingereicht,
// deshalb lässt sich der ganze Ablauf mit Attrappen testen.

import {
  schritt, lebende, person, phaseLeer, rollentraeger, mischen, rollenImSpiel, PHASENROLLE,
} from './logik.js';

// Wird geworfen, wenn eine laufende Phase unterbrochen wird (Menü, Anruf, Abbruch).
export class Abbruch extends Error {}

export const ZEITEN = {
  mindest: 12000, // jede Rollenphase dauert mindestens so lange ...
  streuung: 6000, // ... plus zufällig bis zu so viel
  totMin: 12000, // Scheinaufruf toter Rollen
  totMax: 22000,
  ergebnis: 10000, // Seherin: spätestens dann verschwindet das Ergebnis
  augenZu: 1800, // Hinweis „Augen zu“ nach der Wahl
  nachSchlaf: 4000, // Pause nach „schläft wieder ein“
  schwarzVorAnsage: 500,
  minute: 60000,
};

// tempo < 1 lässt die Zeit schneller laufen (?schnell).
export function echteUhr(tempo = 1) {
  return {
    jetzt: () => Date.now() / tempo,
    warte(ms, signal) {
      return new Promise((ok, nein) => {
        if (signal?.aborted) { nein(new Abbruch()); return; }
        let wecker;
        const stopp = () => { clearTimeout(wecker); nein(new Abbruch()); };
        wecker = setTimeout(() => { signal?.removeEventListener('abort', stopp); ok(); }, Math.max(0, ms * tempo));
        signal?.addEventListener('abort', stopp, { once: true });
      });
    },
  };
}

export class Ablauf {
  constructor({ ansicht, ton, uhr, zufall = Math.random, sichere = () => {}, einstellungen }) {
    Object.assign(this, { ansicht, ton, uhr, zufall, sichere, einstellungen });
    this.z = null;
    this.laeuft = false;
    this.unterbrechung = null;
    this.restzeit = null;
  }

  // Führt das Spiel bis zum Ende. Ergebnis: 'nochmal', 'start' oder 'abgebrochen'.
  // art: 'neu' = Phase beginnt regulär, 'leise' = weiter nach Pause,
  //      'wiederholen' = Phase samt Ansage neu, 'fortsetzen' = nach Neustart der App.
  async spiele(z, art = 'neu') {
    this.z = z;
    this.sichere(z);
    this.laeuft = true;
    this.restzeit = null;
    let ergebnis = null;
    while (ergebnis === null) {
      this.steuerung = new AbortController();
      const vorher = this.z.phase.name;
      try {
        ergebnis = (await this[`phase_${vorher}`](this.steuerung.signal, art)) ?? null;
        art = 'neu';
      } catch (fehler) {
        if (!(fehler instanceof Abbruch)) {
          // Nichts über den Inhalt anzeigen, nur neu ansetzen.
          console.error('Phase wird neu begonnen');
          console.debug(fehler);
          this.unterbrich(() => this.ansicht.pause({ nacht: this.istNacht() }));
        }
      }
      if (this.unterbrechung) {
        const antwort = await this.unterbrechung;
        this.unterbrechung = null;
        if (antwort === 'abbrechen') ergebnis = 'abgebrochen';
        art = antwort === 'wiederholen' ? 'wiederholen' : 'leise';
        if (antwort === 'wiederholen') this.restzeit = null;
      }
    }
    this.laeuft = false;
    this.ton.hintergrund('aus');
    return ergebnis;
  }

  istNacht() { return this.z.tageszeit === 'nacht' && this.z.phase.name !== 'verliebte'; }

  // Bricht die laufende Phase ab. `zeige` liefert, wie es weitergeht.
  unterbrich(zeige) {
    if (!this.laeuft || this.unterbrechung) return;
    this.unterbrechung = Promise.resolve(zeige());
    this.steuerung.abort();
    this.ton.stopp();
    this.ansicht.leere();
  }

  oeffneMenue() {
    if (this.z?.phase.name === 'ende') return;
    this.unterbrich(() => this.ansicht.menue({ nacht: this.istNacht() }));
  }

  // App verlassen (Anruf, Sperrtaste): Geheimes sofort weg, danach neutral weiter.
  verlassen() {
    if (!this.laeuft) return;
    const { name } = this.z.phase;
    const heikel = this.z.tageszeit === 'nacht' || ['umlauf', 'umlauf_fehler', 'diskussion'].includes(name);
    if (heikel) this.unterbrich(() => this.ansicht.pause({ nacht: this.istNacht() }));
  }

  // ---------- Helfer ----------

  tue(aktion) {
    this.z = schritt(this.z, aktion);
    this.sichere(this.z);
  }

  sage(id, s) { return this.ton.sage(id, s); }

  nebenbei(versprechen) { versprechen.catch(() => {}); }

  zwischen(von, bis) { return von + this.zufall() * (bis - von); }

  auswahl(personen = lebende(this.z)) { return personen.map(({ id, name }) => ({ id, name })); }

  // Das Bild dreht sich zu der Person, die dran ist. So muss nachts niemand das
  // Handy anfassen, drehen oder sich verrenken. Bei mehreren Wölfen entscheidet
  // jede Nacht der Zufall, damit das Tippen nicht immer aus derselben Ecke kommt.
  drehung() {
    if (!this.einstellungen().drehen) return 0;
    const wer = rollentraeger(this.z);
    if (!wer.length) return 0;
    const p = wer[Math.floor(this.zufall() * wer.length)];
    return ((p.seite || 0) * 90 + (p.blick || 0)) % 360;
  }

  // Hat jemand das Bild von Hand nachgedreht, stimmt es in der nächsten Nacht sofort.
  // Das steht bewusst nicht in `seite`: Der Sitzplan ist öffentlich, und ein
  // verrutschter Name würde verraten, wer nachts am Handy war.
  merkeDrehung() {
    const wer = rollentraeger(this.z);
    const grad = this.ansicht.nachgedreht();
    if (grad && wer.length === 1) wer[0].blick = ((wer[0].blick || 0) + grad) % 360;
  }

  async tischmitte(s, erste) {
    const { drehen, haende, klopfen } = this.einstellungen();
    await this.ansicht.tischmitte({
      nacht: this.z.nacht, erste, drehen, haende, klopfen,
      plaetze: this.z.spieler.map((p, i) => ({ name: p.name, seite: p.seite, platz: i, lebt: p.lebt })),
    }, s);
    this.ansicht.schwarz();
  }

  // ---------- Umlauf ----------

  async phase_umlauf(s, art) {
    const { wer, pos } = this.z.umlauf;
    const karten = this.z.optionen.modus === 'karten';
    const p = person(this.z, wer[pos]);
    this.ton.hintergrund('aus');
    if (pos === 0 && art !== 'leise') this.nebenbei(this.sage(karten ? 'umlauf_start' : 'umlauf_start_app', s));
    await this.ansicht.uebergabe({ name: p.name, nr: pos + 1, von: wer.length }, s);
    if (karten) {
      // Reihenfolge jedes Mal neu gemischt: Wohin der Finger tippt, verrät nichts.
      const rollen = mischen(rollenImSpiel(this.z.verteilung), this.zufall);
      const rolle = await this.ansicht.rolleEingeben({ name: p.name, rollen }, s);
      this.tue({ typ: 'rolle', rolle });
    } else {
      await this.ansicht.rolleZeigen({ name: p.name, rolle: p.rolle }, s);
      this.tue({ typ: 'gesehen' });
    }
  }

  async phase_umlauf_fehler(s, art) {
    if (art !== 'leise') this.nebenbei(this.sage('umlauf_fehler', s));
    for (;;) {
      const { umlauf, verteilung, spieler } = this.z;
      const antwort = await this.ansicht.umlaufFehler({
        nachpruefung: umlauf.nachpruefung,
        verteilung,
        anzahl: spieler.length,
        tote: umlauf.nachpruefung ? spieler.filter((p) => !p.lebt).map(({ id, name, rolle }) => ({ id, name, rolle })) : [],
        rollen: rollenImSpiel(verteilung),
      }, s);
      this.tue(antwort);
      if (antwort.typ === 'weiter') return;
    }
  }

  // ---------- Nacht ----------

  async phase_einschlafen(s) {
    this.ton.hintergrund('nacht');
    await this.tischmitte(s, this.z.nacht === 1 && this.z.pos === 0);
    await this.sage('nacht_beginn', s);
    const { haende, klopfen } = this.einstellungen();
    if (haende) await this.sage('nacht_haende', s);
    if (klopfen) await this.sage('nacht_klopfen', s);
    await this.uhr.warte(ZEITEN.nachSchlaf, s);
    this.tue({ typ: 'weiter' });
  }

  phase_amor(s, art) { return this.rollenphase('amor', s, art); }

  phase_seherin(s, art) { return this.rollenphase('seherin', s, art); }

  phase_woelfe(s, art) { return this.rollenphase('woelfe', s, art); }

  phase_hexe(s, art) { return this.rollenphase('hexe', s, art); }

  async rollenphase(name, s, art) {
    const { ansicht, uhr } = this;
    if (art !== 'neu') {
      // Nach einer Unterbrechung schlafen erst alle wieder ein.
      this.ton.hintergrund('nacht');
      await this.tischmitte(s, false);
      await this.sage('unterbrechung', s);
      await uhr.warte(ZEITEN.nachSchlaf, s);
    }
    ansicht.schwarz();
    this.ton.hintergrund('phase');
    await this.sage(`${name}_wach`, s);

    const beginn = uhr.jetzt();
    if (phaseLeer(this.z)) {
      // Scheinaufruf: Bild bleibt schwarz, die Dauer ist zufällig.
      await uhr.warte(this.zwischen(ZEITEN.totMin, ZEITEN.totMax), s);
    } else {
      const dauer = ZEITEN.mindest + this.zufall() * ZEITEN.streuung;
      const drehung = this.drehung();
      await this[`handle_${name}`](s, drehung);
      this.merkeDrehung();
      ansicht.augenZu({ drehung, haende: this.einstellungen().haende });
      await uhr.warte(ZEITEN.augenZu, s);
      ansicht.schwarz();
      await uhr.warte(Math.max(0, dauer - (uhr.jetzt() - beginn)), s);
    }

    ansicht.schwarz();
    await uhr.warte(ZEITEN.schwarzVorAnsage, s);
    await this.sage(`${name}_schlaf`, s);
    await uhr.warte(ZEITEN.nachSchlaf, s);
    this.ton.hintergrund('nacht');
    this.tue({ typ: 'weiter' });
  }

  async handle_amor(s, drehung) {
    const ids = await this.ansicht.personenwahl({
      thema: 'nacht', drehung, titel: 'Wer verliebt sich?', text: 'Tippe zwei Namen an. Auch deinen eigenen.', personen: this.auswahl(), anzahl: 2,
    }, s);
    this.tue({ typ: 'paar', ids });
  }

  async handle_seherin(s, drehung) {
    if (this.z.aktion.gesehen) {
      // Phase wiederholt: dasselbe Ergebnis noch einmal, aber nie von selbst.
      await this.ansicht.nachtknopf({ drehung, titel: 'Du hast heute schon gewählt', knopf: 'Ergebnis ansehen' }, s);
    } else {
      const [id] = await this.ansicht.personenwahl({
        thema: 'nacht', drehung, titel: 'Wessen Rolle willst du sehen?', personen: this.auswahl(),
      }, s);
      this.tue({ typ: 'sehen', id });
    }
    const { id, rolle } = this.z.aktion.gesehen;
    await Promise.race([
      this.ansicht.ergebnis({ drehung, name: person(this.z, id).name, rolle }, s),
      this.uhr.warte(ZEITEN.ergebnis, s),
    ]);
  }

  async handle_woelfe(s, drehung) {
    const [id] = await this.ansicht.personenwahl({
      thema: 'nacht',
      drehung,
      titel: 'Wen holt ihr euch?',
      // Alle Lebenden stehen in der Liste. Fehlten die Wölfe, könnte ein
      // blinzelndes Mädchen das Rudel einfach vom Bildschirm ablesen.
      text: this.einstellungen().drehen ? 'Wer das Bild richtig herum sieht, tippt. Nicht das eigene Rudel.' : 'Eine Person tippt für alle. Nicht das eigene Rudel.',
      personen: this.auswahl(),
      gesperrt: rollentraeger(this.z).map((p) => p.id),
    }, s);
    this.tue({ typ: 'opfer', id });
  }

  async handle_hexe(s, drehung) {
    const { aktion, traenke } = this.z;
    const wahl = await this.ansicht.hexe({
      drehung,
      opfer: aktion.opfer === null ? null : person(this.z, aktion.opfer).name,
      heil: traenke.heil && aktion.opfer !== null,
      gift: traenke.gift,
      personen: this.auswahl(),
    }, s);
    this.tue({ typ: 'trank', heilen: wahl.heilen, gift: wahl.gift });
  }

  async phase_verliebte(s, art) {
    const alle = lebende(this.z);
    const { pos } = this.z.phase;
    const p = alle[pos];
    const { verliebte } = this.z;
    const partner = verliebte.includes(p.id) ? person(this.z, verliebte.find((id) => id !== p.id)).name : null;
    this.ton.hintergrund('aus');
    if (pos === 0 && art !== 'leise') this.nebenbei(this.sage('verliebte_umlauf', s));
    await this.ansicht.uebergabe({ name: p.name, nr: pos + 1, von: alle.length }, s);
    await this.ansicht.liebeZeigen({ name: p.name, partner }, s);
    this.tue({ typ: 'gesehen' });
  }

  // ---------- Tag ----------

  async phase_morgen(s, art) {
    this.ton.hintergrund('aus');
    if (art !== 'leise') {
      this.ansicht.sonnenaufgang();
      await this.sage(`morgen_${Math.min(3, this.z.phase.tote.length)}`, s);
    }
    await this.zeigeTote('morgen', s);
  }

  async phase_tote(s, art) {
    const { anlass } = this.z.phase;
    if (art !== 'leise') this.nebenbei(this.sage(anlass === 'jaeger' ? 'jaeger_treffer' : 'urteil', s));
    await this.zeigeTote(anlass, s);
  }

  async zeigeTote(anlass, s) {
    for (;;) {
      const { z } = this;
      const { aufdecken, modus } = z.optionen;
      const antwort = await this.ansicht.tote({
        anlass,
        tote: z.phase.tote.map((id) => {
          const p = person(z, id);
          const tod = z.chronik.filter((c) => c.typ === 'tod' && c.wer === id).pop();
          return {
            id,
            name: p.name,
            rolle: aufdecken ? p.rolle : null,
            // Morgens bleibt die Ursache offen, sie verriete etwas über Hexe und Amor.
            kummer: anlass !== 'morgen' && tod?.ursache === 'kummer',
          };
        }),
        korrigierbar: aufdecken && modus === 'karten' && z.phase.tote.length > 0,
        rollen: rollenImSpiel(z.verteilung),
      }, s);
      this.tue(antwort);
      if (antwort.typ === 'weiter') return;
    }
  }

  async phase_jaeger(s, art) {
    if (art !== 'leise') this.nebenbei(this.sage('jaeger_dran', s));
    const [id] = await this.ansicht.personenwahl({
      thema: 'tag', titel: `${person(this.z, this.z.phase.wer).name} schießt ein letztes Mal`, text: 'Wen trifft die Kugel?', personen: this.auswahl(), knopf: 'Abdrücken',
    }, s);
    this.tue({ typ: 'schuss', id });
  }

  async phase_hauptmannwahl(s, art) {
    if (art !== 'leise') this.nebenbei(this.sage('hauptmann_wahl', s));
    const [id] = await this.ansicht.personenwahl({
      thema: 'tag', titel: 'Wer wird Hauptmann?', text: 'Diese Stimme zählt ab jetzt doppelt.', personen: this.auswahl(),
    }, s);
    this.tue({ typ: 'wahl', id });
  }

  async phase_nachfolge(s, art) {
    if (art !== 'leise') this.nebenbei(this.sage('nachfolge', s));
    const [id] = await this.ansicht.personenwahl({
      thema: 'tag', titel: `${person(this.z, this.z.phase.wer).name} gibt das Amt weiter`, text: 'Wer wird der neue Hauptmann?', personen: this.auswahl(),
    }, s);
    this.tue({ typ: 'wahl', id });
  }

  async phase_diskussion(s, art) {
    const { uhr } = this;
    const gesamt = this.einstellungen().minuten * 60000;
    let rest = art === 'leise' && this.restzeit !== null ? this.restzeit : gesamt;
    let minuteGesagt = rest <= ZEITEN.minute;
    const { hauptmann } = this.z;
    const schirm = this.ansicht.diskussion({
      tag: this.z.nacht, rest, hauptmann: hauptmann === null ? null : person(this.z, hauptmann).name, lebende: lebende(this.z).length,
    }, s);
    schirm.fertig.catch(() => {});
    if (art !== 'leise') this.nebenbei(this.sage('diskussion_start', s));

    let beendet = false;
    const ende = schirm.fertig.then(() => { beendet = true; });
    let zuletzt = uhr.jetzt();
    while (!beendet && rest > 0) {
      await Promise.race([uhr.warte(250, s), ende]);
      const jetzt = uhr.jetzt();
      if (!schirm.pausiert()) rest -= jetzt - zuletzt;
      zuletzt = jetzt;
      this.restzeit = Math.max(0, rest);
      schirm.zeigeRest(this.restzeit);
      if (!beendet && !minuteGesagt && rest <= ZEITEN.minute) {
        minuteGesagt = true;
        this.nebenbei(this.sage('diskussion_minute', s));
      }
    }
    if (!beendet) await this.sage('diskussion_ende', s);
    this.restzeit = null;
    this.tue({ typ: 'weiter' });
  }

  async countdown(s) {
    this.ansicht.zahl('…');
    await this.sage('abstimmung', s);
    for (const [zahl, id] of [['3', 'zahl_3'], ['2', 'zahl_2'], ['1', 'zahl_1']]) {
      const beginn = this.uhr.jetzt();
      this.ansicht.zahl(zahl);
      await this.sage(id, s);
      await this.uhr.warte(Math.max(0, 1000 - (this.uhr.jetzt() - beginn)), s);
    }
    this.ansicht.zahl('Zeigt!');
    await this.sage('zahl_los', s);
    await this.uhr.warte(1200, s);
  }

  hauptmannHinweis() {
    const { hauptmann } = this.z;
    return hauptmann === null ? null : person(this.z, hauptmann).name;
  }

  async phase_abstimmung(s, art) {
    const personen = this.auswahl();
    let zaehlen = art !== 'leise';
    if (zaehlen) await this.ansicht.bereit({ titel: 'Abstimmung', text: 'Alle zeigen gleichzeitig auf eine Person.', knopf: 'Herunterzählen', hauptmann: this.hauptmannHinweis() }, s);
    for (;;) {
      if (zaehlen) await this.countdown(s);
      const antwort = await this.ansicht.abstimmung({ personen, hauptmann: this.hauptmannHinweis(), stichwahl: false }, s);
      if (antwort.typ !== 'nochmal') { this.tue(antwort); return; }
      zaehlen = true;
    }
  }

  async phase_stichwahl(s, art) {
    const personen = this.auswahl(this.z.phase.ids.map((id) => person(this.z, id)));
    let zaehlen = art !== 'leise';
    if (zaehlen) {
      this.nebenbei(this.sage('gleichstand_stichwahl', s));
      await this.ansicht.bereit({ titel: 'Stichwahl', text: personen.map((p) => p.name).join(' oder '), knopf: 'Herunterzählen', hauptmann: null }, s);
    }
    for (;;) {
      if (zaehlen) await this.countdown(s);
      const antwort = await this.ansicht.abstimmung({ personen, hauptmann: null, stichwahl: true }, s);
      if (antwort.typ !== 'nochmal') { this.tue(antwort); return; }
      zaehlen = true;
    }
  }

  async phase_entscheid(s, art) {
    if (art !== 'leise') this.nebenbei(this.sage('gleichstand_hauptmann', s));
    const [id] = await this.ansicht.personenwahl({
      thema: 'tag',
      titel: `Gleichstand. ${this.hauptmannHinweis()} entscheidet`,
      text: 'Wen verurteilt der Hauptmann?',
      personen: this.auswahl(this.z.phase.ids.map((x) => person(this.z, x))),
    }, s);
    this.tue({ typ: 'urteil', id });
  }

  async phase_niemand(s, art) {
    if (art !== 'leise') this.nebenbei(this.sage('niemand_stirbt', s));
    await this.ansicht.bereit({ titel: 'Heute stirbt niemand', text: 'Wieder Gleichstand. Das Dorf geht unentschlossen schlafen.', knopf: 'Weiter', hauptmann: null }, s);
    this.tue({ typ: 'weiter' });
  }

  async phase_ende(s, art) {
    this.ton.hintergrund('aus');
    if (art !== 'leise') this.nebenbei(this.sage(`sieg_${this.z.ergebnis}`, s));
    return this.ansicht.ende(this.z, s);
  }
}

export { PHASENROLLE };
