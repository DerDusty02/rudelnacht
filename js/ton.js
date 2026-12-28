// Stimme und Hintergrundklang.
// Eine Ansage kommt aus audio/<id>-<nr>.mp3, falls vorhanden, sonst aus der Gerätestimme.
// Der Klang hängt nur von der Phase ab, nie davon, ob dort jemand handelt.

import { ANSAGEN } from './texte.js';
import { Abbruch } from './ablauf.js';

const STUFEN = { aus: 0, nacht: 0.55, phase: 1 };

export class Ton {
  constructor({ einstellungen, tempo = 1 }) {
    this.einstellungen = einstellungen;
    this.tempo = tempo;
    this.ctx = null;
    this.stufe = 'aus';
    this.marke = 0;
    this.zuletzt = {};
    this.aufnahmen = new Set();
    this.puffer = new Map();
    this.wecker = new Set();
    this.synth = globalThis.speechSynthesis ?? null;
    this.stimmliste = [];
    this.beiStimmen = () => {};
    const lade = () => {
      this.stimmliste = (this.synth?.getVoices() ?? []).filter((v) => /^de([-_]|$)/i.test(v.lang));
      this.beiStimmen();
    };
    lade();
    // Die Liste kommt oft erst nach dem Laden der Seite.
    this.synth?.addEventListener?.('voiceschanged', lade);
    if (this.synth && !this.synth.addEventListener) this.synth.onvoiceschanged = lade;
    [300, 1000, 3000].forEach((ms) => setTimeout(() => { if (!this.stimmliste.length) lade(); }, ms));
  }

  async ladeAufnahmen() {
    try {
      const antwort = await fetch('audio/liste.json');
      if (antwort.ok) this.aufnahmen = new Set(await antwort.json());
    } catch { /* ohne Aufnahmen spricht das Gerät */ }
  }

  hatStimme() { return this.stimmliste.length > 0 || this.aufnahmen.size > 0; }

  // Muss einmal aus einem Tippen heraus laufen, sonst bleibt der Browser stumm.
  freischalten() {
    if (!this.ctx) {
      const Kontext = globalThis.AudioContext ?? globalThis.webkitAudioContext;
      if (Kontext) { this.ctx = new Kontext(); this.#baueKlang(); }
      if (this.synth && globalThis.SpeechSynthesisUtterance) {
        const leer = new SpeechSynthesisUtterance(' ');
        leer.volume = 0;
        this.synth.speak(leer);
      }
    }
    if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }

  // ---------- Stimme ----------

  async sage(id, signal) {
    if (signal?.aborted) throw new Abbruch();
    this.stopp();
    const marke = ++this.marke;
    const texte = ANSAGEN[id];
    const nr = this.#variante(id, texte.length);
    this.#ducke(true);
    try {
      const name = `${id}-${nr + 1}`;
      if (this.tempo < 1) await this.#stumm(120, signal);
      else if (this.ctx && this.aufnahmen.has(name)) await this.#spieleAufnahme(name, texte[nr], signal);
      else await this.#sprich(texte[nr], signal);
    } finally {
      if (marke === this.marke) this.#ducke(false);
    }
  }

  stopp() {
    this.beende?.();
    this.beende = null;
    if (this.synth && (this.synth.speaking || this.synth.pending)) this.synth.cancel();
    try { this.quelle?.stop(); } catch { /* schon zu Ende */ }
    this.quelle = null;
  }

  #variante(id, anzahl) {
    if (anzahl < 2) return 0;
    let nr;
    do { nr = Math.floor(Math.random() * anzahl); } while (nr === this.zuletzt[id]);
    this.zuletzt[id] = nr;
    return nr;
  }

  // Gemeinsames Gerüst: endet durch `los`, durch Unterbrechung oder spätestens nach `grenze`.
  #bisEnde(grenze, signal, los) {
    return new Promise((ok, nein) => {
      let offen = true;
      const schluss = (weiter) => {
        if (!offen) return;
        offen = false;
        clearTimeout(limit);
        signal?.removeEventListener('abort', abbruch);
        weiter();
      };
      const abbruch = () => { schluss(() => nein(new Abbruch())); };
      const limit = setTimeout(() => schluss(ok), grenze);
      signal?.addEventListener('abort', abbruch, { once: true });
      this.beende = () => schluss(ok);
      los(() => schluss(ok), () => offen);
    });
  }

  #stumm(ms, signal) { return this.#bisEnde(ms, signal, () => {}); }

  #sprich(text, signal) {
    const lesezeit = 1200 + text.length * 75;
    if (!this.synth || !globalThis.SpeechSynthesisUtterance) return this.#stumm(lesezeit, signal);
    // onend bleibt auf Android manchmal aus. Das Zeitlimit hält das Spiel am Laufen.
    return this.#bisEnde(3000 + text.length * 120, signal, (ende, offen) => {
      let versuche = 0;
      const sprich = () => {
        if (!offen()) return;
        versuche += 1;
        const e = this.einstellungen();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'de-DE';
        u.voice = this.#stimme();
        u.rate = 0.92;
        u.pitch = 0.85;
        u.volume = e.stimme;
        const gescheitert = () => {
          if (!offen()) return;
          if (versuche < 2) setTimeout(sprich, 250);
          else setTimeout(ende, lesezeit);
        };
        // Wer nach einem Augenblick schon fertig ist, hat nichts gesagt.
        const beginn = Date.now();
        u.onend = () => (Date.now() - beginn < text.length * 20 ? gescheitert() : ende());
        u.onerror = gescheitert;
        this.aeusserung = u; // Referenz halten, sonst räumt Chrome sie samt onend weg
        this.synth.speak(u);
        if (this.synth.paused) this.synth.resume();
      };
      // Direkt nach cancel() verschluckt Chrome gern die nächste Ansage.
      setTimeout(sprich, 90);
    });
  }

  #stimme() {
    const { stimmname } = this.einstellungen();
    return this.stimmliste.find((v) => v.name === stimmname)
      ?? this.stimmliste.find((v) => v.localService)
      ?? this.stimmliste[0]
      ?? null;
  }

  async #spieleAufnahme(name, text, signal) {
    let puffer = this.puffer.get(name);
    try {
      if (!puffer) {
        const antwort = await fetch(`audio/${name}.mp3`);
        if (!antwort.ok) throw new Error('fehlt');
        puffer = await this.ctx.decodeAudioData(await antwort.arrayBuffer());
        this.puffer.set(name, puffer);
      }
    } catch { return this.#sprich(text, signal); }
    if (signal?.aborted) throw new Abbruch();
    return this.#bisEnde(puffer.duration * 1000 + 1500, signal, (ende) => {
      const q = this.ctx.createBufferSource();
      const g = this.ctx.createGain();
      g.gain.value = this.einstellungen().stimme;
      q.buffer = puffer;
      q.connect(g).connect(this.ctx.destination);
      q.onended = ende;
      this.quelle = q;
      q.start();
    });
  }

  // ---------- Hintergrund ----------

  hintergrund(stufe) {
    this.stufe = stufe;
    if (!this.ctx) return;
    this.#regle(this.pegel, STUFEN[stufe], stufe === 'aus' ? 0.6 : 1.2);
    if (stufe === 'aus') {
      this.wecker.forEach(clearTimeout);
      this.wecker.clear();
    } else if (!this.wecker.size) {
      this.#wiederhole(() => this.#boe(), 1500, 4500);
      this.#wiederhole(() => this.#zirpe(), 500, 2600);
      this.#wiederhole(() => this.#raschle(), 2500, 9000);
      this.#wiederhole(() => this.#heule(), 35000, 110000);
    }
  }

  lautstaerkeGeaendert() {
    if (this.ctx) this.#regle(this.regler, this.einstellungen().hintergrund ** 2 * 1.6, 0.1);
  }

  #regle(knoten, wert, dauer) { knoten.gain.setTargetAtTime(wert, this.ctx.currentTime, dauer / 3); }

  // Leiser, solange die Stimme spricht.
  #ducke(an) { if (this.ctx) this.#regle(this.ducker, an ? 0.22 : 1, an ? 0.3 : 0.9); }

  #wiederhole(tat, von, bis) {
    const plane = () => {
      const w = setTimeout(() => {
        this.wecker.delete(w);
        if (this.stufe === 'aus') return;
        tat();
        plane();
      }, von + Math.random() * (bis - von));
      this.wecker.add(w);
    };
    plane();
  }

  #baueKlang() {
    const { ctx } = this;
    this.pegel = ctx.createGain();
    this.pegel.gain.value = STUFEN[this.stufe];
    this.ducker = ctx.createGain();
    this.regler = ctx.createGain();
    this.regler.gain.value = this.einstellungen().hintergrund ** 2 * 1.6;
    // Begrenzer, damit sich Böe und Heulen nicht zu Verzerrung addieren.
    const begrenzer = ctx.createDynamicsCompressor();
    this.pegel.connect(this.ducker).connect(this.regler).connect(begrenzer).connect(ctx.destination);

    // Rauschen als Grundlage für Wind, Blätter und Rascheln.
    const laenge = ctx.sampleRate * 5;
    this.rauschen = ctx.createBuffer(1, laenge, ctx.sampleRate);
    const d = this.rauschen.getChannelData(0);
    let b0 = 0; let b1 = 0; let b2 = 0;
    for (let i = 0; i < laenge; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0527;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.16;
    }

    // Wind: tief genug zum Gruseln, hoch genug für Handylautsprecher.
    this.wind = this.#rauschspur('bandpass', 520, 0.6, 0.9);
    // Blätter: das Band, in dem Ärmel und Stühle rascheln. Das überdeckt Bewegungen.
    this.blaetter = this.#rauschspur('highpass', 2200, 0.4, 0.35);
  }

  #rauschspur(art, frequenz, guete, lautstaerke) {
    const q = this.ctx.createBufferSource();
    q.buffer = this.rauschen;
    q.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = art; f.frequency.value = frequenz; f.Q.value = guete;
    const g = this.ctx.createGain();
    g.gain.value = lautstaerke;
    q.connect(f).connect(g).connect(this.pegel);
    q.start(0, Math.random() * 5);
    return { f, g, frequenz, lautstaerke };
  }

  #boe() {
    const jetzt = this.ctx.currentTime;
    const staerke = 0.6 + Math.random() * 0.9;
    this.wind.f.frequency.setTargetAtTime(this.wind.frequenz * (0.7 + Math.random() * 0.9), jetzt, 1.2);
    this.wind.g.gain.setTargetAtTime(this.wind.lautstaerke * staerke, jetzt, 1);
    this.blaetter.g.gain.setTargetAtTime(this.blaetter.lautstaerke * (0.7 + Math.random() * 0.8), jetzt, 0.8);
  }

  #zirpe() {
    const { ctx } = this;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = 3900 + Math.random() * 700;
    g.gain.value = 0;
    const laut = 0.02 + Math.random() * 0.03;
    let t = ctx.currentTime + 0.05;
    const rufe = 2 + Math.floor(Math.random() * 4);
    for (let r = 0; r < rufe; r++) {
      for (let i = 0; i < 3; i++) {
        g.gain.setTargetAtTime(laut, t, 0.005);
        g.gain.setTargetAtTime(0, t + 0.022, 0.006);
        t += 0.045;
      }
      t += 0.22 + Math.random() * 0.15;
    }
    o.connect(g).connect(this.pegel);
    o.start();
    o.stop(t + 0.1);
  }

  // Zufälliges Rascheln als Ablenkung: Ein echtes fällt dann nicht mehr auf.
  #raschle() {
    const { ctx } = this;
    const q = ctx.createBufferSource();
    q.buffer = this.rauschen;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = 2400 + Math.random() * 2600; f.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.value = 0;
    let t = ctx.currentTime + 0.05;
    const teile = 2 + Math.floor(Math.random() * 5);
    for (let i = 0; i < teile; i++) {
      g.gain.setTargetAtTime(0.5 + Math.random() * 0.7, t, 0.02);
      g.gain.setTargetAtTime(0, t + 0.05 + Math.random() * 0.1, 0.04);
      t += 0.12 + Math.random() * 0.2;
    }
    q.connect(f).connect(g).connect(this.pegel);
    q.start(0, Math.random() * 2);
    q.stop(t + 0.3);
  }

  #heule() {
    const { ctx } = this;
    const t = ctx.currentTime + 0.05;
    const dauer = 3.2 + Math.random() * 1.6;
    const hoch = 480 + Math.random() * 140;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(hoch * 0.55, t);
    o.frequency.exponentialRampToValueAtTime(hoch, t + dauer * 0.25);
    o.frequency.setValueAtTime(hoch, t + dauer * 0.6);
    o.frequency.exponentialRampToValueAtTime(hoch * 0.6, t + dauer);
    const vibrato = ctx.createOscillator();
    const tiefe = ctx.createGain();
    vibrato.frequency.value = 5; tiefe.gain.value = 7;
    vibrato.connect(tiefe).connect(o.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.09, t + dauer * 0.3);
    g.gain.linearRampToValueAtTime(0.07, t + dauer * 0.7);
    g.gain.linearRampToValueAtTime(0, t + dauer);
    o.connect(g).connect(this.pegel);
    o.start(t); vibrato.start(t);
    o.stop(t + dauer + 0.1); vibrato.stop(t + dauer + 0.1);
  }
}
