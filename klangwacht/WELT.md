# Welt und Story

Klangwacht ist eine eigene Erfindung. Die Namen sind **keine** umbenannten Figuren oder Orte aus einem anderen Spiel, deshalb gibt es keine Spalte mit Originalnamen.

## Namen und Orte

| Name | Was es ist | Code |
|---|---|---|
| Varnholm | Das Hochland, in dem alles spielt | [story.js:5](./src/story.js#L5) |
| Hellgrund | Startdorf mit glockenförmigen Häusern | [world.js:5](./src/world.js#L5) |
| Flüsterhain | Dunkler Wald, erster Klangstein | [world.js:6](./src/world.js#L6) |
| Salzspiegel | Flacher Salzsee mit Kristallen | [world.js:7](./src/world.js#L7) |
| Windgrat | Verschneiter Gipfel | [world.js:8](./src/world.js#L8) |
| Glockenturm | Ort des Finales | [world.js:9](./src/world.js#L9) |
| Tilda Marn | Gießerin, gibt die Hauptquest | [story.js:50](./src/story.js#L50) |
| Ilka Rohr | Kräuterkundige, Nebenquest Glimmhalme | [story.js:71](./src/story.js#L71) |
| Jonne | Kind, Nebenquest Liedscherben | [story.js:85](./src/story.js#L85) |
| Bruno Quell | Fischer, gibt Kampftipps | [story.js:99](./src/story.js#L99) |
| Orvane | Erste Glöcknerin, Endgegnerin mit gutem Grund | [actors.js:47](./src/actors.js#L47) |
| Schlucker | Schnelles, kleines Stillwesen | [actors.js:44](./src/actors.js#L44) |
| Hohlklang | Langsames, schweres Stillwesen | [actors.js:45](./src/actors.js#L45) |
| Flüsterer | Stillwesen mit Fernangriff | [actors.js:46](./src/actors.js#L46) |

## Story

| Abschnitt | Inhalt | Code |
|---|---|---|
| Aufbruch | Alle Klänge verschwinden, Tilda schickt dich los. | [story.js:4](./src/story.js#L4) |
| Drei Klangsteine | Wächter besiegen, dann die Melodie nachspielen. Jeder Stein verrät etwas über Orvane. | [story.js:10](./src/story.js#L10) |
| Orvane | Sie hat die Klänge genommen, weil jeder Glockenschlag jemandem eine Erinnerung raubt. | [story.js:16](./src/story.js#L16) |
| Zwei Enden | Glocke schlagen oder zerspringen lassen. | [story.js:21](./src/story.js#L21) |

## Was Oblivion-Fans vertraut vorkommt

Nur allgemeine Ideen des Genres, eigenständig umgesetzt.

| Idee | Code |
|---|---|
| Offene Welt, Ziele in freier Reihenfolge | [world.js:4](./src/world.js#L4) |
| Haupt- und Nebenquests | [story.js:30](./src/story.js#L30) |
| Stufenaufstieg mit eigenen Werten | [state.js:34](./src/state.js#L34) |
| Nahkampf, Magie und Tränke gemischt | [main.js:232](./src/main.js#L232) |
| Tag und Nacht | [world.js:255](./src/world.js#L255) |
| Gespräche mit Auswahl | [main.js:146](./src/main.js#L146) |

## Was anders ist

- Melodie-Rätsel statt Schlösser und Schalter
- Stille Gebiete sind grau und dumpf. Mit dem Klang kehrt die Farbe zurück.
- Kein klarer Bösewicht: Beide Enden kosten etwas.
