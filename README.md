# resux-js-proof

A small Resux app whose pages exist to be checked, not read. Every claim the launch post makes about client bytes has a page here that demonstrates it, and `/measure` reports what the visitor's own browser did instead of asking them to open devtools.

Live: https://resux-js-proof.vercel.app

## Pages

| Page | What it is |
| --- | --- |
| `/` | The starter home page: one handler and a visible Vue island. |
| `/about` | A plain page from `pages/about.vue`. |
| `/static` | A page with no handler and no island. The server emits no script tag at all, so the browser downloads and runs nothing. |
| `/handler` | A page whose only client work is one click handler. The runtime is fetched when the button is pressed, not before. |
| `/island` | A page whose only client work is a Vue island. The runtime and Vue arrive at page load, before any click. |
| `/measure` | The measurement page. It reads `performance.getEntriesByType("resource")`, the document's own navigation entry and `<html data-rx-resume>` from the live document, and prints them. It also loads each of the three case pages in a frame and reports that frame's requests and its marker going from `pending` to `resumed`. |

## What `/measure` does and does not claim

Everything it prints is read at runtime, in the visitor's browser, after a button is pressed. There is no build-time table and no hard-coded number on that page.

The page cannot observe its own marker going from `pending` to `resumed`: its code only exists after the runtime has registered. It says so on the page, and it watches the transition in the framed pages instead, where the change happens after the frame has loaded and while the page's own code is already running.

Bytes are reported as the browser reports them: transferred size is what came over the network, and a resource served from the browser's cache shows 0 bytes transferred with its decoded size beside it.

## Run it

```bash
npm install
npm run dev      # http://localhost:3000
npm run build
npm start
```

## Deploy

The Vercel project is linked to this repository. Framework preset "Other", build command `npm run build`, output directory left empty: Resux writes `.vercel/output` itself. The build needs `RESUX_HALAL_REPORT_SIGNING_SECRET` (see `.env.example`) and `APP_ORIGIN`.

Updating the framework is a version bump of `resuxjs` in `package.json`.
