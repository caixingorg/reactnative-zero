name: Mobile checks
on: [push, pull_request, workflow_dispatch]
permissions:
  contents: read
jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: pnpm
      - run: pnpm install --frozen-lockfile
      - run: pnpm typecheck && pnpm lint && pnpm format:check && pnpm check:cycles --strict
      - run: pnpm test:coverage --runInBand
      - run: pnpm verify:maestro
      - run: APP_VARIANT=staging pnpm exec expo export --platform android --platform ios
      - uses: actions/upload-artifact@v4
        with:
          name: staging-export
          path: dist/
