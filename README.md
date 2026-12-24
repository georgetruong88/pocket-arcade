# Pocket Arcade

Three web games bundled into a single iOS app, so they use only **one** of the
three sideload slots a free Apple ID allows:

- **Obsidian Gambit** — chess against Cthulhu (from `cthulhu-chess`)
- **Immortal Ascension** — cultivation idle game (from `immortal-ascension`)
- **Bài Ma Thuật** — magic card duel (from `magic-card-duel`)

A floating ⌂ button in each game returns to the menu.

Game content is vendored (copied) from the source repos. To update a game,
re-copy its web files into `web/games/<name>/` and re-append the
`arcade-home.js` script tag before `</body>`.

The IPA is built unsigned by GitHub Actions (`.github/workflows/ios-ipa.yml`)
and sideloaded via AltStore/Sideloadly.

App icon: composited from the "video game" emoji by [OpenMoji](https://openmoji.org),
CC BY-SA 4.0. Menu tile art comes from each game's own icon
(Immortal Ascension tile also derives from OpenMoji, CC BY-SA 4.0).
