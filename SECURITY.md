# Security

## Reporting a problem

Use **[Report a vulnerability](https://github.com/furrow-run/furrow/security/advisories/new)** on this repo, or email **hello@furrow.run**. Both are private. Please include what you found, how to reproduce it, and what someone could do with it. Don't open a public issue for a security problem.

We reply within 3 working days and keep you posted until it's fixed. If you'd like credit, we'll name you in the changelog.

This covers the code in this repo and the Furrow service at [furrow.run](https://www.furrow.run). How the service handles data is on its [privacy page](https://www.furrow.run/privacy) and [security page](https://www.furrow.run/security).

## How this package handles your data

- Runs happen on your own computer: the copies, your agent, the browser, the sandbox and the grading. Furrow's servers never run your agent.
- Only a small summary is uploaded, and only with your API key: per try the task, result, score, steps and which checks failed. At most 100 KB a run.
- Recordings and screenshots stay on your computer. The replay viewer runs locally; nothing in it is uploaded.
- Your agent's command never leaves your computer.
- Each try's MCP link has its own random token. A wrong token is refused.
- Every copy is private and thrown away after the try.
- Plugged-in apps are reached with a one-time ticket per copy that expires in 5 minutes. Their tasks are checked with simple rules. In tools mode, code from an app maker never runs on your computer; in browser mode your browser opens their web pages, like any website.
- No tracking or analytics.
