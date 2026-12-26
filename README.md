# Velora

This compact edition keeps a single copy of the artwork in `public/art`. Leave that folder in place when running the app. It includes all 25 catalog entries and the source code.

A responsive movie and web series catalog with a fullscreen-capable embedded player. The server stores titles and checks the admin PIN. Each browser keeps its own My List.

## Run the included build

Install Node.js 22.12 or later. From the extracted project folder run `node server.mjs` and open [Velora](http://localhost:3000/). The ready-to-run version uses only Node built-ins on the server. Set `PORT` to change the listening port.

## Manage the catalog

1. Open **Admin Panel** from the avatar menu or footer, or go to [/admin](http://localhost:3000/admin). The initial PIN is **9870**.
2. Choose **Add title** or use the pencil next to an existing title.
3. Choose **Movie** or **Web Series**. Paste an HTTPS player URL or the full iframe embed code into **Embed link or iframe**. The server extracts the iframe source. It discards the surrounding markup and scripts.
4. For series, use a single series player or choose **Add episode** for individual links. Give each episode its own season and episode number. If you supply both kinds of link, Watch Now opens the series player and the episode list remains available below it.
5. Add optional details and artwork. Use a vertical 2×3 poster and a horizontal 16×9 backdrop. Select **Feature on homepage** for the carousel and save. New titles also appear under Recently Added.
6. Choose **Lock panel** when finished. The session expires after 12 hours or a server restart.

Open [Ramayana](http://localhost:3000/?title=ramayana) to try the supplied third-party embed. The other 24 titles are sample entries with YouTube trailer links. Edit them to add your own full streams. Player availability, playback rights, ads, regional restrictions and embedding permissions depend on the provider. Use content and artwork you are authorized to distribute. The app does not download or host videos.

## Maintain the site

- To change the PIN, set the server environment variable `ADMIN_PIN` before starting the server. Use a long unique value and HTTPS before allowing public access. The default PIN is intended for the private preview.
- The server reads `catalog.json` until the first edit. It then stores the entire catalog in `data/titles.json`. Keep the data folder on persistent storage, back it up, and use one server process. The server exposes the build folder, the artwork in public/art and the API.
- To edit the interface, install dependencies with `npm ci`, run `npm run build`, then run `npm start`. Run `npm test` for the isolated server tests. Rebuild after changes to `src/`, `public/` or `index.html`.
- The starter data uses Cinemeta metadata, MetaHub artwork, and a Dune backdrop from TMDB. See `artwork-sources.json` for references and `licenses/` for code and font licenses. Ratings and Trending Now are curated examples.
