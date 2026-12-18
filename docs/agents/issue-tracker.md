# Issue tracker: GitHub

Issues and PRDs for this repository live as GitHub issues. Use the `gh` CLI for all operations.

## Conventions

- Create issues with `gh issue create`.
- Read issues and comments with `gh issue view <number> --comments`.
- List issues with `gh issue list` and appropriate state and label filters.
- Comment with `gh issue comment <number>`.
- Apply or remove labels with `gh issue edit <number>`.
- Close issues with `gh issue close <number>`.

Infer the repository from the configured GitHub remote.

When a skill says to publish to the issue tracker, create a GitHub issue. When it says to fetch a
ticket, read the corresponding GitHub issue and its comments.
