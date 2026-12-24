# Student Daily Command Center

A phone-first web app that shows a student's day on one screen: classes, attendance, meals and
laundry. You host it yourself, for one person or a group of friends, and nothing in it is tied to a
particular college.

It is a personal tracker. Students mark their own attendance, so it doesn't replace a college's
official record.

> **Early development.** Accounts, terms, a timetable you enter by hand, attendance marking and skip counts
> work today. Meals, laundry and file import don't exist yet. See [Status](#status).

## Quick start

You need [Docker](https://docs.docker.com/get-started/get-docker/) with Compose 2.24 or later.

```bash
git clone https://github.com/wartoolkumar/student-daily-command-center.git
cd student-daily-command-center
cp .env.example .env
docker compose up --build --detach
```

Open <http://localhost:3000> and create the first account. That account is the **host**: it invites
other students and manages the install. The app then asks for your term dates and attendance rules.

To let others join, open **Host** and create an invite link. If the app is only for you, turn on
**single-user mode** there instead.

## Host it free, without a server

You can run the app on [Vercel](https://vercel.com) with a [Turso](https://turso.tech) database. Their
free plans suit one student or a small group.

1. Put your own copy of this repository on GitHub, then
   [import it into Vercel](https://vercel.com/new). Keep the suggested settings and deploy. The app shows
   an error until it has a database.
2. In the Vercel project, open **Storage**, add **Turso** and connect the database to the project.
3. Open **Deployments** and redeploy the latest one, so that it picks up the database.
4. Open the project's address and create the first account straight away, because that account becomes
   the host.

No settings need typing in. The app takes its address from Vercel and its database details from Turso.
Changes pushed to `main` go live automatically. On Vercel's free plan, a private repository deploys only
commits written by the person who owns the Vercel account.

To reset the host's password, run `node scripts/reset-link.mjs` on your computer with `APP_URL`,
`DATABASE_URL` and `DATABASE_AUTH_TOKEN` set to the values in Vercel.

## Putting your own server online

Do these before you share the address:

1. Set `SETUP_CODE` in `.env` before the first start, so a stranger can't claim the host account.
2. Set `APP_URL` to your `https://` address. Invite links use it, and sign-in cookies then work only
   over HTTPS.
3. Put a reverse proxy with HTTPS in front of the app. With [Caddy](https://caddyserver.com), this is
   the whole configuration:

   ```
   command-center.example.com {
     reverse_proxy localhost:3000
   }
   ```

4. Block port 3000 in your server's firewall, so everyone goes through the proxy.
5. Run `docker compose up --detach` to apply the changes to `.env`.

A proxy must pass on the original `Host` header, or forms will be refused. Caddy does this by default.

## How skips are counted

Each course shows its attendance and two numbers. **Safe today** is how many upcoming classes in a row can
be missed now without breaking a rule. **Left this term** is how many can be missed by the end of term if
every other class is attended.

- Both the minimum percentage and the maximum absences must hold, and the stricter one decides.
- Classes that haven't been marked count as missed here, so the app never promises skips you may have used.
- A course is **at risk** when either number is one or less. Early in a term that's normal, because one
  missed class changes the percentage a lot.
- Cancelled classes, holidays and exam weeks don't count. Moved classes count once.

## Settings

Server settings live in `.env`, and [`.env.example`](.env.example) explains each one. All are
optional. Everything about a college, such as term names, dates and thresholds, is entered in the app
by each student.

| Setting | Default | Purpose |
| --- | --- | --- |
| `APP_NAME` | Student Daily Command Center | Name shown in the app |
| `APP_URL` | `http://localhost:3000` | Address used in invite and reset links |
| `PORT` | `3000` | Port that Docker publishes |
| `SETUP_CODE` | None | Code needed to create the host account |
| `DEFAULT_TIMEZONE` | `UTC` | Used until the browser reports its own |
| `DATABASE_URL` | A local SQLite file | File path or hosted libSQL address |
| `DATABASE_AUTH_TOKEN` | None | Token for a hosted database |

## Looking after an install

**Update**

```bash
git pull
docker compose up --build --detach
```

Database changes are applied when the app starts. Back up first.

**Back up.** Stop the app so the copy is complete, then start it again:

```bash
docker compose stop
docker compose cp app:/data ./backup
docker compose start
```

The backup holds every student's data, so keep it private.

**Restore.** This replaces everything in the install with the backup:

```bash
docker compose stop
docker compose run --rm --no-deps --user root --volume ./backup:/backup:ro app \
  sh -c "rm -f /data/app.db* && cp /backup/app.db* /data/ && chown node:node /data/app.db*"
docker compose start
```

**Reset a forgotten password.** For a student, open **Host**, select **Manage** beside their name and
create a reset link. If the host is locked out, run this on the server:

```bash
docker compose exec app node scripts/reset-link.mjs you@example.com
```

## Privacy

- Students can't see each other's data, and the host's screens show account details only.
- Whoever controls the server can open the database file and backups. The app tells students this
  before they sign up.
- The app makes no requests to outside services, apart from a hosted database if you set one.
- Each student can download or delete everything stored about them in **Settings**.

## Status

| Stage | What it adds | State |
| --- | --- | --- |
| 1. Foundation | Accounts, invites, terms, attendance rules, Docker | Working |
| 2. Timetable and attendance | Courses, one-tap and bulk marking, skip counts | Working |
| 3. Today | Laundry, mess menu, demo data | Next |
| 4. Simple imports | Pasted text, CSV, Excel, shareable campus packs | Planned |
| 5. PDF and photo import | Reading on the device, with an optional AI service | Planned |
| 6. Phone features | Offline marking, notifications, calendar feed | Planned |
| 7. Release | One-click backup and restore, security review | Planned |

Optional Google sign-in is also planned. The tests also pass against a libSQL server, which is what hosted
databases such as Turso run.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) to run the app from source, and
[ARCHITECTURE.md](ARCHITECTURE.md) for how it fits together.

## Licence

[MIT](LICENSE)
