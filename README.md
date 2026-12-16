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
- Server-only: `private.app_secrets` (RLS on, no grants to `anon`, `authenticated`, or `public`) and `public.get_xai_key()` for the AI function
- Storage: private bucket `board-files`, 50 MB, path `<user id>/<board id>/<file id>-<filename>`

Sign-in is email and password. Turn **email confirmation off** in the Supabase Auth settings so a new account can sign in immediately. While confirmation is on, sign-up creates the user but the password sign-in waits until the address is confirmed.

Defaults sync through `public.user_prefs`. The migration is `supabase/migrations/20261211190500_user_prefs.sql`. Until that table exists, Defaults stay in this browser’s localStorage.

## Pages

1. Push this folder to the `main` branch of the public `americoder/whiteboard` repository.
2. In the repository settings, set Pages to deploy from the `main` branch, folder `/` (root). A `.nojekyll` file is included so Pages serves every file as-is.
3. Open the site, create an account, and sign in on each device with the same email. The session stays in the browser.

On a phone, use the browser menu and choose **Add to Home Screen**. An S Pen draws with pressure. While a pen is in use, a finger pans instead of drawing. The pen-mode button in the zoom cluster locks that behavior on all the time.

## AI command

The toolbar prompt, `/`, or Ctrl/Cmd+K opens a command bar. A request such as “add a timeline 2020–2025 with these events” is sent to Grok with a short description of the selection, or of the objects currently on screen. The reply is a JSON object `{create, update, delete}` in the board’s object format. The page checks it, gives new objects fresh ids, moves the created group to the center of the view, and applies the whole change as one undo step. It then syncs the same way as any other edit.

The xAI key typed into that panel is stored only in this browser’s localStorage (`whiteboard.ai.xaiKey`). It is not written to Supabase and it is not in this repository. The model name is stored the same way (`whiteboard.ai.model`) and defaults to `grok-4.7`. Direct browser requests and the Edge Function both omit `search_parameters`. xAI rejects that field because live search is deprecated.

If the key field is empty, a signed-in session calls the Edge Function `ai-command`. The function allows only the board owner. It reads `XAI_API_KEY` from the function secret or, when that secret is unset, from `private.app_secrets` through `public.get_xai_key()`. Pushing this repo does not deploy the function. Until a key is saved in this browser, or the function is deployed and a key is available to it, the panel says so. The bar shows xAI’s error text as returned.

`private.app_secrets` holds server-only secrets: `name` text primary key, `value` text not null, `updated_at` timestamptz not null default `now()`. RLS is on and there are no policies, so the Data API cannot read rows. There are no grants to `anon`, `authenticated`, or `public`. `public.get_xai_key()` returns text, is `security definer` with `search_path` set to `private, pg_temp`, and only `service_role` may execute it. The migration is `supabase/migrations/20261216014500_private_app_secrets.sql`. Do not put a key value in that file or anywhere else in this repository. Those objects are already on the hosted project; the migration records them.

Deploy the function when you want the shared proxy:

1. Install the [Supabase CLI](https://supabase.com/docs/guides/functions) and run `supabase login`.
2. From this folder, link the existing project: `supabase link --project-ref envpotcffcocnwhqzyio`.
3. Give the function a key without committing it. Either set the secret: `supabase secrets set XAI_API_KEY=your-xai-key --project-ref envpotcffcocnwhqzyio`, or leave the secret unset and keep the row named `XAI_API_KEY` in `private.app_secrets`. If that table is missing, apply `supabase/migrations/20261216014500_private_app_secrets.sql` first, then insert the key in the SQL editor. Do not commit the insert.
4. Deploy: `supabase functions deploy ai-command --project-ref envpotcffcocnwhqzyio`.

Leave JWT verification on (the platform default). The function rejects anyone who is not the board owner. The source is `supabase/functions/ai-command/index.ts`.

## Local check

Open `index.html` through any static server. Add `?mock=1` only on `localhost` / `127.0.0.1` to point the client at `http://127.0.0.1:8787` instead of Supabase. That hook is for a local stand-in when email confirmation blocks a real sign-up. The hosted site never uses it.
