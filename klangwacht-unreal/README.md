# Klangwacht für Unreal Engine 5

Eigenständiges Third-Person-Rollenspiel mit eigener Welt, eigenen Figuren und eigener Geschichte. Stand: Importdaten sind fertig, das Unreal-Projekt selbst fehlt noch.

## Einrichten (Windows-PC)

1. Epic Games Launcher installieren, darin unter „Unreal Engine > Bibliothek“ die neueste 5er-Version installieren.
2. Visual Studio 2022 mit der Auswahl „Spieleentwicklung mit C++“ installieren.
3. Dieses Repo klonen und auf den Branch `claude/gallant-pasteur-08wdos` wechseln.

## Inhalt von `Import/`

| Ordner | Inhalt |
|---|---|
| `figuren/` | 10 Figuren mit 43 Knochen und je 36 Bewegungen (GLB) |
| `waffen/`, `bauten/`, `natur/` | Waffen, Gebäude, Bäume, Felsen, Farne (GLB) |
| `gelaende/` | `hoehe.png` 1009 × 1009, 16 Bit, und fünf Ebenenmasken |
| `texturen/` | Oberflächen (JPG/PNG) und Himmelslicht (HDR) |
| `daten/` | Materialwerte, Trefferfenster, Platzierung, Gegner, Gegenstände, Orte, Texte |

## Maße

- GLB: Meter, Y oben. Die Bauten liegen schon an ihrer Weltposition.
- Höhe in Metern = (Pixelwert − 32768) / 128. Ein Pixel ist 1 m, die Bildmitte ist der Dorfplatz. Bildspalte = X, Bildzeile = Z.
- `platzierung.json`: je Eintrag Ort (3), Drehung als Quaternion (4), Größe (3).
- `bewegungen.json`: Zeiten in Sekunden, `vortrieb` in Metern an 21 gleichmäßigen Stellen.

## Noch nicht enthalten

Unreal-Projekt mit Spiellogik, Materialien, der Wolf, die im Browser erzeugten Mauer- und Dachbilder (Material `erzeugt`) und Ton.

Neu exportieren: `klangwacht/tools/unreal/`. Herkunft der Vorlagen: [LIZENZEN.md](./LIZENZEN.md)
