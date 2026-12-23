# Parent setup: hosting the game for the family

The game is a static site hosted on **Cloudflare Pages**, with **Cloudflare Access**
in front so only family email addresses can open it.

## 1. Cloudflare Pages (auto-deploy from GitHub)

1. Sign in at <https://dash.cloudflare.com> (free plan is enough).
2. **Workers & Pages → Create → Pages → Import an existing Git repository.**
3. Authorize the Cloudflare GitHub app for `Randy-Convergent/twin_adventure` only.
4. Build settings:
   - Production branch: `main`
   - Framework preset: `None` (or `Vite`)
   - Build command: `npm run build`
   - Build output directory: `dist`
   - Node version comes from `.nvmrc` (22).
5. Save and deploy. Every push to `main` updates production
   (`https://<project>.pages.dev`); every other branch gets a preview URL.

## 2. Cloudflare Access (family-only sign-in)

Cloudflare's documented way to protect a `pages.dev` site
(<https://developers.cloudflare.com/pages/platform/known-issues/#enable-access-on-your-pagesdev-domain>):

1. **Zero Trust** (left menu) → pick a team name, choose the **Free** plan.
   Under **Settings → Authentication**, make sure **One-time PIN** is on.
2. In the Pages project: **Settings → General → Access policy → Enable**.
   This creates an Access application for the preview URLs (`*.<project>.pages.dev`).
3. In **Zero Trust → Access → Applications**, edit that new application:
   - Change its domain from `*.<project>.pages.dev` to `<project>.pages.dev`
     (removes the `*.` so it covers production).
   - Session duration: **1 month**.
   - Policy **Family**: Action **Allow**, Include **Emails** → the family addresses.
4. Back in the Pages project, **enable the access policy again**. This creates a second
   application for the previews. Give it the same **Family** policy and 1-month session.
5. Public files for installing the app: add a **separate** self-hosted application
   (not a policy on the family app, because a Bypass policy there would open the whole
   site). Domain `<project>.pages.dev` with these paths only:
   `/manifest.webmanifest`, `/icons/*`, `/robots.txt`. Policy: Action **Bypass**,
   Include **Everyone**. A more specific path wins over the whole-site application.
6. Check: a private browser window on `https://<project>.pages.dev` asks for an email,
   while `https://<project>.pages.dev/manifest.webmanifest` and
   `https://<project>.pages.dev/icons/apple-touch-icon.png` open without one. If the icon asks
   for an email, the iPad may not be able to fetch it and can show a letter or a screenshot instead.

## 3. iPad

1. Open the site in Safari, enter the family email, type the PIN from the email.
2. Share → **Add to Home Screen**. Open it from the Home Screen once while online.
   The Home Screen game keeps its own sign-in and its own saved games, apart from Safari's, so it
   may ask for the email again. To bring a game over, use the save file in the pause menu.
3. The iPad keeps the icon from the day it was added. To get a new icon, download a save file
   first, delete the old icon (this deletes its saved game), then add it again.
4. After that it plays offline. New versions show "Update ready" next time it is online.

To let a friend's family play, add their email to the **Family** policy.
