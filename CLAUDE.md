# Rudelnacht

Werwolf-Erzähler als Web-App (PWA) für ein Handy in der Tischmitte. Reines HTML, CSS und JavaScript, kein Build, keine Abhängigkeiten.

**Oberstes Prinzip:** Die App darf nie etwas verraten, weder durch Bild, Ton, Dauer noch Fehlermeldung. Vor jeder Änderung fragen: Könnte jemand mit geschlossenen Augen oder beim Weiterreichen daraus etwas ableiten?

## Befehle

Aus diesem Ordner. Auf dem Entwicklungs-PC gibt es kein Node, aber ein altes Deno aus RStudio:

```powershell
# Tests (mit Node: node --test)
& 'C:\Program Files\RStudio\bin\quarto\bin\tools\deno.exe' test --no-check --allow-read --jobs --import-map=tools/deno/importe.json tests/

# Start, danach http://localhost:8123/ öffnen
& 'C:\Program Files\RStudio\bin\quarto\bin\tools\deno.exe' run --allow-net --allow-read tools/deno/server.mjs
```

`http://localhost:8123/?schnell` verkürzt alle Wartezeiten, spricht nicht und umgeht die Registrierung des Offline-Speichers.

## Struktur

- `js/logik.js` Spielregeln, Zustandsmaschine `schritt(zustand, aktion)`. Rein, ohne DOM, Ton, Timer.
- `js/ablauf.js` Reihenfolge, Ansagen und Wartezeiten je Phase. Bekommt Ansicht, Ton und Uhr hereingereicht.
- `js/ansicht.js` Bildschirme im Spiel, `js/vorbereitung.js` alles davor, `js/bilder.js` SVGs
- `js/ton.js` Stimme (Aufnahme, sonst Gerätestimme) und Nachtklang, `js/texte.js` alle Ansagen mit fester ID
- `js/speicher.js` localStorage, `js/app.js` Startpunkt, Wachhalten, Zurück-Taste, Vollbild
- `tools/symbole.ps1` zeichnet die App-Symbole, `tools/deno/` Testserver und Adapter für Node-Module

## Regeln beim Ändern

- `VERSION` in `sw.js` bei **jeder** Änderung erhöhen, neue Dateien dort eintragen. Ein Test prüft die Liste.
- Alle Pfade relativ, nichts von außen laden.
- Ansagen enthalten nie Namen und nie etwas, das nur unter einer geheimen Bedingung fällt.
- Nachts von Hand nachgedrehtes Bild steht in `blick`, nie in `seite`: Der Sitzplan ist öffentlich.
- Geheimes nur so lange im DOM lassen, wie es jemand sehen soll.
- Keine echten Spielernamen in Dateien, das Repository kann öffentlich sein.
