# Williamsport Flights

Williamsport Flights is an Angular 17 flight-tracking application for the Williamsport Regional Airport area (KIPT). It provides a live aircraft map, KIPT METAR and TAF weather reports, Google sign-in, and authenticated access to historical flight observations stored in MySQL.

## Features

- Live aircraft dashboard with automatic 5-second refreshes
- Interactive Leaflet/OpenStreetMap map with aircraft markers
- Search and filter by ICAO hex code, tail number, latitude, or longitude
- Aircraft details including altitude, speed, heading, and position
- Plain-language and raw METAR/TAF reports for KIPT
- Google OAuth authentication
- Historical aircraft, flight, and observation data
- Angular SSR support through Express

## Technology

- Angular 17 and Angular SSR
- Express
- TypeScript
- Leaflet/OpenStreetMap
- MySQL (`mysql2`)
- Google Identity/`angularx-social-login`
- Aviation Weather API

## Prerequisites

- Node.js 18 or newer
- npm
- MySQL/MariaDB
- A live ADS-B feed endpoint
- A Google OAuth 2.0 web client ID

## Installation

```bash
npm install
```

## Configuration

Create environment variables for the Express server.

| Variable | Required | Default | Purpose |
|---|---:|---|---|
| `PORT` | No | `4000` | SSR and API server port |
| `NODE_ENV` | No | unset | Set to `production` to send secure authentication cookies |
| `ADSB_API_URL` | No | `http://127.0.0.1:8000/aircraft` | Upstream live aircraft feed URL |
| `DB_HOST` | For history | - | MySQL host |
| `DB_PORT` | No | `3306` | MySQL port |
| `DB_USER` | For history | - | MySQL user |
| `DB_PASSWORD` | No | empty | MySQL password |
| `DB_NAME` | No | `williamsport_flights` | MySQL database name |
| `GOOGLE_CLIENT_ID` | For auth | environment client ID | Google OAuth audience/client ID |

Example:

```bash
export PORT=4000
export NODE_ENV=production
export ADSB_API_URL=http://127.0.0.1:8000/aircraft
export DB_HOST=127.0.0.1
export DB_PORT=3306
export DB_USER=williamsport
export DB_PASSWORD='replace-with-a-secret'
export DB_NAME=williamsport_flights
export GOOGLE_CLIENT_ID='your-google-client-id.apps.googleusercontent.com'
```

For Google sign-in, configure the same authorized JavaScript origin and client ID in:

- `src/environments/environment.ts` for development
- `src/environments/environment.prod.ts` for production
- `GOOGLE_CLIENT_ID` on the server

The live aircraft endpoint must return a JSON array. Each entry should contain these fields:

```json
{
  "hex": "a12345",
  "tailnumber": "N123AB",
  "longitude": -77.01,
  "latitude": 41.24,
  "altitude": 3500,
  "velocity": 142,
  "rotation": 270
}
```

The historical API expects these MySQL tables:

- `users`
- `user_sessions`
- `aircraft`
- `observations`

The application queries the following relationships and columns:

- `users`: `user_id`, `email`, `username`, `oauth_provider`, `oauth_identifier`
- `user_sessions`: `user_id`, `session_hash`, `expires_at`, `revoked`
- `aircraft`: `aircraft_id`, `icao_hex`, `tail_num`
- `observations`: `observation_id`, `aircraft_id`, `flight_id`, `observation_time`, `latitude`, `longitude`, `altitude`, `velocity`

Session records use a server-side SHA-256 hash of the random browser cookie. Browser session state is also stored locally for UI routing, while protected server endpoints remain enforced by the `williamsport_session` cookie.

## Development

Run the Angular development server:

```bash
npm start
```

The Angular server reads `proxy.conf.json` and forwards:

- `/api` to `http://127.0.0.1:4000`
- `/aircraft` to `http://127.0.0.1:8000`

Authentication and historical-data routes therefore require the Express server to run in another terminal:

```bash
npm run build
npm run serve:ssr:williamsportflights
```

The Express server listens on port `4000` by default.

## Production Build

```bash
npm run build
npm run serve:ssr:williamsportflights
```

The SSR build is generated in `dist/williamsportflights`. `server.ts` serves the built browser application and API routes from the same process.

A systemd unit example is included in `site.service`. Update its working directory and environment file before installing it.

## Tests

Run the Angular unit test suite:

```bash
npm test
```

## Application Routes

| Route | Access | Purpose |
|---|---|---|
| `/` | Public | Live aircraft dashboard |
| `/login` | Public | Google sign-in |
| `/history` | Authenticated | Search aircraft and inspect historical observations |

## API Routes

| Route | Method | Purpose |
|---|---|---|
| `/aircraft` | `GET` | Proxies the configured ADS-B JSON feed |
| `/api/weather/metar` | `GET` | Returns the latest KIPT METAR |
| `/api/weather/taf` | `GET` | Returns the latest KIPT TAF |
| `/api/auth/google` | `POST` | Verifies Google sign-in and creates a session |
| `/api/auth/logout` | `POST` | Revokes the server session and clears its cookie |
| `/api/history/aircraft` | `GET` | Searches aircraft; authentication required |
| `/api/history/aircraft/:aircraftId/flights` | `GET` | Lists historical flights; authentication required |
| `/api/history/aircraft/:aircraftId/flights/:flightId/observations` | `GET` | Lists flight observations; authentication required |

## External Services

- ADS-B provider: configured by `ADSB_API_URL`
- KIPT weather: `https://aviationweather.gov/api/data/`
- Map tiles: OpenStreetMap
- Authentication: Google OAuth

## Troubleshooting

- **Aircraft feed offline:** verify `ADSB_API_URL`, the upstream service, and that `/aircraft` returns JSON.
- **Google sign-in unavailable:** verify the client ID in both environment files and `GOOGLE_CLIENT_ID` on the server.
- **Historical data unavailable:** verify all `DB_*` values and confirm the required MySQL tables and columns exist.
- **Login session is lost:** confirm cookies are enabled and set `NODE_ENV=production` with HTTPS in a production deployment.
