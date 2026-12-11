# Contributing

Thanks for helping make Furrow better.

## Reporting a bug

Open an [issue](https://github.com/furrow-run/furrow/issues/new/choose) with:

- what you did or ran
- what you expected and what happened instead
- your Node, framework and browser versions

Leave out secrets and anything from your users' data. For security problems, use a private report instead (see [SECURITY.md](SECURITY.md)).

## Suggesting a change

Open an issue first for anything bigger than a small fix, so we can agree on the approach before you write code.

## Making a pull request

```bash
git clone https://github.com/furrow-run/furrow.git
cd furrow
npm run setup
npm test
```

- Keep pull requests small and focused on one thing.
- `npm test` must pass. The tests need no keys.
- Add a line to [CHANGELOG.md](CHANGELOG.md) under a new "Unreleased" heading.

By contributing, you agree that your contribution is licensed under the same [license](LICENSE.md) as the project.
