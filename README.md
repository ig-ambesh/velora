# Velora

This compact edition keeps a single copy of the artwork in `public/art`. Leave that folder in place when running the app.

A responsive movie and web series catalog with a fullscreen-capable embedded player. The server stores titles and checks the admin PIN. Each browser keeps its own My List.

## Run the included build

Install Node.js 22.12 or later. From the extracted project folder run `node server.mjs` and open [Velora](http://localhost:3000/). The ready-to-run version uses only Node built-ins on the server. Set `PORT` to change the listening port.

## Import from TMDB

Velora includes 25 locally saved titles with TMDB ratings, credits and episode guides. Visitors can only search titles in that catalog. They cannot access TMDB searches, browsing, or import previews. The imported metadata remains available without a key. Remote artwork and trailers require internet access.

1. Open **Admin Panel** from the avatar menu or footer and unlock with the PIN.
2. On a new installation, choose **Connect TMDB**. Enter your 32-character API key once. Velora verifies it and saves it in the server's private `.env.local` file. Use HTTPS or localhost. Alternatively, set the server environment variable `TMDB_API_KEY` before launch. The download excludes your key.
3. Choose **Import from TMDB** and search by title or IMDb ID. You can also select Movies or Web Series to browse popular results. Choosing a title already in the catalog opens its editor.
4. Review the title and add a player URL or iframe for full playback. TMDB supplies metadata and links to available trailers. **Add episode** suggests the next episode name from the guide. You can publish just the details and add playback links later.
5. Choose **Publish title** to make the entry visible to visitors. Closing the review without publishing leaves the catalog unchanged.

**Refresh** updates linked titles only. It replaces metadata such as ratings, runtime, synopsis and credits. It keeps your embeds, playable episodes, custom images, custom trailers, existing IDs and featured selections. TMDB responses are cached for ten minutes. A series import includes up to 40 regular seasons and 1,000 episode listings. Credits show up to 12 principal cast members.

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
- Metadata and trailer links come from [TMDB](https://www.themoviedb.org/). This product uses the TMDB API but is not endorsed or certified by TMDB. Existing artwork uses MetaHub and TMDB. See `artwork-sources.json` and `licenses/` for references. Trending Now is a curated selection.
