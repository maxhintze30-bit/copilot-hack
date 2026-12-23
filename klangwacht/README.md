# Klangwacht

Ein eigenständiges, düsteres Open-World-Rollenspiel in der dritten Person für den Browser (Three.js, Vite). Varnholm hat seinen Klang verloren. Du weckst drei Klangsteine, stellst die erste Glöcknerin und entscheidest über das Ende.

```bash
npm install
npm run dev     # spielen
npm test        # Regeln testen
npm run build   # fertige Dateien in dist/
```

## Steuerung

| Taste | Aktion |
|---|---|
| WASD, Umschalt, Maus | Laufen, sprinten, umsehen |
| Linke Maustaste (J) | Leichter Hieb, mehrfach für eine Kette; mit Bogen: Schuss |
| Umschalt + Klick (K) | Schwerer Hieb |
| Leertaste | Rolle, im Stand Schritt zurück |
| L oder mittlere Maustaste | Gegner erfassen |
| Rechte Maustaste | Block |
| C | Sprung |
| Q, R, F, X | Stoßton, Heilklang, Trank, Waffe wechseln |
| E, I, M, Esc | Benutzen, Ausrüstung, Karte, Optionen |

Auf dem Handy erscheinen Touch-Tasten. Der Spielstand liegt im Browser.

## Aufbau

- `src/rig.js`, `src/clips.js`: Bewegungssystem mit eigenen Posen, Fußkontakt und Umhang
- `src/landschaft.js`, `src/world.js`, `src/post.js`: Gelände, Pflanzen, Bauten, Licht und Dunst
- `tools/`: Blender- und Texturwerkzeuge, mit denen die Dateien in `public/a` entstanden sind

Namen, Orte und Story mit Codezeilen: [WELT.md](./WELT.md). Herkunft der Vorlagen: [LIZENZEN.md](./public/LIZENZEN.md)
