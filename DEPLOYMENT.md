# Deployment

## Node Server

```sh
npm install
npm run build
npm run start:public
```

`npm run start` binds `localhost`, which is what you want when you run the build on the machine that made it. `npm run start:public` binds every interface, which is what a host or a container needs; the Dockerfile below uses it.

The production server reads `PORT`, so most Node hosts can run the same start command:

```sh
PORT=3000 npm run start:public
```

Health checks can call:

```txt
/__resux/health
```

## Docker

```sh
docker build -t resux-app .
docker run --rm -p 3000:3000 resux-app
```

That build passes no secret: the Halal report is left unsigned and the server starts.

To sign the report, pass the secret to the build and give the running container the same secret. A signed build refuses to
start without it:

```sh
docker build --secret id=resux_halal_report_signing_secret,src=./.halal-secret -t resux-app .
docker run --rm -p 3000:3000 -e RESUX_HALAL_REPORT_SIGNING_SECRET="$(cat .halal-secret)" resux-app
```

The image runs as the `node` user and the app directory is owned by it.


## Nitro

Install the Nitro build dependencies:

```sh
npm install -D nitropack h3
```

Build Resux. The default production build creates both `.resux` and Nitro `.output`:

```sh
npm run build
node .output/server/index.mjs
```

Nitro reads `NITRO_PRESET` for provider-specific output. For example:

```sh
NITRO_PRESET=vercel npx nitro build
```

`resux build` keeps two entries in `nitro.config.ts` current: the generated plugins list, which registers the
framework's own Nitro plugins (the Halal report guard and the public-asset range handler), and the `.resux/public` and
`.resux/client` public asset entries. It only rewrites the shapes it wrote itself. If you edit either one, the build
leaves your version alone and, when the range plugin is no longer registered, warns that ranged requests for files in
`public/` will be served whole.
The generated Nitro handler wraps the Resux Node request handler. `resux build` runs Nitro from the project root so `.output` can be started with Node.

## Diagnostics

```sh
npm run inspect
npm run inspect -- --json
```

Production serving enables Resux default security headers. Disable them only when a host or reverse proxy owns those headers:

```sh
resux start . --no-security-headers
```
