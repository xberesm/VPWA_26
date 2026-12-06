# VPWAchat (vpwa-26-voros-beres)

Webová chatovacia aplikácia – Quasar (Vue 3) frontend, AdonisJS + socket.io backend, PostgreSQL.
Podrobný popis je v [DOC.md](DOC.md), pdf verzia poslaná v odovzdaní UIS. Diagramy a obrázky dostupné v pdf verzii.

## Setup


### 1. Databáza

Potrebné PostgreSQL

```bash
createdb vpwa_chat
```

### 2. Backend (AdonisJS + socket.io, port 3333)

```bash
cd backend
npm install
```

Vytvor `backend/.env`:
Potrebný na pripojenie DB

Príklad:

```dotenv
TZ=UTC
PORT=3333
HOST=localhost
LOG_LEVEL=info
APP_KEY=
APP_URL=http://localhost:3333
NODE_ENV=development
SESSION_DRIVER=cookie
DB_HOST=127.0.0.1        # alebo /var/run/postgresql pre unix socket
DB_PORT=5432
DB_USER=postgres         # defaul value / change if needed
DB_PASSWORD=postgres     # defaul value / change if needed
DB_DATABASE=vpwa_chat    # defaul value / change if needed
```

Vygenerovanie `APP_KEY` (zapíše ho priamo do `backend/.env`):

```bash
node ace generate:key
```

Vytvorenie tabuliek.
```bash
node ace migration:run
```

### 3. Frontend (root)

```bash
npm install
cd src-pwa && npm install && cd ..   # balíky pre PWA (service worker, Workbox)
```

Frontend sa predvolene pripája na `http://localhost:3333`. Inú adresu backendu
nastavíš v `.env` v koreni repozitára (vzor: [.env.example](.env.example)):

```dotenv
QCLI_SERVER_URL=http://localhost:3333
```

## Spustenie

### Backend

```bash
cd backend
npm run dev
```

### Frontend ako SPA


```bash
npx quasar dev
```

Aplikácia beží na `http://localhost:9000`.

### Frontend ako PWA

Vývojový režim:

```bash
npx quasar dev -m pwa
```

Produkčný build a jeho spustenie:

```bash
npx quasar build -m pwa
python3 -m http.server 9000 -d dist/pwa
```


## Vyčistenie databázy

```bash
cd backend
node ace migration:fresh   # zmaže všetky tabuľky a vytvorí ich odznova
```

## Formátovanie a lint

```bash
npm run lint         # opraví formátovanie a lint chyby
npm run lint:check   # iba kontrola
```
