# VPWAchat (vpwa-26-voros-beres)

## Spustenie projektu

Potrebné: Node.js 22.12+ (alebo 24/26) a bežiaci PostgreSQL.

### 1. Databáza

```bash
createdb vpwa_chat
```

### 2. Backend (AdonisJS + socket.io, port 3333)

```bash
cd backend
npm install
```

Vytvor `backend/.env`:

```dotenv
TZ=UTC
PORT=3333
HOST=localhost
LOG_LEVEL=info
APP_KEY=<lubovolny nahodny retazec, min. 32 znakov>
APP_URL=http://localhost:3333
NODE_ENV=development
SESSION_DRIVER=cookie
DB_HOST=127.0.0.1        # alebo /var/run/postgresql pre unix socket
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=postgres
DB_DATABASE=vpwa_chat
```

```bash
node ace migration:run
npm run dev
```

### 3. Frontend (Quasar, druhý terminál v koreni repozitára)

```bash
npm install
npx quasar dev
```

Používateľov si vytvoríš cez stránku Register. Real-time funkcie (správy, pozvánky,
stav, „is typing") vyskúšaš najlepšie s dvoma používateľmi v dvoch prehliadačoch
(alebo jedno okno v anonymnom režime).

### Format & Lint the files

```bash
pnpm run lint
# or: yarn/npm/bun run lint
```

...or just check formatting & linting:

```bash
pnpm run lint:check
# or: yarn/npm/bun run lint:check
```

### Build the app for production

```bash
quasar build
```

### Customize the configuration

See [Configuring quasar.config.js](https://v2.quasar.dev/quasar-cli-vite/quasar-config-file).
