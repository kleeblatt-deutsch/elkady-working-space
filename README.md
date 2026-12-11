# Elkady Working Space Online

An installable page for Ahmed's online lessons. The teacher makes one room per
class, sends the link, and the students join with a name and nothing else.

A static site: no build step, no backend, no API keys, no accounts. The room
itself runs on a free Jitsi server; this page only creates the room name, the
join link and the WhatsApp message.

## Files

| File | What it is |
| --- | --- |
| `index.html` | Entry page: manifest link, home-screen icons, stylesheet, the app script, service-worker registration |
| `app.js` | The whole app: brand and provider config, room creation, join screen, storage, clipboard, WhatsApp share |
| `app.css` | The styles: cream paper, near-black type, red accent, gold, the black-red-gold stripe, line-art mark |
| `manifest.webmanifest` | App name, short name, icons, `display: standalone`, theme colour |
| `sw.js` | Service worker: precaches the shell, network-first for page loads |
| `icons/*.png` | Home-screen icons: line-art camera in gold with the flag stripe, plus a maskable version |

## Two sides, one page

| URL | Side |
| --- | --- |
| `#/` | Teacher: create a class, copy the join link, send it on WhatsApp, open the room |
| `#/beitreten/<roomId>` | Student: the class name, a name field, and a button into the room |

The room name is random per class (`Elkady-Working-Space-Online-<class>-<6 letters>-<yymmdd>`)
and is stored in `localStorage` under `ews-rooms.v1`, so the same class keeps
its room. The link is the same on every device as long as the class name and
the room id are kept; clearing site data loses the list, not the rooms.

## Config

Everything brand- or provider-specific lives in `CONFIG` at the top of
`app.js`:

```js
provider: {
  label: "Freifunk München",
  base: "https://meet.ffmuc.net",
  roomPrefix: "Elkady-Working-Space-Online"
}
```

Point `base` at a self-hosted Jitsi later and nothing in the UI changes.

## The room

`meet.ffmuc.net` is a free public Jitsi run by Freifunk München: no account for
the teacher or the students, servers in Germany, camera, microphone, screen
share, chat to everyone, participant list, raise hand, mute-all for the
moderator, lobby and password. Browser-side local recording (a `.webm` saved to
the teacher's computer) is enabled there and is announced to the room; the
first person in the room is the moderator.

## Deploy on GitHub Pages

1. Upload the **contents** of this zip to the root of a repository, so
   `index.html` sits at the top level next to `app.js`.
2. Repository → Settings → Pages → Source: *Deploy from a branch* → branch
   `main`, folder `/ (root)` → Save.
3. Open `https://<user>.github.io/<repo>/` once in Chrome and install it.

Every path is relative (`./app.js`, `./icons/…`), so a project subpath works.

## Notes

- The service worker needs HTTPS (or localhost). GitHub Pages serves HTTPS.
- When any file changes, bump `VERSION` in `sw.js` (currently `ews-offline-v1`).
- The join link is built from the page's own address, so it is correct on
  whatever host this is deployed to. No URL is hardcoded.
