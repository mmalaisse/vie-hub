# vie-hub

The "Ma vie" apps: a personal PWA served by GitHub Pages from `main` (https://mmalaisse.github.io/vie-hub/). Each app is also a private Claude artifact with its own database. The pages here hold code only.

The study platform (Blocus Hub) lives in its own repository, `mmalaisse/App--tude-`, at https://mmalaisse.github.io/App--tude-/. Both sites share the origin `mmalaisse.github.io`, so localStorage data is common to both.

## Rule: no personal data in this repository
The repository is public. Never commit mails, agenda entries, second-brain notes, photos, health data or keys. All of that stays in the artifacts' private databases.

## "Ma vie" apps (private artifacts)

| App | Folder | Slug |
|---|---|---|
| Ma vie (hub) | `hub` | 499894bf-b478-48ec-ac68-283434410426 |
| Second cerveau | `cerveau` | 4c662aee-a1f0-424b-8bad-22de2999cbe1 |
| Mon année 2027 | `annee-2027` | 3e6e38c1-3394-48f3-a29e-59dfdbf14b0e |
| Athlete OS (beta) | `sport` | 4395f918-e0db-402b-982f-9a51f1d3af98 |
| Bilan jour & semaine | `bilan` | 5f53b2fb-a355-4248-a35d-734930669713 |
| Kit de marque (retiré du hub) | `marque` | 24e17e91-c58e-4c47-a5c1-992655869772 |
| Bibliothèque | `bibliotheque` | 67a473b5-46ca-46a4-a336-c80d4ed054f9 |
| Parole (oral FR) | `parole-fr` + `commun/parole.*` | a655fe9d-7a25-488a-a2a3-370129c6f2ab |
| Speak English | `parole-en` + `commun/parole.*` | a30603cd-fd84-41ae-8a1e-bcec1acc7b5e |
| Budget Erasmus | `budget` | 54aee7ad-dddd-42ed-b68a-c38a4d7f3b43 |
| Banque d'histoires (entretiens) | `entretiens` | 7d61a734-f139-4dbc-861e-3de9444fb620 |

### Standalone first (no Claude needed)
The apps run as a PWA on GitHub Pages (`https://mmalaisse.github.io/vie-hub/hub/` is the entry). Data lives in the browser's localStorage under `vie:<data-app>:<collection>`; all apps share one origin, so the hub reads and writes the other apps' data (`Store.peek` / `Store.poke`).
- `commun/store.js`: storage (artifact database when inside Claude, else localStorage), `Reglages`, `askIA` (Claude sample inside Claude, else free Gemini with the user's own key), "← Ma vie" link, service worker registration.
- `commun/sauvegarde.js` (loaded BEFORE `store.js`, also by Blocus Hub and Studio 2027 from this repository): dates every document (`vie:_dates`), keeps old versions and typed text for 60 days (IndexedDB `vie-secours`), copies everything to the `sauvegardes` branch of the private `second-cerveau` repository and merges between devices (newest wins, the other version stays recoverable). Photos, files and keys are not sent. `sauvegarde/` is the page to check it and get a text back.
- Any field must save while typing and flush on `pagehide`; never write a whole collection from memory, use `Store.put`. Pages refresh through `Store.onLive` when data changes elsewhere.
- `commun/notifs.js` + `push` handler in `sw.js`: phone notifications with the app closed. The subscription goes to the orphan `notifs` branch of the private `second-cerveau` repository, where a GitHub Actions job (`envoyer.js`) sends the reminders. Subscriptions are secret: never commit them here. No Claude needed: « Configurer mon téléphone » asks for a GitHub token in the banner (`Notifs.relier`), checks it, registers the phone and starts the online copy. Fallback without a token: a `MAVIE-NOTIF:` code that Claude decodes into `abonnements/<id>.json` on that branch. Jarvis's morning debrief is a `messages/AAAA-MM-JJ.json` file there, separate from the Ma vie reminders (neither replaces the other).
- Fixed-time reminders (meals 8:00/13:00/20:30, oral 8:15, Italian 12:45, calcul 17:45) ring through recurring events in the user's main Google Calendar: GitHub only runs the `notifs` job 2 or 3 times a day, so its reminders are a late catch-up, sent only if the thing is not done. Change a time in three places: the calendar, `RAP_DEF` (`hub/index.html`) and `DEFAUT` (`envoyer.js`, `notifs` branch).
- `jarvis/`: separate installable app (own manifest, `sw.js`, icon) that only receives Jarvis's debrief and shows the last one. Its subscription has `sujet: "jarvis"` on the `notifs` branch; while none exists, the debrief goes through Ma vie. On iPhone its storage is separate from Ma vie. Code `JARVIS-NOTIF:` is decoded by Claude like `MAVIE-NOTIF:`.
- `annee-2027/`: the single 2027 page (today with « Plus tard » and « Autre idée », goals for 1/2/3/6/12 months, my goals, calendar, 2026 debrief). `livret-2027/` only forwards to it. Daily ideas, postponing and exam lightening live in `commun/objectifs.js` (`actions`, `proposer`, `reporter`, `demanderJour`); a day whose document has `pret` is never refilled.
- Local durability in `commun/sauvegarde.js`: full double in IndexedDB `vie-coffre`, put back by itself when localStorage was wiped (marker `vie:_gcoffre`), and an optional real folder chosen by the user (`Sauvegarde.dossier`: `ma-vie.json`, `mes-textes.md`, 30 daily copies), merged on open. The entry point is hub → Réglages, not the side menu.
- Hub quick box « Qu'est-ce que tu veux faire aujourd'hui ? » (`hub/accueil.js`): a `hub:taches` item with an hour `h`, placed at a random free quarter hour, mirrored in the script-owned Google calendar « Ma vie · à faire » (`Google.poser`).
- `commun/google.js` + `pont-google/`: Google through the user's own Apps Script web app (no OAuth client ID). The user copies `Code.gs` and `appsscript.json` from the hub's « Brancher Google » window, deploys, and pastes the `/exec` URL; the first device fixes a random key, other devices join with the `#pont=` link or QR code (`commun/qr.js`, MIT). URL and key live in `vie:_gpont`, never synced. Actions: agenda, mails (read), Drive file list, reminders calendar, sync file. A change in `Code.gs` needs a new deployment version by the user.
- `commun/recevoir.js`: applies once each JSON of `vers-ma-vie/` in the private `second-cerveau` repository, read with the token of `vie:_ghtoken`. This is how personal facts (exam dates, goals, body data) and what the user dictates to Jarvis (tasks, expenses, sport sessions) reach the app; a file whose `avant` date has passed is skipped. It also copies the exam dates (`etudes:examens`) into Blocus Hub's `blocus-hub-v1`.
- `hub/accueil.js`: top of the home page, in the order the user chose: goals collage, weather sentence + next events, big calendar, week, quick note, to do today (routine, goals, agenda, tasks), then mode and the rest.
- `commun/objectifs.js`: the 2027 goals (photo, steps, my notes), the goal sheet opened from any page, the 3 daily actions and the month-by-month goal agenda. Data in `annee2027` (`objectifs`, `photos`, `actions`).
- `commun/routine.js`: the daily 30-minute routine (10 min clarity in Parole, 10 min translation in Italiano, 10 min calcul), auto-checked from each app's sessions.
- `semi-ironman/` + `commun/prepa.js` (opened from Athlete OS, same `sport` data): moving half-Ironman plan. The engine is pure (`generer`, `refaire`); one `sport:prepasem` document per week, `sport:prepajours` for tired/away/sick days, `sport:prepa/reglages`. Past, done and hand-moved sessions never move; nothing is ever caught up twice in a day. Done sessions are written to `sport:seances`.
- `commun/cerveau-auto.js`: turns what is written in the apps (goals, dossiers, journal, bilans, library, stories, sport, wishes, trips) into `auto-…` notes of the second brain; a note edited or deleted by hand is left alone.
- `commun/activite.js`: loaded by every app after `store.js`. Logs each change with its date, draws the month/year calendar at the bottom of each app, keeps one local copy of the data per day (14 kept). A new collection needs a line in its `SRC` table to show up in calendars and in the second brain.
- `budget/import.js`: bank CSV import, pure functions, no AI. Imported expenses have stable `csv-…` ids so the same file twice adds nothing; learned merchant categories live in `budget:reglages/regles`. Subscriptions are recomputed from the expenses, never stored.
- `decisions/`: decision journal (one document per decision, draft included, `relire` is the review date). The hub badge counts those to review.
- `guide/`: user guide of the latest features (static, no data); update it when one of them changes.
- `entretiens/`: the 5-question interview simulation is saved as a `preparations` document with a `sim` field.
- `commun/carte-cerveau.js` + `.css`: the drawn brain (one zone per theme, one dot per note) used by `cerveau/`; the same files are copied in `second-cerveau/app/public/`, keep both identical.
- `commun/pont.js` (hub and second brain): quick capture into the right app (Jarvis pre-fills it with `hub/#noter=text`; the user still clicks « Noter »), search across all data, external app links (`hub:liens`), share target, `.ics` export, Markdown export and upload of the second brain to a **private** GitHub repository (token kept in `vie:_ghtoken`, never synced).
- `hub/moteur.js`: the in-app daily engine (weather via Open-Meteo, stats, habits, syntheses, pistes, recap).
- Keys (Gemini, Apps Script key) are typed by the user in Ma vie → Réglages, stay in localStorage (doubled in the device's `vie-coffre`), and are stripped from the sync. Never commit them. The Gemini key saves as soon as it is pasted; an empty field never erases it, only « Effacer la clé » does.
- Pages load shared files from `../commun/`. The Italian app lives in its own repository, `mmalaisse/italienapp` (https://mmalaisse.github.io/italienapp/); `italien/` here only forwards to it, and it writes its practice days to `vie:italien:sessions`. Apps without a slug (italien, repas, focus, voyages, journal, decisions, style, dossiers, calcul) exist only in the PWA. Focus is kept for the screen-time reminder but is no longer in the menus.
- Goals, their steps and photos are personal: they come only from the private import file `ma-vie-vision.json` on the user's Drive, never from this repository.
- `dossiers`: open files (démarches, bank claim, jobs, associations, LinkedIn, lead gen, courses). Its content is personal: it comes only from the private import file `ma-vie-dossiers.json` on the user's Drive, never from this repository.

### Republishing a Claude artifact
Artifacts are flat: copy the app's `index.html` and the `commun/` files it loads into a temp folder, rewrite `../commun/x` to `x` (sed), then `publish_files` all of them at the root. Keep the capabilities already declared (db, sample, mcp, assets, speech).

## Protocol for every conversation
1. Read this file, then only the files the request touches. Do not read the whole repository or the second brain unless the request needs it.
2. Work and push on `main` (the live site), without a pull request. Test with Playwright on desktop and phone widths, with no console errors, before pushing; then check the live page.
3. If you build a new app, add a green button to the hub (`APPS` list in `hub/index.html`), a row to the table above and its folder to the list in `sw.js`.
4. When a change alters how things work, update this file in one or two lines, so that the next conversation starts from here.
5. The second brain (`cerveau/` page aside) is developed in its own private repository, `mmalaisse/second-cerveau`.

The apps on GitHub Pages update without Claude. The Claude artifact versions are an old backup: do not republish them unless asked.

## Accueil, bras droit et cerveau unique (janvier 2027)
- Accueil : une seule page longue, toutes les apps et tout le vision board visibles. Les onglets font défiler, ils ne cachent rien. Thème clair seulement.
- Ne jamais mettre `data-v` sur `body` : `closest('[data-v]')` l'attrapait et enregistrait « jour » comme date, ce qui arrêtait toute la page. Toujours cibler `button[data-v]`.
- `bras-droit/analyse.js` : moteur pur (navigateur et Node), utilisé aussi par les GitHub Actions du dépôt privé (notifs et analyse du lundi). Il juge et conseille, il ne liste pas les actions. Garder `module.exports` et l'URL du fichier.
- Un seul second cerveau : le dépôt privé. La page `cerveau/` lit ses dossiers `claude/`, `semaines/` et `pc/` avec le jeton de l'appareil, sauf `confidentiel`.
