# Welt und Story

Klangwacht ist eine eigene Erfindung. Die Namen sind **keine** umbenannten Figuren oder Orte aus einem anderen Spiel, deshalb gibt es keine Spalte mit Originalnamen.

## Namen und Orte

| Name | Was es ist | Code |
|---|---|---|
| Varnholm | Das Hochland, in dem alles spielt | [story.js:5](./src/story.js#L5) |
| Hellgrund | Startdorf mit Fachwerkhäusern | [world.js:6](./src/world.js#L6) |
| Flüsterhain | Alter Eichenwald, erster Klangstein | [world.js:7](./src/world.js#L7) |
| Salzspiegel | Flacher Salzsee | [world.js:8](./src/world.js#L8) |
| Windgrat | Verschneiter Gipfel | [world.js:9](./src/world.js#L9) |
| Glockenturm | Ort des Finales | [world.js:10](./src/world.js#L10) |
| Krypta der Namenlosen | Unterirdische Anlage mit Truhen und Haukes Hammer | [world.js:17](./src/world.js#L17) |
| Tilda Marn | Gießerin, gibt die Hauptquest | [story.js:51](./src/story.js#L51) |
| Hauke Eisen | Schmied, Händler, Nebenquest Hammer | [story.js:100](./src/story.js#L100) |
| Ilka Rohr | Kräuterkundige, Nebenquest Glimmhalme | [story.js:72](./src/story.js#L72) |
| Jonne | Kind, Nebenquest Liedscherben | [story.js:86](./src/story.js#L86) |
| Bruno Quell | Fischer, gibt Kampftipps | [story.js:115](./src/story.js#L115) |
| Orvane | Erste Glöcknerin, Endgegnerin mit gutem Grund | [actors.js:93](./src/actors.js#L93) |
| Hohler Wächter | Leere Rüstung, gefüllt mit Stille | [actors.js:91](./src/actors.js#L91) |
| Raunende | Vermummte mit Fernangriff | [actors.js:92](./src/actors.js#L92) |
| Wegelagerer, Hochlandwolf | Gefahren der Wildnis | [actors.js:90](./src/actors.js#L90) |
| Nachhall | Beste Klinge, liegt in der Krypta | [items.js:7](./src/items.js#L7) |

## Story

| Abschnitt | Inhalt | Code |
|---|---|---|
| Aufbruch | Alle Klänge verschwinden, Tilda schickt dich los. | [story.js:4](./src/story.js#L4) |
| Drei Klangsteine | Wächter besiegen, dann die Melodie nachspielen. Jeder Stein verrät etwas über Orvane. | [story.js:10](./src/story.js#L10) |
| Orvane | Sie hat die Klänge genommen, weil jeder Glockenschlag jemandem eine Erinnerung raubt. | [story.js:16](./src/story.js#L16) |
| Zwei Enden | Glocke schlagen oder zerspringen lassen. | [story.js:21](./src/story.js#L21) |

## Was Fans klassischer Fantasy-Rollenspiele vertraut vorkommt

Nur allgemeine Ideen des Genres, eigenständig umgesetzt.

| Idee | Code |
|---|---|
| Offene Welt, Schnellreise zu entdeckten Orten | [ui.js:110](./src/ui.js#L110) |
| Ego- und Schulteransicht | [main.js:404](./src/main.js#L404) |
| Fertigkeiten steigen durch Benutzen | [state.js:50](./src/state.js#L50) |
| Stufenaufstieg mit Punkten | [state.js:43](./src/state.js#L43) |
| Nahkampf, Block, Bogen und Magie | [main.js:291](./src/main.js#L291) |
| Ausrüstung und Beute | [items.js:2](./src/items.js#L2) |
| Handel | [state.js:71](./src/state.js#L71) |
| Krypta mit Fackeln und Truhen | [world.js:287](./src/world.js#L287) |
| Tag und Nacht | [world.js:340](./src/world.js#L340) |

## Was anders ist

- Melodie-Rätsel an den Klangsteinen
- Stille Gebiete sind grau und dumpf. Mit dem Klang kehrt die Farbe zurück.
- Kein klarer Bösewicht: Beide Enden kosten etwas.
