# Hassan TV for LG TVs

An LG webOS TV app with three modes on its home screen, and two rows of buttons that open other apps on the TV, such as Netflix and YouTube:

| Mode | State |
|---|---|
| Quran | Working: the full Quran Radio app, in `app/quran/` |
| Live TV | Plays the channels of an M3U playlist, in `app/live/` |
| Playlists | Plays any M3U playlists the user adds, in `app/playlists/` |

On the remote, the arrows move between the buttons and OK opens one. The coloured buttons open the modes: green for Quran, yellow for Live TV, blue for Playlists. The number buttons open the apps that show them: 1 for OSN+, 2 for Apple TV, 3 for TOD, 4 for Shahid, 5 for Yango Play, 6 for WATCH IT, 7 for Spotify, 8 for YouTube, 9 for the web browser. The home icon, or the red button anywhere, returns to the home screen; in Quran, Back only closes the settings or night mode, green opens night mode, yellow turns the screen off, blue opens the settings, and 0 stops or starts the radio. On the home screen, Back leaves the app.

## Install on the TV

Turn on **Dev Mode Status** and **Key Server** in the TV's Developer Mode app, then run:

```
npm run setup-tv
```

It connects to the TV, then packages, installs and opens the app. Node.js 20 or newer is needed.

## Set the Live TV playlist

The address is private, so it is kept out of git:

1. Copy `app/live/playlist.example.js` to `app/live/playlist.local.js`.
2. Paste the M3U playlist's address in the copy, between the quotes.
3. Run `npm run setup-tv`.

The TV keeps the channel list and downloads it again once a day, so only the first load is slow.

The address is inside the packaged app in `dist/`, so do not share that file.

Live TV opens the last channel watched. In the lists, Left and Right move between groups and channels, and OK plays. The buttons beside each list, one more press to the left or right, go to its start and end. The channels are numbered: typing a number goes to that channel in the list shown, or in full screen, in the group being watched. In full screen, Up and Down (or the channel buttons) change the channel, and OK or Back shows the lists again.

The green button or the search icon finds channels and categories by name: the channels are on the right, and the categories move to the top of the left list. The results stay at the top of the groups until the next search; an empty search removes them.

Your own categories come right after "All channels", each with an icon. A channel shows the icons of the categories it is in. There are eight to begin with: Favorites, Entertainment, News, Kids, Music, Quran, Global and Sports. The yellow button puts a channel in them, from the list or in full screen. In your own categories, the blue button moves the selected channel: Up and Down move it, OK saves and Back cancels. On one of the playlist's groups, the yellow button stars it: starred groups come right after your own categories. The settings icon is for adding, renaming and deleting them. They are kept on the TV, and in the cloud if you want.

In full screen, the blue button turns subtitles on and off. They only show on channels that send them (captions in the video). With subtitles on, channels play through hls.js instead of the TV's own player, which does not give the app any subtitles.

## Playlists

For any M3U playlist: live channels, videos or recordings. It starts with one, Quranic Audio. **Add a playlist** asks for a name and an address, and each playlist has Edit and Delete buttons. OK opens a playlist, with its groups on the left and their items on the right. Moving, numbers and the green search button work as in Live TV. The yellow button stars a group: starred groups come right after "All".

While a video or recording plays, OK pauses it, and Left and Right skip 10 seconds. Up and Down (or the channel buttons) change the item, and the next one of the group starts by itself at the end. On a live channel, OK shows the lists. Back goes from full screen to the lists, then to the playlists; only the red button and the home icon go to the home screen. What plays goes on until the home screen, or until Stop.

The playlists and their starred groups are saved on the TV, and in the cloud if you want. The cloud copy has their full addresses, with the login if there is one in them.

## Keep the categories and playlists in the cloud

So that another app can use your categories, their channels, the starred groups and the playlists, the TV can keep a copy of them in your own Cloudflare account. The free plan is enough. Run this once:

```
npm run setup-cloud
```

It opens Cloudflare's login page, puts the small program in `cloud/` online, makes a secret key and tests it. The address and the key go in `app/live/cloud.local.js`, which git ignores. Then run `npm run setup-tv`.

The TV sends each change after a few seconds, and gets the changes of other apps when Live TV or Playlists opens. If both changed, the newest change wins. The settings window, and the first screen of Playlists, tell if the cloud cannot be reached. Live TV's own playlist address is never sent. [cloud/README.md](cloud/README.md) tells how another app can use the copy. This needs Node.js 22.19 or newer.

## Back up the categories and playlists

Your categories, starred groups, playlists and settings are only on the TV, and are lost if the app is removed. With the TV on:

```
npm run backup-tv
npm run restore-tv
```

The first saves a copy in `backups/`, which git ignores. The second puts the newest copy back, and first saves what is on the TV as `before-restore-…`. What is put back also replaces the cloud copies, the next time Live TV and Playlists open. To put another copy back, add its name: `npm run restore-tv -- backups/FILE`. Both need Node.js 22 or newer.

## Test on a computer

```
google-chrome app/index.html
```

The arrow keys and Enter act as the remote.

## Project files

| File | Purpose |
|---|---|
| `app/index.html`, `app/home.css`, `app/home.js` | The home screen |
| `app/aurora.js` | The moving light behind the home screen, which takes the colours in the selected button's `data-colors` |
| `app/quran/` | The Quran mode, copied from the Quran Radio project |
| `app/live/live.js` | The Live TV lists, full screen and remote keys |
| `app/live/playlist.js` | Downloads and reads the playlist |
| `app/live/search.js` | Finds channels and categories by name |
| `app/live/categories.js` | The user's own categories |
| `app/live/stars.js` | The playlist's groups that are starred |
| `app/live/list.js`, `app/live/sync.js` | A list for any number of items, and keeping something the same as its cloud copy; Playlists uses them too |
| `app/live/cloud.js` | What is in the cloud copy of the categories |
| `app/live/cloud.local.js` | The address and key of the cloud copy; not in git |
| `app/live/dialogs.js` | The settings window, and choosing a channel's categories |
| `app/live/player.js` | Plays a channel and reconnects |
| `app/live/captions.js` | Shows the subtitles a channel sends |
| `app/live/lib/` | The full version of hls.js, which reads subtitles, and its license |
| `app/playlists/playlists.js` | A playlist's lists, full screen and remote keys |
| `app/playlists/chooser.js` | Choosing, adding and changing playlists |
| `app/playlists/saved.js` | The user's playlists |
| `app/live/playlist.local.js` | The private playlist address; not in git |
| `app/appinfo.json` | App ID, name and version |
| `service/` | The background service that keeps the Quran stream steady |
| `scripts/backup-tv.js` | Saves what the app keeps on the TV, and puts it back |
| `cloud/` | The Cloudflare Worker that keeps the cloud copies, and how to use it from another app |
| `scripts/setup-cloud.js` | Puts the Worker online and makes its key |
| `scripts/setup-tv.js` | Connects to the TV and installs the app |

## Good to know

- **Adding a TV app to the home screen:** copy one of the buttons with `data-app` in `app/index.html`, put the app's ID in its `data-app`, and its icon in `app/apps/`. The app must be installed on the TV. A row fits nine.
- **Adding a mode:** make a page for it, then put its address in `data-page` on its button in `app/index.html`. Give the page a home button, and make the red button go home too: the TV's own Back handling is off (`disableBackHistoryAPI`).
- **Changing the version:** update it in `app/appinfo.json`, and in both `version` and the `install-tv` script in `package.json`.
- **Changing the app icon:** give the new files new names, and put them in `app/appinfo.json`. The TV's menu keeps showing the old picture if the names stay the same.
- **Quran fixes:** `app/quran/` is a copy, so changes in the original project do not arrive here by themselves.
