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

1. **Zero Trust** (left menu) → pick a team name, choose the **Free** plan.
2. **Access → Applications → Add an application → Self-hosted.**
   - Name: `Twin Adventure`
   - Domains: `<project>.pages.dev` and `*.<project>.pages.dev` (previews)
   - Session duration: **1 month**
   - Identity: **One-time PIN** (email code)
3. Policy **Family** → Action **Allow** → Include **Emails** → the family addresses.
4. Second application (or policy) with Action **Bypass**, Include **Everyone**, for
   these paths only, so Safari can install the app to the Home Screen:
   `/manifest.webmanifest`, `/icons/*`, `/robots.txt`.
5. Optional, also recommended: in the Pages project, **Settings → General →
   Enable access policy** protects preview URLs automatically.

## 3. iPad

1. Open the site in Safari, enter the family email, type the PIN from the email.
2. Share → **Add to Home Screen**. Open it from the Home Screen once while online.
3. After that it plays offline. New versions show "Update ready" next time it is online.

To let a friend's family play, add their email to the **Family** policy.
