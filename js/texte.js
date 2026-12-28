// Alle gesprochenen Ansagen. Feste ID, dahinter die Varianten.
// Aufnahmen heißen audio/<id>-<nummer>.mp3, gezählt ab 1.
//
// Regeln für neue Texte: niemals Namen, niemals etwas, das nur unter einer
// geheimen Bedingung gesagt wird (Hexe ohne Trank, nur noch ein Wolf, ...).

export const ANSAGEN = {
  stimme_test: [
    'Guten Abend, Dorf. Wenn ihr mich gut hört, kann die Nacht kommen.',
    'Hallo Dorf. Irgendwo heult etwas. Das ist Absicht.',
  ],

  umlauf_start: [
    'Das Handy geht jetzt reihum. Schaut kurz auf eure Karte, tippt eure Rolle ein und gebt es weiter. Und macht ein Gesicht wie immer.',
    'Das Handy macht jetzt die Runde. Karte ansehen, Rolle eintippen, weitergeben. Und niemand grinst.',
  ],
  umlauf_start_app: [
    'Das Handy geht jetzt reihum und verrät jedem seine Rolle. Knopf halten, lesen, weitergeben. Und macht ein Gesicht wie immer.',
    'Das Handy macht jetzt die Runde. Knopf halten, Rolle lesen, weitergeben. Und niemand grinst.',
  ],
  umlauf_fehler: [
    'Eine Eingabe passt nicht. Schaut alle noch einmal auf eure Karte.',
  ],

  nacht_beginn: [
    'Die Nacht legt sich über das Dorf. Schließt eure Augen. Alle. Ja, auch du.',
    'Das letzte Licht im Dorf geht aus. Augen zu, alle miteinander. Schnarchen ist erlaubt.',
    'Es wird dunkel. Die Türen sind verriegelt, was heute Nacht niemandem hilft. Augen zu.',
  ],
  nacht_haende: [
    'Legt eine Hand flach neben das Handy. Dort bleibt sie liegen, bis ich euch wecke.',
    'Eine Hand in die Mitte, direkt neben das Handy. Dort bleibt sie, bis es hell wird.',
  ],
  nacht_klopfen: [
    'Klopft mit einer Hand leise auf euren Oberschenkel. Alle, die ganze Nacht, auch wenn ihr an der Reihe seid.',
    'Und jetzt klopft ihr alle leise auf euren Oberschenkel. Nicht aufhören, egal wer aufwacht.',
  ],
  unterbrechung: [
    'Kurze Unterbrechung. Schließt alle wieder die Augen und lasst die Hände, wo sie sind.',
    'Weiter geht es. Augen zu, alle, und die Hände bleiben ruhig liegen.',
  ],

  amor_wach: [
    'Amor erwacht. Such zwei Menschen aus, die ab heute dasselbe Schicksal teilen.',
    'Amor öffnet die Augen. Zwei Pfeile, zwei Herzen. Du darfst auch dich selbst treffen.',
  ],
  amor_schlaf: [
    'Amor schläft wieder ein.',
    'Amor legt den Bogen weg und schläft wieder ein.',
  ],
  verliebte_umlauf: [
    'Alle öffnen die Augen. Das Handy geht einmal reihum. Haltet den Knopf, lest, und verzieht keine Miene.',
    'Alle wachen kurz auf. Amor hat getroffen, und das Handy verrät euch reihum, ob ihr es seid. Knopf halten, lesen, weitergeben.',
  ],

  seherin_wach: [
    'Die Seherin erwacht. Wessen Geheimnis willst du heute kennen?',
    'Die Seherin öffnet die Augen. Eine Person, eine Wahrheit. Wähle.',
    'Die Seherin erwacht und poliert ihre Kugel. Wen schaust du dir an?',
  ],
  seherin_schlaf: [
    'Die Seherin schläft wieder ein.',
    'Die Kugel wird trüb. Die Seherin schläft wieder ein.',
  ],
  woelfe_wach: [
    'Die Werwölfe erwachen und haben Hunger. Einigt euch lautlos auf euer Opfer.',
    'Die Werwölfe öffnen die Augen. Das Buffet ist eröffnet. Einigt euch, ohne einen Laut.',
    'Die Werwölfe erwachen. Nicht zeigen, nur tippen. Wer steht heute auf der Karte?',
  ],
  woelfe_schlaf: [
    'Die Werwölfe schlafen wieder ein.',
    'Die Werwölfe lecken sich die Pfoten und schlafen wieder ein.',
  ],
  hexe_wach: [
    'Die Hexe erwacht. Sieh, wen es getroffen hat, und entscheide.',
    'Die Hexe öffnet die Augen. Im Kessel blubbert es. Was tust du heute Nacht?',
  ],
  hexe_schlaf: [
    'Die Hexe schläft wieder ein.',
    'Die Hexe löscht das Feuer und schläft wieder ein.',
  ],

  morgen_0: [
    'Die Sonne geht auf. Ein Wunder: Diese Nacht haben alle überlebt.',
    'Guten Morgen, Dorf. Zählt ruhig nach: Es sind noch alle da.',
  ],
  morgen_1: [
    'Die Sonne geht auf. Leider nicht für alle. Eine Person ist tot.',
    'Guten Morgen, Dorf. Ein Bett bleibt ab heute leer.',
  ],
  morgen_2: [
    'Die Sonne geht auf. Leider nicht für alle. Zwei Personen sind tot.',
    'Guten Morgen, Dorf. Zwei Betten bleiben ab heute leer.',
  ],
  morgen_3: [
    'Die Sonne geht auf. Für drei von euch war es das letzte Mal.',
    'Guten Morgen, Dorf. Es war eine lange Nacht. Drei Personen sind tot.',
  ],

  jaeger_dran: [
    'Der Jäger geht nicht allein. Seine Büchse ist noch geladen. Wen nimmt er mit?',
    'Der Jäger fällt, aber sein Finger liegt am Abzug. Wen trifft es?',
  ],
  jaeger_treffer: [
    'Der Schuss hallt durch das ganze Dorf.',
    'Ein Knall, dann Stille.',
  ],

  hauptmann_wahl: [
    'Das Dorf braucht einen Hauptmann. Einigt euch auf jemanden. Diese Stimme zählt ab jetzt doppelt.',
    'Wählt einen Hauptmann. Doppelte Stimme, doppelte Verantwortung, halbe Lebenserwartung.',
  ],
  nachfolge: [
    'Der Hauptmann ist tot. Mit dem letzten Atemzug bestimmt er, wer ihm nachfolgt.',
    'Der Hauptmann ist gefallen. Wem gibt er sein Abzeichen?',
  ],

  diskussion_start: [
    'Das Dorf berät. Redet, verdächtigt, lügt. Eure Zeit läuft.',
    'Zeit für die Dorfversammlung. Irgendjemand hier hat Fell unter dem Hemd.',
    'Beratet euch. Wer am lautesten ruft, ist nicht immer unschuldig.',
  ],
  diskussion_minute: [
    'Noch eine Minute.',
    'Eine Minute noch. Kommt zum Punkt.',
  ],
  diskussion_ende: [
    'Die Zeit ist um. Genug geredet.',
    'Schluss jetzt. Die Zeit ist um.',
  ],

  abstimmung: [
    'Jetzt wird abgestimmt. Ich zähle herunter, dann zeigt ihr alle gleichzeitig auf eine Person.',
    'Es wird ernst. Ich zähle herunter, dann zeigen alle Finger gleichzeitig.',
  ],
  zahl_3: ['Drei.'],
  zahl_2: ['Zwei.'],
  zahl_1: ['Eins.'],
  zahl_los: ['Zeigt!'],
  gleichstand_hauptmann: [
    'Gleichstand. Der Hauptmann entscheidet.',
    'Unentschieden. Hauptmann, das ist dein Moment.',
  ],
  gleichstand_stichwahl: [
    'Gleichstand. Es gibt eine Stichwahl, nur zwischen den Gleichplatzierten.',
    'Unentschieden. Stimmt noch einmal ab, aber nur über die Gleichplatzierten.',
  ],
  niemand_stirbt: [
    'Wieder Gleichstand. Heute stirbt niemand. Jedenfalls nicht bei Tageslicht.',
    'Das Dorf kann sich nicht entscheiden. Heute stirbt niemand.',
  ],
  urteil: [
    'Das Dorf hat gesprochen.',
    'Das Urteil ist gefallen. Ob es das richtige war, zeigt sich noch.',
  ],

  sieg_dorf: [
    'Der letzte Werwolf ist gefallen. Das Dorf hat gewonnen und schläft heute endlich durch.',
    'Kein Heulen mehr im Wald. Das Dorf hat gewonnen.',
  ],
  sieg_woelfe: [
    'Im Dorf brennt kein Licht mehr. Die Werwölfe haben gewonnen. Es hat geschmeckt.',
    'Niemand ist mehr übrig, der die Tür verriegeln könnte. Die Werwölfe haben gewonnen.',
  ],
  sieg_verliebte: [
    'Alle sind fort, nur zwei halten sich an der Hand, eine davon mit Krallen. Die Verliebten haben gewonnen.',
    'Liebe frisst alle auf. In diesem Fall wörtlich. Die Verliebten haben gewonnen.',
  ],
  sieg_niemand: [
    'Das Dorf ist leer, der Wald ist still. Niemand hat gewonnen.',
    'Alle tot. Das nennt man wohl unentschieden. Niemand hat gewonnen.',
  ],
};
