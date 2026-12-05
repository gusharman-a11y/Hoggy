# Runbook

Internal. What to do when something on the live site needs switching off or checking. Each entry names the switch, who can use it, how long it takes, and how to undo it.

## Offline copy (service worker, itinerary slice 7)

The app registers a service worker (`/sw.js`, built by `lib/sw.js`). It keeps the app's shell and the public conference lists so a trip page opens with no connection.

### Switch it off for everyone: `HOGGY_SW=off`

| | |
|---|---|
| When | A bad worker: pages blank or stale for doctors, and a new deploy does not fix it |
| How | Set the environment variable `HOGGY_SW=off` on the Vercel project (Production), then redeploy |
| What it does | `/sw.js` becomes a worker with no fetch handler. It deletes every `hoggy-*` cache and unregisters itself. The app page carries `<meta name="hoggy-sw" content="off">`, so it registers nothing and removes any worker and caches it finds |
| How fast | A browser is clean after its next online load of Hoggy. A doctor who never comes online keeps the old offline copy until they do |
| Data | Trips, typed bookings and the saved itinerary copy live in the page's local storage. The switch does not touch them |
| Undo | Remove the variable and redeploy. Browsers register the worker again on their next load |
| Check | `curl -s https://<host>/sw.js` starts with `/* Hoggy service worker: switched off on the server` |

This is a production setting. Angus, or someone he names, changes it.

### Switch it off in one browser: `/sw-off`

| | |
|---|---|
| When | One doctor's browser is stuck, for example when support is on the phone with them |
| How | Open `https://<host>/sw-off` in that browser |
| What it does | Unregisters the worker and deletes Hoggy's caches in that browser. The app stops registering one there |
| Data | Trips and bookings stay |
| Undo | `https://<host>/sw-off?on`, then open Hoggy once online |
