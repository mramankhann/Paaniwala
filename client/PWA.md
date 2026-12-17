# Web PWA deployment

The web export includes a manifest, install icons, and a service worker. Native builds do not register the worker. The worker precaches static build files and offers an offline page for uncached navigation. Live orders, authentication, chat and other API operations require a network connection. API responses are never cached by the worker.

## Build and test

1. Set `EXPO_PUBLIC_API_URL` to the public HTTPS URL of the deployed backend before building. This value is included in the web bundle. Never put secrets in `EXPO_PUBLIC_` variables.
2. Run `npm ci`, then `npm run build:web` from the client directory.
3. Serve `dist` using a static server, for example `npx serve dist`. Open the localhost URL in a browser. In DevTools, inspect Application > Manifest and Service Workers. After the worker installs, test offline mode and the browser's install option.

## Deploy

On Vercel, select `client` as the project root and set `EXPO_PUBLIC_API_URL` in the environment settings. The included `vercel.json` configures the build and output directory. Deploy the backend separately and allow the frontend origin in backend CORS settings.

On another static host, run `npm run build:web` and publish `dist`. Serve the site at the domain root over HTTPS, with clean URLs mapped to the corresponding exported `.html` files. Serve `/sw.js` without long-lived caching and the manifest as `application/manifest+json`. Each build produces a new worker cache version when its contents change. Updates activate after existing controlled tabs close.

The service worker is intentionally disabled in the Expo development server. Test a production export on localhost or an HTTPS deployment.
