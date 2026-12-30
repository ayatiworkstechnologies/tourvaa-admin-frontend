<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Tourvaa frontend

## Task scope

- Fix only the requested bugs or listed corrections. Treat screenshots and documents as evidence within that scope. For a review or question, report findings without editing unless asked.
- Trace the cause and make the smallest complete fix. Touch another module or repository only when the fix requires it. Preserve unrelated behavior and edits. Skip incidental cleanup, refactors, upgrades and formatting.
- Reuse known context. Search by exact error, route or symbol and read only relevant sections. Limit logs to the failure and nearby lines. Avoid repeated reads and runs unless something changed.
- Stop when the requested behavior is verified. Briefly report the fix, targeted checks and any remaining blocker. Flag unrelated serious risks separately without expanding the task.

## Working in this repository

- Work from this directory. The FastAPI service lives in the sibling `tourvaa-admin-backend` repository. Check the affected working trees and preserve unrelated edits. Use `npm ci` for a fresh checkout.
- Use synthetic fixtures for local checks. Keep live bookings, outbound email, payment gateways and production CMS publishing out of test runs.

## Focused testing and CI/CD

- Run only checks for the changed behavior and affected callers. For documentation, check the diff and changed commands or paths. Leave full suites, builds and scans to CI unless requested or required to reproduce a failure.
- Lint changed source files with `npm run lint -- <paths>`. Target the relevant Vitest file, flow or Playwright case. On Windows use `.\node_modules\.bin\vitest.cmd run --pool=threads <file>`.
- For API changes run `node tests/api-contract.test.mjs` with the sibling backend. Report any missing coverage.
- For CI/CD issues inspect the affected commit and first failing step in `.github/workflows/ci-cd.yml`. Reproduce that step first. Preserve all gates and distinguish local results from GitHub and deployment status.

## Security and portal behaviour

- Never paste secrets, cookies, private keys or traveller records into logs, examples or reports. Only browser-safe configuration belongs in `NEXT_PUBLIC_*`.
- Use the existing API client for session cookies, portal selection and CSRF headers. Keep authorisation on the server. Test both the owner and an unrelated user when changing private documents or portal routes.
- Keep the security headers in `next.config.ts`. Verify same-origin CMS previews, media, messaging and checkout when changing browser policy. Review `npm audit` before accepting dependency updates.
- Preserve the distinction between an unpaid commission estimate and eligible payments. Show the full approved Agent or Affiliate ID percentage on the discounted storefront total including fees and add-ons. Only show a historical cap when the API reports one. A manual Paid entry is a reconciliation note with a reference. Actual settlement and payout approval are separate actions.
- When a client document is supplied, treat it as evidence for the requested scope. Record remaining staging checks separately from passing local tests.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
