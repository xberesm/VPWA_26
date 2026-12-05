---
title: 'VPWAchat – dokumentácia'
subtitle: 'Webová chatovacia aplikácia – 3. fáza'
author: [Lukáš Voroš, Matúš Bereš]
date: '2026-12-05'
toc-title: Obsah
titlepage: false
fontsize: 11
header-includes:
  - \AddToHook{begindocument/end}{\renewcommand{\figurename}{Obrázok}\renewcommand{\tablename}{Tabuľka}}
  - \setlength{\parskip}{0pt}
  - \linespread{0.95}
  - \usepackage{xcolor}
  - \usepackage{graphicx}
  - \usepackage{fvextra}
  - \DefineVerbatimEnvironment{Highlighting}{Verbatim}{breaklines,commandchars=\\\{\}}
  - \let\OldTexttt\texttt
  - \renewcommand{\texttt}[1]{\colorbox{gray!15}{\OldTexttt{#1}}}
---

Repozitár: https://github.com/xberesm/VPWA_26 · Autori: Lukáš Voroš, Matúš Bereš

Návod na spustenie je v [README.md](README.md).

# Zadanie

Webová aplikácia na textovú komunikáciu v kanáloch (inšpirovaná IRC):

- **UC1** – registrácia, prihlásenie a odhlásenie; používateľ má meno, priezvisko, nickName a email.
- **UC2** – používateľ vidí zoznam kanálov, v ktorých je členom:
  - pri opustení kanála alebo trvalom vyhodení je kanál odobratý zo zoznamu,
  - pri pozvánke je kanál zvýraznený a topovaný,
  - cez UI môže kanál vytvoriť, opustiť a ak je správca, aj zrušiť,
  - kanál je súkromný alebo verejný, správcom je jeho tvorca,
  - kanál bez novej správy viac ako 30 dní zaniká a jeho meno sa dá použiť znova.
- **UC3** – správy a príkazy sa odosielajú cez fixný „príkazový riadok“; správu možno poslať iba do kanála, ktorého je používateľ členom.
- **UC4** – príkazy kanála:
  - `/join channelName [private]` vytvorí kanál alebo do verejného kanála pridá,
  - v súkromnom kanáli pridáva a odoberá členov iba správca (`/invite`, `/revoke`),
  - vo verejnom kanáli môže pozývať každý člen (`/invite`),
  - `/kick nickName` – po 3 hlasoch členov má používateľ trvalý ban; správca banuje okamžite a cez `/invite` ban ruší,
  - nickName aj channelName sú unikátne,
  - správca kanál zruší príkazom `/quit`.
- **UC5** – `/cancel` zruší členstvo; ak to spraví správca, kanál zaniká.
- **UC6** – správa môže byť adresovaná cez `@nickname` a adresátovi je zvýraznená.
- **UC7** – kompletná história správ s efektívnym infinite scrollom.
- **UC8** – notifikácia o novej správe (odosielateľ a časť textu):
  - zobrazí sa iba ak aplikácia nie je v stave „visible“,
  - dá sa nastaviť, aby chodili len správy adresované používateľovi.
- **UC9** – stav používateľa online / DND / offline:
  - stav sa zobrazuje ostatným,
  - pri DND nechodia notifikácie,
  - pri offline nechodia správy a po prepnutí na online sa kanály automaticky aktualizujú.
- **UC10** – `/list` zobrazí členov kanála (iba pre jeho člena).
- **UC11** – v aktívnom kanáli je v stavovej lište vidieť, kto práve píše; po kliknutí na nickName je rozpísaný text vidieť v reálnom čase.

---

# Architektúra aplikácie

Aplikácia má tri vrstvy:

- **Frontend** – Quasar 2 (Vue 3, TypeScript), Pinia, socket.io-client. SPA v prehliadači: UI, stav aplikácie (stores), volania REST API, príjem udalostí v reálnom čase, notifikácie.
- **Backend** – AdonisJS 7 (Node.js, TypeScript), Lucid ORM, VineJS, socket.io. REST API (`/api/v1`), autentifikácia tokenom, validácia, biznis pravidlá kanálov, real-time server na rovnakom porte (3333).
- **Databáza** – PostgreSQL. Trvalé dáta: používatelia, tokeny, kanály, členstvá, správy, označenia, hlasy a bany.

**Rozdelenie komunikácie:**

- **REST (HTTP)** slúži na všetky zmeny dát a ich načítanie: login, správy, príkazy, história.
- **WebSocket (socket.io)** server používa iba na **push** udalostí klientom.
- Klient cez socket posiela iba dočasné, často sa meniace údaje: rozpísaný text (UC11) a zmenu stavu (UC9).

## Komponentový diagram

![Komponentový diagram architektúry](docs/diagrams/architektura.png)

Zdroj diagramu (Mermaid): [docs/diagrams/architektura.mmd](docs/diagrams/architektura.mmd)

## Real-time udalosti

Každý pripojený socket je v miestnosti `user:{id}`. Server posiela udalosť jednotlivým používateľom a vynechá tých, ktorí majú stav **offline** (UC9).

| Udalosť a smer                                    | Kedy                                                    | Reakcia klienta                                                   |
| ------------------------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------------- |
| `message:new` – server → členovia kanála          | nová správa                                             | pridá správu, zruší „typing“ autora, prípadne zobrazí notifikáciu |
| `channels:changed` – server → dotknutý používateľ | invite, revoke, kick, ban, /cancel, /quit, zánik kanála | znovu načíta zoznam kanálov                                       |
| `members:changed` – server → členovia kanála      | /join, /cancel, invite, revoke, kick                    | znovu načíta zoznam členov                                        |
| `user:status` – server → všetci                   | zmena stavu, pripojenie, odpojenie                      | aktualizuje stav člena                                            |
| `typing` – klient ↔ server                        | zmena rozpísaného textu (prázdny text = prestal písať)  | zobrazí „X is typing“ a live náhľad                               |
| `status` (s ack) – klient → server                | výber stavu v UI                                        | uloží stav do DB a rozošle `user:status`                          |

## Sekvenčný diagram – odoslanie správy (UC3, UC6, UC8)

![Sekvenčný diagram – odoslanie správy](docs/diagrams/sekvencia-sprava.png)

Zdroj diagramu (Mermaid): [docs/diagrams/sekvencia-sprava.mmd](docs/diagrams/sekvencia-sprava.mmd)

## Sekvenčný diagram – „is typing“ (UC11)

![Sekvenčný diagram – is typing](docs/diagrams/sekvencia-typing.png)

Zdroj diagramu (Mermaid): [docs/diagrams/sekvencia-typing.mmd](docs/diagrams/sekvencia-typing.mmd)

---

# Fyzický dátový model

![Fyzický dátový model](docs/diagrams/datovy-model.png)

Zdroj diagramu (Mermaid): [docs/diagrams/datovy-model.mmd](docs/diagrams/datovy-model.mmd)

**Integritné obmedzenia a indexy:**

- Všetky cudzie kľúče majú `ON DELETE CASCADE`, okrem `messages.author_id` (`RESTRICT`).
- `UNIQUE (channel_id, user_id)` v `channel_members` aj `channel_bans` – jedno členstvo a najviac jeden ban na kanál.
- `UNIQUE (channel_id, target_user_id, voter_user_id)` v `channel_kick_votes` – každý člen hlasuje proti danej osobe iba raz.
- `UNIQUE (message_id, user_id)` v `message_mentions`.
- Index `messages (channel_id, id)` – stránkovanie histórie (UC7).
- Index `message_mentions (user_id, message_id)`.

Migrácie sú v [backend/database/migrations](backend/database/migrations). Lucid z nich generuje [backend/database/schema.ts](backend/database/schema.ts).

## Zmeny oproti logickému modelu z 2. fázy

Logický model z 2. fázy ([uml/Logicky_Diagram.jpg](uml/Logicky_Diagram.jpg)) mal entity User, Channel, Member, Kick, Banned a Message a väzbu „Je označený“ (User–Message).

| Zmena                                                           | Zdôvodnenie                                                                                                                                                                                                 |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Member → `channel_members`** + `invited`, `joined_at`         | Kanál z pozvánky má byť zvýraznený a topovaný (UC2). Príznak `invited` je per používateľ, takže patrí k členstvu, nie ku kanálu. Otvorením kanála sa zruší.                                                 |
| **Kick → `channel_kick_votes`** (target + voter)                | Pravidlo „3 rôzni členovia“ vyžaduje evidovať, kto hlasoval. Unikátny kľúč z troch stĺpcov bráni opakovanému hlasu na úrovni DB.                                                                            |
| **Banned → `channel_bans`** + `banned_by_user_id`               | Ukladá, kto ban udelil (správca alebo posledný hlas), a umožňuje správcovi ban zrušiť cez `/invite`.                                                                                                        |
| **„Je označený“ (M:N) → `message_mentions`**                    | Fyzická realizácia väzby M:N. `@nickname` sa rozpozná raz na serveri. Klient potom zvýraznenie (UC6) aj filter notifikácií (UC8) robí podľa `mentionedUserIds` bez parsovania textu.                        |
| **Nová tabuľka `auth_access_tokens`**                           | Technická tabuľka pre autentifikáciu tokenmi (AdonisJS access tokens). Odhlásenie token zmaže (UC1). Ten istý token overuje aj WebSocket.                                                                   |
| **Nový stĺpec `users.status`** (3. fáza)                        | Zvolený stav (online/DND/offline) sa musí zachovať medzi reláciami (UC9). Či je používateľ naozaj pripojený, sa neukladá: drží sa v pamäti servera a odpojený používateľ sa ostatným zobrazuje ako offline. |
| **Nový stĺpec `channels.last_activity_at`**                     | Automatické mazanie kanálov neaktívnych viac ako 30 dní (UC2). Aktualizuje sa pri každej správe.                                                                                                            |
| **`channels.is_private`, `description`**                        | Typ kanála (UC2, UC4) a popis zobrazený v UI.                                                                                                                                                               |
| **`users.first_name`, `last_name`, `nickname`** (+ `full_name`) | Údaje požadované zadaním (UC1). `full_name` je pozostatok zo šablóny AdonisJS; ukladá sa „meno priezvisko“ a používa sa pre iniciály.                                                                       |
| `messages.author_id` **ON DELETE RESTRICT**                     | História správ nesmie zmiznúť zmazaním autora.                                                                                                                                                              |

Rozpísané správy (UC11) a aktuálne pripojenie sa zámerne **neukladajú do DB**. Menia sa pri každom stlačení klávesy a po odpojení strácajú zmysel.

---

# Návrhové rozhodnutia

## Externé knižnice

| Knižnica                                                         | Kde                | Zdôvodnenie                                                                                                                                                                                                                                                                                                                                  |
| ---------------------------------------------------------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **AdonisJS 7** (+ `@adonisjs/auth`, `cors`, `session`, `shield`) | backend            | MVC framework v TypeScripte. Obsahuje routing, middleware, DI, autentifikáciu tokenmi a CORS, takže sme ich nemuseli písať sami.                                                                                                                                                                                                             |
| **Lucid ORM** + **pg**                                           | backend            | Migrácie a query builder nad PostgreSQL, transakcie a `SELECT … FOR UPDATE`. Zo schémy sa generujú typované modely (`schema.ts`).                                                                                                                                                                                                            |
| **VineJS**                                                       | backend            | Deklaratívna validácia vstupov (`signupValidator`, `joinChannelValidator` …) vrátane kontroly unikátnosti v DB.                                                                                                                                                                                                                              |
| **socket.io** / **socket.io-client**                             | backend / frontend | Obojsmerná komunikácia v reálnom čase. UC11 vyžaduje posielať každú zmenu textu z klienta, čo jednosmerné SSE nepokryje. Knižnica má automatický reconnect, fallback na long-polling, miestnosti (`user:{id}`) a potvrdenia (ack) pre zmenu stavu. Nahradila pôvodný 3-sekundový polling, ktorý zbytočne zaťažoval server a mal oneskorenie. |
| **Quasar 2** (Vue 3)                                             | frontend           | Hotové komponenty (`QInfiniteScroll`, `QChatMessage`, `QDrawer`, dialógy). Plugin **AppVisibility** priamo rieši podmienku z UC8.                                                                                                                                                                                                            |
| **Pinia**                                                        | frontend           | Centralizovaný stav (prihlásenie, kanály, správy, stav, notifikácie) zdieľaný medzi layoutom a stránkami.                                                                                                                                                                                                                                    |
| **luxon**                                                        | backend            | Práca s dátumami v Lucid modeloch (závislosť AdonisJS).                                                                                                                                                                                                                                                                                      |

## Ďalšie rozhodnutia

- **Autentifikácia Bearer tokenom namiesto session cookie.** SPA (port 9000) a API (port 3333) bežia na rôznych originoch. Token sa jednoducho posiela v hlavičke aj pri socket handshake. Ukladá sa do `sessionStorage`, takže v dvoch kartách môžu byť prihlásení dvaja rôzni používatelia, čo je praktické pri testovaní.
- **Zmeny iba cez REST, socket len na push.** Validácia a pravidlá kanálov sú na jednom mieste (controllery). Klient po udalosti `channels:changed` alebo `members:changed` dáta znovu načíta cez REST, takže sa nemôže rozísť so stavom DB.
- **Miestnosť na používateľa (`user:{id}`), nie na kanál.** Server pri každej udalosti vie odfiltrovať používateľov v stave offline (UC9). Pri invite, kick alebo odchode netreba synchronizovať členstvo v socket miestnostiach. Cenou je jeden dotaz na členov kanála pri každej udalosti.
- **Stav pripojenia v pamäti servera** (`Map` v `services/ws.ts`). Pri viacerých inštanciách backendu by bol potrebný socket.io Redis adapter; pre rozsah projektu stačí jedna inštancia.
- **Keyset stránkovanie histórie** (`?beforeId=&limit=20`) namiesto `OFFSET`. Je stabilné aj pri pribúdajúcich správach a využíva index `(channel_id, id)`. Jeden záznam navyše (`limit + 1`) určí `hasMore` bez `COUNT`.
- **Transakcie so zámkom kanála** (`forUpdate`) pri správach, `/join`, `/kick`, `/invite`, `/cancel` a `/quit`. Zabraňujú súbehom, napríklad dvom súčasným hlasom pri `/kick`.
- **Mazanie neaktívnych kanálov** rieši provider na serveri (každú hodinu, `COALESCE(last_activity_at, created_at) <= NOW() - 30 days`). Členstvá a správy sa zmažú cez `ON DELETE CASCADE` a meno kanála je hneď voľné.
- **Notifikácie** používajú Web Notification API. Rozhoduje o nich klient: musí poznať viditeľnosť okna (AppVisibility) a lokálne nastavenie „iba označenia“, ktoré je v `localStorage`.

# Snímky obrazovky

## Prihlásenie

![Prihlásenie](docs/screenshots/login.png)

## Registrácia – meno, priezvisko, nickname, email

![Registrácia](docs/screenshots/register.png)

## Hlavná obrazovka

Zobrazuje kanály so zvýraznenou pozvánkou (NEW), správu s `@jano` zvýraznenú adresátovi, členov so stavom a „anton is typing…“.

![Hlavná obrazovka](docs/screenshots/home.png)

## Notifikácie

Nastavenia, iba @mentions a notifikácie prijaté, keď aplikácia nebola viditeľná.

![Notifikácie](docs/screenshots/notifications.png)

## Live náhľad rozpísanej správy (UC11)

![Typing](docs/screenshots/typing.png)

## Výber stavu – Online / DND / Offline (UC9)

![Stav](docs/screenshots/status.png)

## Príkazový riadok – `/list` (UC10)

![Príkazy](docs/screenshots/commands.png)

# Implementácia prípadov použitia

## UC1 – Registrácia, prihlásenie, odhlásenie

- Formuláre [RegisterPage.vue](src/pages/RegisterPage.vue) a [LoginPage.vue](src/pages/LoginPage.vue) volajú `auth.registerOnServer` / `loginOnServer` v [stores/auth.ts](src/stores/auth.ts).
- Backend [new_account_controller.ts](backend/app/controllers/new_account_controller.ts) validuje vstup (`signupValidator`: unikátny nickname a email, heslo 8–32 znakov, potvrdenie hesla), vytvorí používateľa (heslo sa hashuje) a vráti access token.
- Login: [access_tokens_controller.ts](backend/app/controllers/access_tokens_controller.ts) `store` (`User.verifyCredentials`), logout: `destroy` zmaže token.
- Token je v `sessionStorage`. [router/index.ts](src/router/index.ts) ho pri načítaní overí (`auth.restore` → `GET /account/profile`) a chráni stránky pred neprihláseným používateľom.

## UC2 – Zoznam kanálov

- `GET /channels` ([channels_controller.ts](backend/app/controllers/channels_controller.ts) `index`) vráti kanály používateľa zoradené `invited DESC, name`, takže pozvánky sú navrchu.
- [MainLayout.vue](src/layouts/MainLayout.vue) ich vykreslí. Pozvaný kanál má štítok **NEW** a oranžové zvýraznenie. Otvorením (`POST /channels/:id/open`) sa `invited` zruší.
- Vytvorenie kanála (dialóg), opustenie a zrušenie (menu ⋮) volajú tie isté funkcie ako príkazy `/cancel` a `/quit`.
- Pri invite, kick, revoke a zrušení kanála dostane dotknutý používateľ `channels:changed` a zoznam sa mu okamžite obnoví, takže kanál pribudne alebo zmizne.
- Zánik po 30 dňoch: [channel_cleanup_provider.ts](backend/providers/channel_cleanup_provider.ts).

## UC3 – Príkazový riadok a správy

- Fixný input v [IndexPage.vue](src/pages/IndexPage.vue). Text začínajúci `/` ide do `messages.runCommand`, inak do `messages.send`.
- `POST /channels/:id/messages` ([messages_controller.ts](backend/app/controllers/messages_controller.ts) `store`) v transakcii overí členstvo, uloží správu a aktualizuje `last_activity_at`. Potom pošle `message:new` členom kanála.

## UC4 – Príkazy kanála

Parsovanie príkazov je v `runCommand` v [stores/messages.ts](src/stores/messages.ts).

| Príkaz                 | Endpoint                    | Logika (backend)                                                                                                                                             |
| ---------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/join name [private]` | `POST /channels/join`       | `ChannelsController.join`: kanál neexistuje → vytvorí ho, tvorca je správca. Verejný → pridá člena. Súkromný → 403. Ban → 403.                               |
| `/invite nick`         | `POST /channels/:id/invite` | `ChannelModerationController.invite`: v súkromnom kanáli iba správca. Zabanovaného môže pozvať iba správca, čím ban a hlasy zruší. Nastaví `invited = true`. |
| `/revoke nick`         | `POST /channels/:id/revoke` | iba správca súkromného kanála, odstráni členstvo                                                                                                             |
| `/kick nick`           | `POST /channels/:id/kick`   | iba verejný kanál. Hlas člena vyhodí cieľ a pri 3. hlase vznikne `channel_bans`. Správca banuje okamžite.                                                    |
| `/quit`                | `DELETE /channels/:id`      | `ChannelDeparturesController.quit`: iba správca, kanál sa zmaže                                                                                              |

Unikátnosť nickName a channelName zaručujú `UNIQUE` obmedzenia v DB aj validátory.

## UC5 – `/cancel`

`DELETE /channels/:id/membership` (`ChannelDeparturesController.cancel`). Bežný člen odíde a ostatní dostanú `members:changed`. Ak odíde správca, kanál zanikne a všetci členovia dostanú `channels:changed`.

## UC6 – `@nickname`

Backend v `MessagesController.store` nájde v texte `@nickname`, ponechá iba členov kanála a uloží ich do `message_mentions`. Správa nesie `mentionedUserIds`. [IndexPage.vue](src/pages/IndexPage.vue) zvýrazní správu (trieda `mentioned-message`), ak obsahuje ID prihláseného používateľa.

## UC7 – História a infinite scroll

`QInfiniteScroll` (reverse) v [IndexPage.vue](src/pages/IndexPage.vue) pri posune hore volá `messages.loadOlder`. Tá zavolá `GET /channels/:id/messages?beforeId=<najstaršie id>&limit=20`. Odpoveď obsahuje `hasMore`; keď je `false`, scroll sa zastaví. Správy sa zlučujú podľa `id`, takže nevznikajú duplicity ani pri prichádzajúcich správach cez socket.

## UC8 – Notifikácie

Pri `message:new` volá [stores/messages.ts](src/stores/messages.ts) funkciu `presence.notify` v [stores/presence.ts](src/stores/presence.ts). Notifikácia (`new Notification("autor · #kanál", {body: prvých 100 znakov})`) sa vytvorí iba ak platí všetko z tohto:

1. správa nie je od samotného používateľa,
2. stav je **online** (pri DND nie),
3. aplikácia **nie je visible** (`AppVisibility.appVisible` z Quasaru),
4. je vypnuté „Only notify me about @mentions“, alebo je používateľ v `mentionedUserIds`.

Povolenie prehliadača, nastavenie „iba @mentions“ (`localStorage`) a história prijatých notifikácií sú v dialógu so zvončekom v [MainLayout.vue](src/layouts/MainLayout.vue).

## UC9 – Stav používateľa

- Výber v hlavičke volá `presence.changeStatus`. Ten cez socket pošle `status` s ack a server stav uloží do `users.status` ([services/ws.ts](backend/app/services/ws.ts)).
- Server drží v pamäti stav pripojených používateľov. Pri zmene, pripojení aj odpojení rozošle `user:status`. Zoznam členov (`GET /channels/:id/members`) vracia aktuálny stav (`ws.statusOf`) a v pravom paneli sa zobrazí farebnou bodkou.
- **DND:** správy chodia, notifikácie nie (bod 2 v UC8).
- **Offline:** `ws.toUsers` takému používateľovi nič nepošle a UI zablokuje odosielanie. Po prepnutí späť `changeStatus` zavolá `messages.loadChannels()`, ktorá znovu načíta kanály, členov aj najnovšie správy.

## UC10 – `/list`

`runCommand('/list')` načíta `GET /channels/:id/members`. Endpoint overí, že volajúci je členom kanála. Výsledok sa vypíše nad príkazovým riadkom. Ten istý zoznam je trvalo v pravom paneli a obnovuje sa cez `members:changed`.

## UC11 – „X is typing“ a live náhľad

- [IndexPage.vue](src/pages/IndexPage.vue) sleduje input (`watch(messageText)`) a pri každej zmene volá `messages.sendTyping(text)`. Príkazy začínajúce `/` sa nezdieľajú.
- Klient posiela socket udalosť `typing {channelId, text}`. Prázdny text znamená koniec písania: odoslanie, zmazanie alebo prepnutie kanála.
- Server overí členstvo a prepošle udalosť ostatným členom. Pri odpojení klienta sám pošle prázdny text do kanálov, kde používateľ písal.
- Klient drží `typingByChannel`. Stavová lišta pod správami zobrazuje „anton is typing…“. Kliknutie na nickname otvorí dialóg s rozpísaným textom, ktorý sa mení s každým stlačením klávesy.
