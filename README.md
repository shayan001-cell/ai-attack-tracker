# AI Attack Tracker

A public dashboard of AI-related attacks worldwide. AI collects and drafts incidents, and
people verify them before anything is published.

It tracks two categories:

1. **Attacks using AI**: deepfake fraud, voice cloning, AI phishing, AI-written malware, automated disinformation.
2. **Attacks on AI systems**: prompt injection, jailbreaks, data poisoning, model theft, AI supply-chain compromise.

## Build status

The app is built in five stages. This README is updated at the end of each.

| Stage | Scope | Status |
| --- | --- | --- |
| a | Database, login, roles | Done |
| b | Review queue and audit log | Done, awaiting review |
| c | Public dashboard | Not started |
| d | Data collection and AI drafting | Not started |
| e | Public reports, API, tests, deployment | Not started |

What exists today: the full database schema, invite-only staff accounts with required
two-factor authentication, Reviewer and Admin roles enforced on the server, a user
management page, and sample data for a separate demo mode. There is no public dashboard,
no data collection and no deployment guide yet.

## Requirements

- Node.js 22 or newer
- PostgreSQL 16 or newer
- Google Chrome, only for the end-to-end tests

## Setup

```bash
npm install
cp .env.example .env        # then fill in the values
npm run db:migrate          # create the tables
ADMIN_EMAIL="you@example.org" ADMIN_NAME="Your Name" ADMIN_PASSWORD="at-least-12-characters" npm run create-admin
npm run dev                 # http://localhost:3000
```

Sign in at `/login`. The first sign-in sends you to two-factor setup, which every staff
account must complete before it can do anything else.

### Environment variables

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `BETTER_AUTH_SECRET` | Secret for sessions. Generate with `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | Public address of the site, used in invitation links |
| `DEMO_MODE` | `true` shows only labelled sample data, never real data. Keep `false` in production |
| `SETUP_CODE` | One-time code for creating the first admin at `/setup`. Optional |
| `TEST_DATABASE_URL` | A separate throwaway database for the tests |

All keys and secrets live in environment variables. Nothing secret is committed.

## Accounts and roles

- There is no public sign-up. An admin creates an invitation on `/admin/users` and sends the
  one-time link, which expires after 7 days.
- **Reviewer**: the review queue (`/review`) and the audit log (`/audit`).
- **Admin**: everything a reviewer can do, plus managing users. Sources and settings pages arrive later.
- Role checks run on the server in two layers: every staff page calls `requireStaff()`
  (`src/lib/authz.ts`), and every function that changes data calls `assertCan()`
  (`src/lib/permissions.ts`) again.
- Role changes and disabling an account need a reason and are written to the audit log.
  Disabling signs the person out at once. The last active admin cannot be removed.

## Review workflow

All rules live in `src/lib/review.ts`; pages and form actions only call it.

- Status flow: New, In review, then Verified, Rejected or Merged. Verified and Rejected
  incidents can be reopened, which takes a Verified one off the public site at once.
- Nothing is public until it is Verified. Approval needs four ticked confirmations (sources
  checked, no exploit or malicious prompt, no personal data, no unproven accusation), a
  severity and at least one source.
- Severity comes from the rules in `src/lib/severity.ts` (people affected, financial loss,
  safety impact; the highest factor wins). A reviewer can choose a level, with a reason, only
  when all three facts are unknown.
- High and Critical incidents need approvals from two different reviewers. Low and Medium need one.
- Every edit needs a reason, creates a new version and cancels earlier approvals.
- The review page shows the collected source text beside the draft and marks fields that
  were filled by AI and not yet edited by a person. Source text is displayed only, never obeyed.
- Every change writes an audit entry (who, what, when, why, before and after). There is no
  code path that edits or deletes audit entries.

## Sample data and demo mode

`npm run seed:sample` (or the "Load sample incidents" button an admin sees on `/review` in demo mode) inserts invented incidents marked `isSample`. They appear only when
`DEMO_MODE="true"`, under a banner on every page. Demo mode never shows real rows and normal
mode never shows sample rows. This rule lives in one file, `src/lib/public-incidents.ts`,
which is the only module public pages, the API, exports and RSS may use to read incidents.

## Tests

```bash
npm test            # rules and database tests (needs TEST_DATABASE_URL)
npm run test:e2e    # builds the app and runs browser tests, including accessibility checks
npm run typecheck
npm run lint
```

Apply the migrations to the test database once before running tests:

```bash
DATABASE_URL="$TEST_DATABASE_URL" npm run db:migrate
```

## Project layout

| Path | Contents |
| --- | --- |
| `prisma/schema.prisma` | Database schema |
| `src/lib/` | Server logic: auth, role rules, user management, audit log, public incident queries |
| `src/app/` | Pages. `(staff)` holds the signed-in area |
| `scripts/` | `create-admin` and `seed-sample` |
| `tests/`, `e2e/` | Automated tests |

## Putting it on the web (Vercel and Neon)

1. Import this repository as a new project at vercel.com.
2. In the project, open **Storage**, create a **Neon** PostgreSQL database and connect it.
   This adds `DATABASE_URL` and `DATABASE_URL_UNPOOLED` for you.
3. Add two environment variables: `BETTER_AUTH_SECRET` (from `openssl rand -base64 32`) and
   `SETUP_CODE` (any private text of 16 characters or more).
4. Deploy. `vercel.json` applies the database migrations before each build.
5. Open `https://YOUR-SITE/setup?code=YOUR_SETUP_CODE` once to create the first admin.
   Setup closes for good as soon as the first account exists.

`BETTER_AUTH_URL` is optional on Vercel, because the site address is worked out from
Vercel's own variables. Set it when you add a custom domain.

## Still to come in this README

A full deployment guide with Docker (Stage e) and how to add a new data source (Stage d).
