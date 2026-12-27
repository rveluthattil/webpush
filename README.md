# Targeted Web Push Demo

A small Express application that demonstrates targeted browser push notifications. A browser registers a service worker, subscribes to push messages for a user ID, and receives notifications sent by the server.

## What the app does

The app has three parts:

1. **Browser UI** - [`public/index.html`](public/index.html) provides controls for registering a user, sending a message, and viewing received push data.
2. **Browser client and service worker** - [`public/client.js`](public/client.js) creates the push subscription. [`public/sw.js`](public/sw.js) receives push events in the background, displays an OS notification, and sends data to open app tabs.
3. **Express server** - [`server.js`](server.js) serves the static UI, exposes the VAPID public key, stores subscriptions in Upstash Redis, and sends notifications with `web-push`.

## Architecture

```text
Browser UI
  |
  | GET /vapid-public-key
  | POST /subscribe { userId, subscription }
  | POST /send-notification { targetUserId, title, body, customData }
  v
Express server
  |
  | web-push.sendNotification(subscription, payload)
  v
Push service (browser vendor)
  |
  v
Service worker (`/sw.js`)
  |-- showNotification(...) --> OS notification
  `-- postMessage(...)       --> open browser tab live feed
```

### Request flow

1. The user enters a user ID and selects **Enable Notifications**.
2. The client registers `/sw.js` and asks the browser for notification permission.
3. The client requests the VAPID public key from `GET /vapid-public-key`.
4. The browser creates a push subscription using the VAPID public key.
5. The client sends that subscription and the user ID to `POST /subscribe`.
6. The server stores the subscription under a Redis key such as `subs:alice`.
7. The user enters a target user ID and message, then selects **Send Push to Target User**.
8. The server looks up that user's subscriptions and sends a JSON payload with `web-push`.
9. The browser vendor's push service delivers the event to the registered service worker.
10. The service worker displays an OS notification and sends the payload to every open app tab.
11. The open tab adds the received title, body, and custom data to its live feed.

## API endpoints

### `GET /vapid-public-key`

Returns the public VAPID key used by the browser to create a subscription.

```json
{
  "publicKey": "..."
}
```

### `POST /subscribe`

Associates a browser push subscription with a user ID.

```json
{
  "userId": "alice",
  "subscription": {
    "endpoint": "...",
    "keys": {
      "p256dh": "...",
      "auth": "..."
    }
  }
}
```

The server replaces an existing subscription with the same endpoint for that user.

### `POST /send-notification`

Sends a notification to every stored subscription for a user.

```json
{
  "targetUserId": "alice",
  "title": "Alert for alice",
  "body": "Your order has shipped",
  "customData": {
    "orderId": 402,
    "status": "SHIPPED"
  }
}
```

The server uses default title/body values when omitted. Failed or expired subscriptions are removed from the Redis subscription list.

## Prerequisites

- Node.js and npm
- A modern browser with service worker, Push API, and Notification API support
- HTTPS in production; `localhost` is treated as a secure context for local development

## Configuration

Create a file named `env` in the project root:

```dotenv
PUBLIC_VAPID_PUBLIC_KEY=your_public_vapid_key
VAPID_PRIVATE_KEY=your_private_vapid_key
UPSTASH_REDIS_REST_URL=https://your-database.upstash.io
UPSTASH_REDIS_REST_TOKEN=your_rest_token
```

The server loads this file with `dotenv` and uses it to configure `web-push` and Upstash Redis.

To generate a VAPID key pair, use the `web-push` package:

```bash
npx web-push generate-vapid-keys
```

Keep the private key secret. Never expose it in browser code or commit it to source control.

The Redis REST token is also sensitive and must remain server-side.

## Install and run

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create the `env` file described above.

3. Start the app:

   ```bash
   npm run prod
   ```

   For automatic restarts while editing:

   ```bash
   npm run dev
   ```

4. Open <http://localhost:3000> in a browser.

5. Enter a user ID and select **Enable Notifications**. Approve the browser notification permission prompt.

6. Keep the same user ID as the target, enter a message, and select **Send Push to Target User**.

## Deploy to Vercel

1. Create an Upstash Redis database and connect it to the Vercel project.
2. Add the following environment variables to the Vercel project:

   ```dotenv
   PUBLIC_VAPID_PUBLIC_KEY=your_public_vapid_key
   VAPID_PRIVATE_KEY=your_private_vapid_key
   UPSTASH_REDIS_REST_URL=https://your-database.upstash.io
   UPSTASH_REDIS_REST_TOKEN=your_rest_token
   ```

   Vercel integrations may instead provide `KV_REST_API_URL` and `KV_REST_API_TOKEN`. The current server explicitly reads the `UPSTASH_REDIS_REST_*` names, so use those names when configuring the project manually.

3. Import the repository into Vercel and deploy it.
4. Redeploy after changing environment variables.

The `env` file is only for local development. Do not upload it or commit it to the repository. Vercel environment variables are injected into the deployed server process.

### `web-push` ESM compatibility

`web-push` 4.x is an ECMAScript module, while the project uses CommonJS (`"type": "commonjs"` in `package.json`). A CommonJS `require('web-push')` fails on Vercel with `ERR_REQUIRE_ESM`.

The server loads `web-push` with dynamic import:

```javascript
const webpush = await import('web-push');
```

This is supported by CommonJS and allows the server to use the package's ESM exports. Do not replace it with a static `require('web-push')`.

## Development notes

- The server listens on port `3000`.
- Subscriptions are stored in Upstash Redis under keys like `subs:<userId>`.
- Redis is created separately in Upstash or through a Vercel integration; the application only creates and updates keys.
- The app does not include authentication or authorization. A production app should verify users and protect subscription and notification endpoints.
- Redis credentials must be available to the server process. They are never sent to the browser.
- The service worker sends received payloads to every open app tab, while the OS notification is shown by the browser.
- The notification click handler focuses an existing app tab or opens `/` if no app tab is open.
