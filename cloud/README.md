# Cloud copy of the categories and playlists

A Cloudflare Worker that keeps two JSON documents: the Live TV categories, with their channels in order and the starred groups, and the playlists. The TV app keeps them up to date, and another app can read and change them.

Set it up, or update it after changing `worker.js`, with `npm run setup-cloud`. The address and the key are then in `app/live/cloud.local.js`, which git ignores. Anyone with the key can read and change the documents.

## Requests

Every request needs the header `Authorization: Bearer KEY`. The categories are at `/`, and the playlists at `/playlists`; both work the same way.

| Request | Answer |
|---|---|
| `GET /` | 200 and the document, or 404 if nothing has been saved yet |
| `PUT /` with the whole document | 200 and `{ "savedAt": 1798500000000 }` |

Errors are `{ "error": "…" }`: 401 for a wrong key, 400 for a document that is not valid.

## The categories

```json
{
  "format": 1,
  "savedAt": 1798500000000,
  "categories": [
    {
      "name": "News",
      "icon": "paper",
      "channels": [{ "id": "12345", "name": "Example News HD", "group": "World News" }]
    }
  ],
  "starredGroups": ["World News"]
}
```

- `savedAt`: when it was saved, in milliseconds since 1970. The Worker sets it.
- `id`: the provider's stream number, as text. The other app needs the playlist's address and login to play it: `/live/USER/PASSWORD/ID.m3u8`. For a playlist without such numbers, it is `group|name`.
- `name` and `group`: the channel's name and group in the playlist, to find it again if the numbers change. They can be missing.
- `icon`: `heart`, `film`, `paper`, `smile`, `note`, `book`, `globe` or `ball`. Missing in categories that the user added. `app/live/categories.js` has the drawings.

## The playlists

```json
{
  "format": 1,
  "savedAt": 1798500000000,
  "playlists": [
    { "id": "quranicaudio", "name": "Quranic Audio", "url": "https://example.com/list.m3u8", "starredGroups": ["A group"] }
  ]
}
```

- `id`: any text that no other playlist has. Keep it when the name or the address changes.
- `url`: the address of an M3U playlist, in full. It can hold a login, so do not show it.
- `starredGroups`: the names of the groups that come first, in this order. It can be missing. Keep it when changing something else.

## Keeping an app in step

1. Read the document when the app opens and when it comes back to the screen. If its `savedAt` is newer than the one the app has, use it.
2. After a change, send the whole document, and remember the `savedAt` in the answer.
3. If both changed, the newest change wins, for the whole document. Read it just before a change if the app has been open for long.

Cloudflare can take up to a minute to show a change everywhere, so ignore a document that is older than the one the app has.
