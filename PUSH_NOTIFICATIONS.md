# Daily web push reminders

The app sends one reminder at the selected local time (18:00 by default), and skips it when study activity has already been recorded that day. The server checks every 30 seconds and allows a five-minute catch-up window; browser and push-provider delivery can still be delayed.

## Configure the push server

1. Generate a VAPID key pair with `npx web-push generate-vapid-keys`.
2. Copy `.env.example` to `.env`, then set the generated public and private keys and a real `mailto:` or HTTPS `VAPID_SUBJECT`. Keep `.env` private.
3. For development, run `npm run push:server` and `npm run dev` in separate terminals. Vite proxies `/api` requests to the push server.
4. For deployment, run `npm run build` and `npm start`. Put the Node server behind HTTPS and configure the proxy to forward the original protocol; set `TRUST_PROXY=true` only when the server is behind a trusted reverse proxy.
5. Give `PUSH_DATA_DIR` a persistent, private directory in production. It stores browser push endpoints and reminder schedules; it does not store answers or quiz scores.

The app, API, and service worker should share the same origin. A static-only host such as GitHub Pages cannot send scheduled push notifications by itself. Push reminders need the Node server to remain online. On iPhone and iPad, web push generally requires adding the site to the Home Screen, as well as granting notification permission.

Reminders are opt-in under **Settings → Daily study reminder**. The browser stores the subscription; the server stores its endpoint, local reminder time, time zone, language, and the last study/reminder dates. Disabling reminders removes the server subscription and the browser subscription.
