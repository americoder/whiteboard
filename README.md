# Whiteboard

A single-page whiteboard that syncs across devices through Supabase. GitHub Pages serves this folder from the repository root on `main`:

https://americoder.github.io/whiteboard/

## What is in the site

- `index.html` — the app
- `manifest.json` and `icon-192.png` — Add to Home Screen
- pdf.js and `@supabase/supabase-js` load from jsDelivr when the page is online

The only Supabase credential in the page is the publishable key. Do not put the service-role key in this repository.

## Supabase

The project is already provisioned. The page talks to it directly:

- URL: `https://envpotcffcocnwhqzyio.supabase.co`
- Tables: `public.boards`, `public.board_objects` (soft deletes, realtime, owner-only RLS), `public.user_prefs` (one row per user for Defaults; owner-only RLS)
- Storage: private bucket `board-files`, 50 MB, path `<user id>/<board id>/<file id>-<filename>`

Sign-in is email and password. Turn **email confirmation off** in the Supabase Auth settings so a new account can sign in immediately. While confirmation is on, sign-up creates the user but the password sign-in waits until the address is confirmed.

Defaults sync through `public.user_prefs`. The migration is `supabase/migrations/20261211190500_user_prefs.sql`. Until that table exists, Defaults stay in this browser’s localStorage.

## Pages

1. Push this folder to the `main` branch of the public `americoder/whiteboard` repository.
2. In the repository settings, set Pages to deploy from the `main` branch, folder `/` (root). A `.nojekyll` file is included so Pages serves every file as-is.
3. Open the site, create an account, and sign in on each device with the same email. The session stays in the browser.

On a phone, use the browser menu and choose **Add to Home Screen**. An S Pen draws with pressure. While a pen is in use, a finger pans instead of drawing. The pen-mode button in the zoom cluster locks that behavior on all the time.

## Local check

Open `index.html` through any static server. Add `?mock=1` only on `localhost` / `127.0.0.1` to point the client at `http://127.0.0.1:8787` instead of Supabase. That hook is for a local stand-in when email confirmation blocks a real sign-up. The hosted site never uses it.
