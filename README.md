# HandoverDesk

**Author:** Srajan Mishra ([GitHub](https://github.com/2311Srajan) · [LinkedIn](https://linkedin.com/in/srajanmishra23))

A developer hands a build back to a client only when every user journey is verified and every defect is fixed. The client joins with an invite link, follows progress and reports defects.

**Live demo:** https://handoverdesk-9rx9.onrender.com (free hosting: the first visit can take about a minute to wake up). It opens a sample project straight away, with no login.

**Stack:** Next.js 16 (App Router, Server Actions), React 19, TypeScript, Tailwind CSS 4, PostgreSQL, Drizzle ORM, Zod 4, Vitest.

## Run it

Needs Node.js 20.9 or newer and Docker.

```bash
docker compose up -d
cp .env.example .env
npm install
npm run db:migrate
npm run dev          # http://localhost:3000
```

## Checks

```bash
npm run typecheck
npm test             # 13 tests on an in-process PostgreSQL (PGlite)
npm run build
```

## How it works

| Part | File |
|---|---|
| Tables | `src/db/schema.ts` |
| Input rules (Zod) | `src/lib/input.ts` |
| Passwords, sessions, login limit | `src/lib/auth.ts` |
| Access rules, invites, handover | `src/lib/projects.ts` |
| Server Actions | `src/app/actions.ts` |
| Pages | `src/app/` |

- **Passwords** are hashed with scrypt and a random salt.
- **Sessions:** the cookie holds a random token, and the database holds only its SHA-256 hash. The cookie is HTTP-only.
- **Login limit:** five failed tries lock an email for 15 minutes.
- **Access:** every query checks that the user is the project's developer or client. Other people see "not found".
- **Invites** work once. Creating a new link cancels the old one.
- **Handover** locks the project row, checks for blockers and saves in one transaction, so a defect cannot slip in while it is being decided.

## Put it online

`render.yaml` describes a free web service and a free PostgreSQL database on Render. In Render, choose **New > Blueprint** and pick this repository. The start command applies the database migrations first.

## My role
I used Claude Code to build faster. I decided what to build and tested it.

- **Mine:** the decision to build a small full-stack app with login on Next.js, Drizzle and Zod, and hosting it on my Render account.
- **Built with Claude Code:** the application code and its tests.

## Limits

- Email addresses are not verified, and there is no password reset.
- The login limit counts by email, so someone could lock another person out for 15 minutes.
- One client per project.
