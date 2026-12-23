# NYC list

A shared New York to-do list that plans the days and the routes. Static files, no build step.

- `config.js`: Firebase web app settings
- `firestore.rules`: paste into Firebase, Firestore Database, Rules
- `cloud.js`: built from `cloud.src.js` with `npx esbuild cloud.src.js --bundle --minify --format=iife --target=safari15` (needs `npm i firebase@11`)

Lists open only through their private link. Don't put a list link in this repository.

Map data © OpenStreetMap contributors and Overture Maps Foundation. Timetables: MTA.
