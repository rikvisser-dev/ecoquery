# Security policy

If you find a security problem in EcoQuery, please tell us privately first, so we can fix it before anyone else can use it. We're grateful for every report, and we won't take legal action against research done in good faith under this policy.

## How to report

Use either:

- **GitHub:** [report a vulnerability](https://github.com/rivi-software/ecoquery/security/advisories/new) privately on this repository. This is the quickest way, and lets us work on the fix with you.
- **Email:** support@rivi.software, with "Security" in the subject.

Please don't open a public issue, pull request or discussion about a vulnerability, and don't send it through the contact form on the site.

Write in English or Dutch. A good report says:

- what the problem is, and what someone could do with it
- the steps to reproduce it: the page, request or command, and what you saw
- the accounts you used (your own test accounts)
- how you'd like to be credited, if at all

## What we promise

- We reply within **3 working days** to say we've received your report.
- Within **10 working days**, we tell you whether we can reproduce it, how serious we think it is, and when we expect to fix it.
- We keep you updated until it's fixed, and tell you when it is.
- We aim to fix critical and high-severity problems within 30 days, and others within 90 days.
- Once it's fixed, we publish a GitHub security advisory and credit you by name, unless you'd rather stay anonymous.

We'd like you to wait until the fix is out, or 90 days after your report, before you publish anything about it. If we need longer, we'll explain why and agree a date with you.

We don't pay bug bounties. EcoQuery is run by a small company, [RIVI Software](https://rivi.software).

## What's in scope

- The site at https://ecoquery.eu, including its API and the MCP server at `/mcp`. `ecoquery.nl` and the `www.` addresses only redirect there.
- The code in this repository.
- The `ecoquery` CLI ([`@rivi-software/ecoquery`](https://www.npmjs.com/package/@rivi-software/ecoquery) on npm), in its latest version.

We fix problems in the live site and the latest CLI only. If you run your own copy of the code, update it from this repository.

Out of scope:

- Problems in the services EcoQuery runs on (Cloudflare, GitHub, PostHog, npm). Please report those to the company that runs them.
- Denial of service, or anything that only works by sending a very large number of requests.
- Spam, phishing or other social engineering aimed at our team or our users.
- Reports from automated scanners without a way to show real harm, such as a missing header or a TLS setting on its own.
- Problems that need someone's unlocked device, or a browser or operating system that is out of date.
- Self-XSS, or clickjacking on pages where there's nothing to click that changes anything.

## Testing rules

While looking for problems, please:

- Use accounts you created yourself. Never view, change or delete someone else's data. If you come across someone else's data by accident, stop, don't keep a copy, and tell us in your report.
- Do the least needed to show the problem: once you can show it, stop.
- Don't slow down or break the site. The site limits each IP address to 300 requests a minute, and scanning faster than that only gets you blocked.
- Don't send messages through the contact form while testing: each one goes to a person.
- Don't try to get in through our team, our offices or our suppliers.

## Safe harbour

If you follow this policy, we consider your research authorised, we won't take legal action against you or report you to the police for it, and if someone else does, we'll make clear that you acted with our permission. If you're unsure whether something is allowed, ask us first at support@rivi.software.
