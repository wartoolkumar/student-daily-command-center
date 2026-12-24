# Architecture

The app is one Next.js server with one SQLite database. There is no separate API, job queue or cache,
so a small server can run it and one person can understand it.

This describes what exists today. The [README](README.md#status) lists what is planned.

## How a request flows

1. A page in `src/app` calls `requireUser()`, which finds the student from the session cookie.
2. The page reads data through a function in `src/lib` and renders on the server.
3. A form submits to a server action. The action calls `requireUser()` or `requireHost()` again,
   checks the input with a schema from `src/lib/forms.ts`, then calls a function in `src/lib`.
4. The action redirects, or returns messages that `ActionForm` shows beside each field.

| Folder | What belongs there |
| --- | --- |
| `src/app` | Pages, server actions and the two plain routes, `/export` and `/health` |
| `src/components` | Shared form fields and layout |
| `src/lib` | Rules and data access, with no page code, so tests can run it directly |
| `src/db` | Table definitions and the connection |
| `drizzle` | Generated migrations, applied at startup by `src/instrumentation.ts` |
| `scripts` | Commands run on the server |

## Data

- **Users** have a time zone, their college's word for a term and how many terms a year has.
- **Terms** belong to one user and hold the dates and attendance rules: minimum percentage, maximum
  absences, how each leave type counts, leave caps and the late rule.
- **Courses** belong to a term and can override its rules. Combined courses point to one main course,
  whose rules apply to the group.
- **Slots** are the classes that repeat each week. **Classes** are single dates, each with its own mark.
- **Breaks** are holidays and exam weeks. They are applied when reading, so removing one brings its classes
  back unchanged.
- **Undos** keep the marks from before the last few changes.
- **Sessions, invites and password resets** store only a hash of their token.
- **Instance** is a single row with the sign-up and single-user switches.

Calendar dates, such as a term's first day, are stored as `YYYY-MM-DD` text because they aren't moments
in time. Everything else is a UTC timestamp. "Today" is always worked out in the student's time zone.

## Decisions worth knowing

**Batches instead of transactions.** With a local file, database calls are synchronous. If a request
held a transaction open while waiting for something else, a second writer would block the thread that
has to finish it. So related writes go in one `db.batch`, and each condition is part of the write
itself. For example, using an invite and creating the account succeed or fail together, and the
invite's limit is checked in the statement that spends it.

**Classes are laid out ahead.** A slot creates one row per date, so any class can be marked, moved or
cancelled on its own. When a slot, course or term changes, `layOutTerm` rebuilds only the rows nobody has
touched, from the date the change applies. Terms without an end date are laid out 12 weeks ahead and extended
as time passes.

**Attendance is worked out, never stored.** `src/lib/attendance.ts` is plain functions over a term's marks, so
a changed rule applies everywhere at once. Its tests include the worked examples that define the rules.

**One client for local and hosted databases.** libSQL opens both a SQLite file and a hosted address,
so only `DATABASE_URL` differs.

**Settings are read at runtime.** Nothing about an install is baked into the build, so the same image
works anywhere.

## Security

- Passwords are hashed with scrypt. Hashes run one at a time because each needs about 128 MB.
- Ten failed sign-ins for an email pause it for 15 minutes. Unknown emails take as long to check as
  known ones.
- Session cookies can't be read by scripts, and are limited to HTTPS when `APP_URL` uses it.
- Changing a password signs out other devices. Resetting it signs out all of them.
- Every query for private data includes the student's id. Layouts are not treated as protection.
- Next.js compares the `Origin` and `Host` headers on form submissions, which blocks requests forged
  by other sites.

The limit on failed sign-ins is per email, not per visitor. An install open to the internet should also
limit request rates at its reverse proxy.
