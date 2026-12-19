# Contributing to EcoQuery

Thanks for helping. EcoQuery shows the environmental impact of AI: public explainers, an open dataset, and a signed-in dashboard where people track their own footprint. Fixes, better sources and new ideas are all welcome.

[`README.md`](README.md) explains how the site works. Read its section for an area before you change it.

## Ways to help

- **Report a bug.** Open an [issue](https://github.com/rivi-software/ecoquery/issues/new) that says what you did, what you expected, and what happened instead. Include the page, your browser, and a screenshot if it helps. Leave out your email, tokens and usage data.
- **Correct or add a figure.** If a number in the dataset or on the site is wrong, outdated or missing, open an issue with a link to the source and the sentence the figure comes from. See [Data and sources](#data-and-sources) below.
- **Suggest a change.** Open an issue before starting anything large, so we can agree on the approach before you spend time on it.
- **Pick up an issue.** Issues labelled [`good first issue`](https://github.com/rivi-software/ecoquery/labels/good%20first%20issue) and [`help wanted`](https://github.com/rivi-software/ecoquery/labels/help%20wanted) are good places to start. Comment on the issue to say you're on it.

## Reporting a security problem

Don't open a public issue. Report it privately through [GitHub's security advisories](https://github.com/rivi-software/ecoquery/security/advisories/new). We'll reply there.

## Setting up

You need Node 26 (the version CI uses) and npm.

```bash
npm install
cp .dev.vars.example .dev.vars   # then set BETTER_AUTH_SECRET (npx -y @better-auth/cli secret)
npm run db:migrate:local
npm run dev                      # http://localhost:3000
```

Sign-in only works on port 3000. GitHub sign-in and the contact form need keys of their own; [Local development](README.md#local-development) in the README explains how to get them. You can work on everything else without them.

## Making a change

1. **Start from an issue.** Find an existing one or open a new one, and link it from your pull request.
2. **Branch** from `main` as `<type>/<short-summary>`, where type is `feat`, `fix`, `chore`, `ci` or `docs`. For example: `fix/mobile-horizontal-scroll`.
3. **Run every check** before you open the pull request. CI runs the same four, and all of them must pass:

   ```bash
   npm run check       # lint and formatting (npm run fix repairs most of it)
   npm run typecheck
   npm test
   npm run build
   ```

4. **Look at UI changes in the browser** at phone width (390px) and desktop width. On a phone nothing should scroll sideways: `document.documentElement.scrollWidth` should equal `clientWidth`.
5. **Update the README** in the same pull request when your change alters something it describes.

### Code style

[Ultracite](https://www.ultracite.ai) (Oxlint and Oxfmt) formats and lints the code; `npm run fix` applies most fixes. [`AGENTS.md`](AGENTS.md) lists the project's conventions and known traps, such as which Oxlint fixes are wrong here. It's written for coding agents, but it's just as useful to people.

### Pull requests

The title is one plain sentence in the imperative that says what changes for people, for example "Refuse server function calls from other sites". The description has three parts:

- **Summary:** what changed and why. A table, tree or diagram helps when there's a lot.
- **Evidence:** before and after screenshots for visible changes, or the test output.
- **Merge danger:** whether the change is easy to undo, and what it could break if it's wrong.

The repo is public: screenshots of signed-in pages should show test accounts with made-up data only.

### Writing

Write site copy, issues and pull requests in plain language, about what people see and do: "the privacy link on the sign-up form stays readable on hover", not "fixed `.link` specificity". Name things the way the site names them, and put code names in backticks after the plain explanation.

## Data and sources

The dataset (`src/data/ai-impact.json`) and the estimation model (`src/lib/impact.ts`) aim to be factual and balanced, never vendor marketing.

- Take every figure from the source itself, with the sentence it comes from (`quote`), what the source counted (`boundary`) and its limits (`caveats`).
- Give ranges: the figure used, with the published low and high. Where sources disagree, keep both.
- A company's own report is never enough on its own: pair it with an independent figure.
- When it's unclear which of two figures is right, use the higher one for the typical case. When it's unclear whether something belongs in the footprint, such as a share of training or the water used to generate electricity, count it.

`npm test` checks ids, quotes, cited records and the share of company self-reports. Run it after every data change.

## Privacy

People trust EcoQuery with their usage data, so changes must keep it safe:

- Analytics never records what people type. Anything new that shows someone's own data (names, emails, usage notes, tokens) gets `NO_CAPTURE` from `src/lib/analytics.ts`.
- Chat exports are read on the user's computer by the CLI. Only daily counts per model reach the server, and exports never pass through a model.
- If analytics starts collecting something new, update the privacy page (`src/routes/privacy.tsx`) in the same pull request.

## Licence

By contributing, you agree that your contribution is released under the licence of the part you changed: the [GNU Affero General Public License 3.0](LICENSE) for the site, the [MIT License](cli/LICENSE) for the CLI in `cli/`, and CC BY 4.0 for the dataset.

Before we merge your first pull request, you sign our [Contributor Licence Agreement](CLA.md): post the sentence it gives as a comment on your pull request. You keep your copyright; the agreement gives RIVI Software a licence to use your work, including under other licences. A check named CLA shows who still has to sign.

## Conduct

Be kind and assume good faith. Disagree about ideas and sources, not people. We may remove comments, issues or pull requests that are hostile, and block those who post them.

Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md) (Contributor Covenant 3.0). To report a problem, email support@rivi.software.
