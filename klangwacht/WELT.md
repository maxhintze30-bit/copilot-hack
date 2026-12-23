# Welt und Story

Klangwacht ist eine eigene Erfindung. Die Namen sind **keine** umbenannten Figuren oder Orte aus einem anderen Spiel, deshalb gibt es keine Spalte mit Originalnamen.

## Namen und Orte

| Name | Was es ist | Code |
|---|---|---|
| Varnholm | Das Hochland, in dem alles spielt | [story.js:1](./src/story.js#L1) |
| Hellgrund | Startdorf mit Fachwerkhäusern | [world.js:9](./src/world.js#L9) |
| Flüsterhain | Alter Eichenwald, erster Klangstein | [world.js:10](./src/world.js#L10) |
| Salzspiegel | Flacher Salzsee | [world.js:11](./src/world.js#L11) |
| Windgrat | Verschneiter Gipfel | [world.js:12](./src/world.js#L12) |
| Glockenturm | Ort des Finales | [world.js:13](./src/world.js#L13) |
| Krypta der Namenlosen | Unterirdische Anlage mit Truhen und Haukes Hammer | [world.js:16](./src/world.js#L16) |
| Tilda Marn | Gießerin, gibt die Hauptquest | [story.js:51](./src/story.js#L51) |
| Hauke Eisen | Schmied, Händler, Nebenquest Hammer | [story.js:100](./src/story.js#L100) |
| Ilka Rohr | Kräuterkundige, Nebenquest Glimmhalme | [story.js:72](./src/story.js#L72) |
| Jonne | Kind, Nebenquest Liedscherben | [story.js:86](./src/story.js#L86) |
| Bruno Quell | Fischer, gibt Kampftipps | [story.js:115](./src/story.js#L115) |
| Orvane | Erste Glöcknerin, Endgegnerin mit gutem Grund | [actors.js:57](./src/actors.js#L57) |
| Hohler Wächter | Leere Rüstung, gefüllt mit Stille | [actors.js:55](./src/actors.js#L55) |
| Raunende | Vermummte mit Fernangriff | [actors.js:56](./src/actors.js#L56) |
| Wegelagerer, Hochlandwolf | Gefahren der Wildnis | [actors.js:53](./src/actors.js#L53) |
| Nachhall | Beste Klinge, liegt in der Krypta | [items.js:7](./src/items.js#L7) |

## Story

| Abschnitt | Inhalt | Code |
|---|---|---|
| Aufbruch | Alle Klänge verschwinden, Tilda schickt dich los. | [story.js:4](./src/story.js#L4) |
| Drei Klangsteine | Wächter besiegen, dann die Melodie nachspielen. Jeder Stein verrät etwas über Orvane. | [story.js:10](./src/story.js#L10) |
| Orvane | Sie hat die Klänge genommen, weil jeder Glockenschlag jemandem eine Erinnerung raubt. | [actors.js:57](./src/actors.js#L57) |
| Zwei Enden | Glocke schlagen oder zerspringen lassen. | [story.js:21](./src/story.js#L21) |

## Was Fans klassischer Fantasy-Rollenspiele vertraut vorkommt

Nur allgemeine Ideen des Genres, eigenständig umgesetzt.

| Idee | Code |
|---|---|
| Offene Welt, Schnellreise zu entdeckten Orten | [ui.js:113](./src/ui.js#L113) |
| Third Person mit Rolle, Zielerfassung und Ausdauer | [main.js:290](./src/main.js#L290) |
| Fertigkeiten steigen durch Benutzen | [state.js:50](./src/state.js#L50) |
| Stufenaufstieg mit Punkten | [state.js:43](./src/state.js#L43) |
| Nahkampf, Block, Bogen und Magie | [main.js:292](./src/main.js#L292) |
| Ausrüstung und Beute | [items.js:2](./src/items.js#L2) |
| Handel | [state.js:71](./src/state.js#L71) |
| Krypta mit Fackeln und Truhen | [world.js:177](./src/world.js#L177) |
| Tag und Nacht | [world.js:202](./src/world.js#L202) |

## Was anders ist

- Melodie-Rätsel an den Klangsteinen
- Stille Gebiete sind grau und dumpf. Mit dem Klang kehrt die Farbe zurück.
- Kein klarer Bösewicht: Beide Enden kosten etwas.
