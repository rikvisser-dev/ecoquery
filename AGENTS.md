# EcoQuery

EcoQuery shows the environmental impact of AI: public explainers, an open dataset, and a signed-in dashboard where people track their own footprint. `README.md` is the source of truth for architecture, production, D1 sharding, analytics and the CLI/MCP. Read its section for an area before changing that area, and update it in the same change when behaviour it describes changes.

## Working on a change

1. **Track it in an issue.** Search for an existing one first, then create one if none fits.
   - Working for the EcoQuery team (you can reach the Linear team **EcoQuery**, key `ECO`): create a Linear issue there.
   - External contributors: create a GitHub issue on `rivi-software/ecoquery`.
2. **Branch** as `<type>/<kebab-summary>`, where type is `feat`, `fix`, `chore`, `ci` or `docs` (e.g. `fix/mobile-horizontal-scroll`).
3. **Run every CI check** before calling the work done: `npm run check`, `npm run typecheck`, `npm test`, `npm run build`. Done means all four pass.
4. **Verify UI changes in the running app** (`npm run dev`) at 390px and at desktop width. On phones, check `document.documentElement.scrollWidth` equals `clientWidth`, so nothing scrolls sideways. Done means you have seen every changed page in both widths, signed in where the page needs it.
5. **Open the PR.** The title is one plain sentence saying what changes for people, in the imperative: "Refuse server function calls from other sites". The body has three parts:
   - **Summary**: what changed, with a diagram, table or tree when it helps.
   - **Evidence**: before and after screenshots, or the test output.
   - **Merge Danger**: one-way or two-way door, and the blast radius.

   The repo is public: signed-in screenshots show fake test accounts only.

## Writing

Write replies, PR bodies, issues and site copy in plain language, about what people see and do: "the privacy link on the sign-up form stays readable on hover", not "fixed `.link` specificity". Name things the way the site names them. Code names go in backticks, after the plain explanation.

## Data and sourcing

The dataset (`src/data/ai-impact.json`, schema in `src/data/schema.ts`) and the estimation model (`src/lib/impact.ts`) aim to be factual and balanced, never vendor marketing.

- Read every figure from the source itself. Each record carries the verbatim `quote`, what the source counted (`boundary`), its limits (`caveats`) and the publisher's `type`. Mark `verified: true` only for figures read at the source.
- Give ranges: the figure used, with the published low and high. Keep both sides where sources disagree.
- Company self-reports (`type: "vendor"`) are never the answer on their own: pair them with an independent figure.
- When sources disagree and it is unclear which is right, use the higher figure for the typical case; the single most extreme setup goes in the high end, not the headline. When unsure whether something belongs in the footprint (training share, water used generating electricity, which grid), count it.
- Coefficients in `impact.ts` cite dataset record ids through `basis`. Carbon is location-based. Comparisons between kinds use answering energy only (`whPerUnit`); totals use `totalWhPerUnit`.
- Run `npm test` after any data change: it checks ids, quotes, cited records and the share of self-reports.

## Privacy and security

- **Analytics identifies signed-in people, never what they type.** PostHog gets the account id, name and email of signed-in people unless they tick **Keep my analytics anonymous** in Settings → Privacy; visitors stay anonymous, and the site stays cookieless until someone allows session recordings. Anything new that shows someone's own data (names, emails, usage notes, tokens) gets `NO_CAPTURE` from `src/lib/analytics.ts`. Event properties are picked values and counts, never typed text: pass free text from agents through `usageEventProperties` or leave it out. Update the privacy page (`src/routes/privacy.tsx`) when analytics starts collecting something new.
- **CSRF:** keep `createCsrfMiddleware` in `requestMiddleware` in `src/start.ts`. A custom `createStart` drops TanStack's default check, so removing it opens server functions to other sites.
- **Rate limits:** new write paths count against `WRITE_LIMITER`; new public forms get their own limiter and Turnstile, like `/contact`. Rate-limit namespace IDs are shared across the whole Cloudflare account: EcoQuery uses `42xx`, and before adding one, check that no other Worker in the account uses it.
- **Chat exports never pass through a model or the server**: the CLI reads them locally and sends only daily counts per model.
- Throw `ExpectedError` for errors people should see (rate limits, sign-in, caps), so they aren't reported as bugs.

## Gotchas

Tooling:

- After `npm install`, re-indent `package-lock.json` to 2 spaces (npm copies `package.json`'s tabs and rewrites ~17k lines), then confirm `git diff --stat` shows only the packages you meant: `node -e 'const fs=require("node:fs");fs.writeFileSync("package-lock.json",JSON.stringify(JSON.parse(fs.readFileSync("package-lock.json","utf8")),null,2)+"\n")'`
- Oxfmt also formats Markdown and `.github/workflows/*.yml`: run `npx oxfmt` on new ones.
- Review Oxlint's suggested fixes one by one. `toSorted`/`toReversed` need Node 20 and ES2023, but the CLI supports Node 18 and tsconfig targets ES2022: sort a copy (`const xs = [...a]; xs.sort()`). `Math.trunc` in place of `| 0` drops the 32-bit wrap in `src/lib/dither.ts`.
- Workers types hide the DOM's `append()`: use `appendChild` with an `oxlint-disable-next-line unicorn/prefer-dom-node-append` comment saying why (see `src/components/turnstile.tsx`).

Framework and bundle:

- The browser imports `src/server/*.ts` for their server-function stubs, so every other export there ships to the browser with its imports. Put server-only exports in a module the browser never imports (see `src/server/usage-energy.ts`).
- Route options load on every page: `validateSearch` uses the plain helpers in `src/lib/search-params.ts`, not zod.
- After signing in, navigate only. `router.invalidate()` reruns the auth pages' signed-in redirect, which races the navigation.

Local development:

- Sign-in only works on port 3000 (`BETTER_AUTH_URL`). On another port, sign in with `curl` against `/api/auth/sign-in/email` with the header `Origin: http://localhost:3000`, and use the session cookie it returns.
- `cf d1 query` has no `--local`: read and seed the SQLite files in `.cloudflare/state/v3/d1/miniflare-D1DatabaseObject/` with `sqlite3`. New users land on shards 1–3, so seed a test user's usage into all three.

CSS:

- `space-y-*` loses to `m-0` on children: stack with `grid gap-*`.
- `sr-only` on a `<table>` still widens the page: put it on a wrapping `div`.
- The `@font-face` stand-ins in `src/styles.css` were measured: re-measure if a font, its axes or weights change.

Deploys:

- New bindings make Workers Builds abort: run `npm run db:migrate:remote`, then deploy once locally with `cf deploy --force`.
- Migrations run before code goes live while the old version still serves traffic: add tables and columns, and drop or rename only in a later change.

---

# Ultracite Code Standards

This project uses **Ultracite**, a zero-config preset that enforces strict code quality standards through automated formatting and linting.

## Quick Reference

- **Format code**: `npx ultracite fix`
- **Check for issues**: `npx ultracite check`
- **Diagnose setup**: `npx ultracite doctor`

Oxlint + Oxfmt (the underlying engine) provides robust linting and formatting. Most issues are automatically fixable.

---

## Core Principles

Write code that is **accessible, performant, type-safe, and maintainable**. Focus on clarity and explicit intent over brevity.

### Type Safety & Explicitness

- Use explicit types for function parameters and return values when they enhance clarity
- Prefer `unknown` over `any` when the type is genuinely unknown
- Use const assertions (`as const`) for immutable values and literal types
- Leverage TypeScript's type narrowing instead of type assertions
- Use meaningful variable names instead of magic numbers - extract constants with descriptive names

### Modern JavaScript/TypeScript

- Write functions as arrow functions assigned to `const`, and define them above where they're used
- Prefer `for...of` loops over `.forEach()` and indexed `for` loops
- Use optional chaining (`?.`) and nullish coalescing (`??`) for safer property access
- Prefer template literals over string concatenation
- Use destructuring for object and array assignments
- Use `const` by default, `let` only when reassignment is needed, never `var`

### Async & Promises

- Always `await` promises in async functions - don't forget to use the return value
- Use `async/await` syntax instead of promise chains for better readability
- Handle errors appropriately in async code with try-catch blocks
- Don't use async functions as Promise executors

### React & JSX

- Use function components over class components
- Call hooks at the top level only, never conditionally
- When a hook dependency rule fires, first check whether the effect is needed, and whether adding the dependency changes when it runs
- Use the `key` prop for elements in iterables (prefer unique IDs over array indices)
- Nest children between opening and closing tags instead of passing as props
- Don't define components inside other components
- In JSX, work out a multi-way condition in a variable or helper above the `return`, not in a chain of ternaries

### Accessibility

- Use semantic HTML first; add ARIA only when no native element fits
- Provide meaningful alt text for images
- Use proper heading hierarchy
- Add labels for form inputs
- Make anything clickable a `<button>` or a link, so it works from the keyboard; don't add key handlers to a `<div>`
- Use semantic elements (`<button>`, `<nav>`, etc.) instead of divs with roles

### Error Handling & Debugging

- Remove `console.log`, `debugger`, and `alert` statements from production code
- Throw `Error` objects with descriptive messages, not strings or other values
- Use `try-catch` blocks meaningfully - don't catch errors just to rethrow them
- Prefer early returns over nested conditionals for error cases

### Code Organization

- Keep functions focused and under reasonable cognitive complexity limits
- Extract complex conditions into well-named boolean variables
- Use early returns to reduce nesting, and put braces around every `if` body, including a one-line guard
- Use a single ternary for a choice between two values. For three or more outcomes, use early returns or a lookup; never nest ternaries
- Group related code together and separate concerns
- Avoid import cycles; move shared code into a module both sides import
- Don't leave TODO or FIXME comments in new code. For an existing one, do the task, delete it if it's done, or leave it; never reword it to get past the linter

### Security

- Add `rel="noopener noreferrer"` when using `target="_blank"` on links
- Avoid `dangerouslySetInnerHTML` unless absolutely necessary
- Don't use `eval()` or assign directly to `document.cookie`
- Validate and sanitize user input

### Performance

- Avoid spread syntax in accumulators within loops
- Use top-level regex literals instead of creating them in loops, unless the regex has the `g` or `y` flag (a shared one keeps its position between calls)
- Avoid barrel files (index files that only re-export other modules) inside an app; a package's entry point is fine
- Use proper image components (e.g., Next.js `<Image>`) over `<img>` tags

### Framework-Specific Guidance

**Next.js:**

- Use Next.js `<Image>` component for images
- Use `next/head` or App Router metadata API for head elements
- Use Server Components for async data fetching instead of async Client Components

**React 19+:**

- Use ref as a prop instead of `React.forwardRef`

**Solid/Svelte/Vue/Qwik:**

- Use `class` and `for` attributes (not `className` or `htmlFor`)

---

## Testing

- Write assertions inside `it()` or `test()` blocks
- Avoid done callbacks in async tests - use async/await instead
- Don't use `.only` or `.skip` in committed code
- Keep test suites reasonably flat - avoid excessive `describe` nesting

## When Oxlint + Oxfmt Can't Help

Oxlint + Oxfmt will catch most mechanical issues automatically. Focus your attention on:

1. **Business logic correctness** - Oxlint + Oxfmt can't validate your algorithms
2. **Meaningful naming** - Use descriptive names for functions, variables, and types
3. **Architecture decisions** - Component structure, data flow, and API design
4. **Edge cases** - Handle boundary conditions and error states
5. **User experience** - Accessibility, performance, and usability considerations
6. **Documentation** - Add comments for complex logic, but prefer self-documenting code

---

Most formatting and common issues are automatically fixed by Oxlint + Oxfmt. Run `npx ultracite fix` before committing to ensure compliance.
