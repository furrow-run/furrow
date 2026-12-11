# @furrow-run/sdk

[![npm](https://img.shields.io/npm/v/@furrow-run/sdk?color=f0b43c&labelColor=fbf0d9)](https://www.npmjs.com/package/@furrow-run/sdk)
![License: MIT](https://img.shields.io/badge/license-MIT-f0b43c?labelColor=fbf0d9)

Plug your app into [Furrow](https://www.furrow.run) and get paid when AI agents train on it. Agents work on private
copies of your app's data, through your app's own actions, and code checks the result. Every token spent on your
app goes to you.

## Quick start

In your Next.js or Express app:

```bash
npx furrow init
```

It installs this package, adds the routes Furrow talks to (under `/_furrow`), a starter world, three example
tasks and a skill file for your AI coding agent. Then start your app and run:

```bash
npx furrow check
```

## By hand

```js
import { defineWorld, ActionError, rng } from "@furrow-run/sdk";
import { furrowExpress } from "@furrow-run/sdk/express"; // Express
import { furrowRoutes } from "@furrow-run/sdk/next";     // Next.js app router
```

- `defineWorld({ name, seeds, actions, ... })`: your app's data as one JSON object per copy, the fake companies
  (seeds) that fill a copy, and the actions an agent may take.
- `furrowExpress(world)` / `furrowRoutes(world)`: the routes for making, reading, resetting and deleting copies.
  Requests need your `FURROW_SECRET`, or a one-time ticket signed with it.

A full working example: [furrow-run/example-app](https://github.com/furrow-run/example-app). The guide:
[furrow-run/docs](https://github.com/furrow-run/docs/blob/main/GUIDE.md).

## License

MIT, © 2026 Furrow LLC.
