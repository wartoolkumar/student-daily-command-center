# Contributing

Bug reports, fixes and ideas are welcome. For anything large, open an issue first so that we can agree
on the approach.

## Run it from source

You need Node.js 22 or later.

```bash
npm install
npm run dev
```

Open <http://localhost:3000>. Data goes in `data/app.db`, so delete the `data` folder to start again.
A `.env` file is optional.

To run the production build without Docker, use `npm run build` and then `npm start`.

## Check your change

| Command | What it does |
| --- | --- |
| `npm run typecheck` | Checks types |
| `npm test` | Tests the rules and data access against a temporary database |
| `npm run build && npm run test:e2e` | Tests the built app in a browser, starting from an empty install |

Browser tests need `npx playwright install chromium` once. To use an installed Chrome instead, set
`PLAYWRIGHT_CHANNEL=chrome`.

To test against a hosted-style database, run a libSQL server and set `TEST_DATABASE_URL` to its address.
The unit tests erase everything in it, and the browser tests need it to be empty.

## Ground rules

- **Name no real college.** Rules, course names and thresholds come from the student or a setting.
  Examples and test data must be fictional.
- **Never assume a threshold.** Ask for it, and don't suggest one college's number as normal.
- **Check access in every page and action.** Call `requireUser()` or `requireHost()`, and include the
  student's id in every query for private data.
- **Keep rules in `src/lib`**, with tests. Attendance numbers affect real decisions, so each rule needs
  a worked example as a test.
- **Use `db.batch`, not `db.transaction`.** [ARCHITECTURE.md](ARCHITECTURE.md) explains why.
- **Design for a phone first**, and make sure everything works with a keyboard.

## Change the database

1. Edit `src/db/schema.ts`.
2. Run `npm run db:generate -- --name what_changed`.
3. Read the SQL it writes to `drizzle/` and commit it with your change.

Never edit a migration that has been released, because other installs have already applied it.

## Add a setting

Add it to `src/lib/config.ts`, `.env.example` and the table in the README. Give it a default that lets
the app start without it.

## Report a security problem

Please don't open a public issue. Use **Report a vulnerability** on the repository's Security tab, if
it is available, or contact the maintainer privately.
