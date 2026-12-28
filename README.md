# Hassan for LG TV

An LG webOS TV app with three modes on its home screen:

| Mode | State |
|---|---|
| Quran | Working: the full Quran Radio app, in `app/quran/` |
| Live TV | An empty screen for now, in `app/live/` |
| Playlists | Not built yet; the button shows "coming soon" |

On the remote, Left and Right move between the buttons and OK opens one. The number buttons open the modes directly: 1 for Quran, 2 for Live TV, 3 for Playlists. The home icon, or the red button anywhere, returns to the home screen; in Quran, Back only closes the settings or night mode. On the home screen, Back leaves the app.

## Install on the TV

Turn on **Dev Mode Status** and **Key Server** in the TV's Developer Mode app, then run:

```
npm run setup-tv
```

It connects to the TV, then packages, installs and opens the app. Node.js 20 or newer is needed.

## Test on a computer

```
google-chrome app/index.html
```

The arrow keys and Enter act as the remote.

## Project files

| File | Purpose |
|---|---|
| `app/index.html`, `app/home.css`, `app/home.js` | The home screen |
| `app/quran/` | The Quran mode, copied from the Quran Radio project |
| `app/live/` | The Live TV mode, empty for now |
| `app/appinfo.json` | App ID, name and version |
| `service/` | The background service that keeps the Quran stream steady |
| `scripts/setup-tv.js` | Connects to the TV and installs the app |

## Good to know

- **Adding a mode:** make a page for it, then put its address in `data-page` on its button in `app/index.html`. Give the page a home button, and make the red button go home too: the TV's own Back handling is off (`disableBackHistoryAPI`).
- **Changing the version:** update it in `app/appinfo.json`, and in both `version` and the `install-tv` script in `package.json`.
- **Quran fixes:** `app/quran/` is a copy, so changes in the original project do not arrive here by themselves.
