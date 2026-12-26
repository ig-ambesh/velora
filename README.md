# Velora with Supabase

## Set up the catalog

1. Create a project in https://supabase.com/dashboard and open SQL Editor.
2. Run supabase.sql for an empty catalog. To include the existing 25 titles instead, use the separately supplied Velora-Setup.sql, which includes the same schema and starter records. Only run the starter script once to avoid restoring deliberately deleted entries.
3. In the project settings, find your project URL and a server secret key under API Keys. Use the sb_secret_ key or legacy service_role key. Never expose it in frontend code, in GitHub, or in chat.
4. In Render, choose a Node Web Service and set SUPABASE_URL, SUPABASE_SECRET_KEY, TMDB_API_KEY and ADMIN_PIN under Environment. Use a private PIN different from the sample. Set NODE_VERSION to 24. Use npm ci && npm run build for Build Command and npm start for Start Command.
5. For local testing, set the same variables in the shell and run node server.mjs with Node 24. Keep public/art next to dist in the compact download. The included build requires no npm installation.

Supabase is the only catalog store. The server uses the Supabase Data API with row-level security and service-role access. Make sure the Data API is enabled for the public schema. A failed database request never switches to local JSON. My List stores only saved IDs in each visitor's browser.

## Admin

Visit /admin to add titles manually or import from TMDB by title or IMDb ID. Review and publish to make entries visible. TMDB provides metadata and trailers. Supply authorized player links for full streams or individual episodes. Refresh updates existing linked records while preserving embeds. Only the supplied Ramayana entry has a full player link in the starter set.

Run npm test for the offline tests. This product uses the TMDB API but is not endorsed or certified by TMDB. See artwork-sources.json and licenses/ for credits.
