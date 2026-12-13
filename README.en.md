# React Native Zero

[简体中文](./README.md) · **English**

[![Quality checks on main](https://github.com/caixingorg/reactnative-zero/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/caixingorg/reactnative-zero/actions/workflows/ci.yml)
[![Generated app checks](https://github.com/caixingorg/reactnative-zero/actions/workflows/generated-apps.yml/badge.svg?event=pull_request)](https://github.com/caixingorg/reactnative-zero/actions/workflows/generated-apps.yml)
[MIT license](./LICENSE)

Build a standalone iOS and Android app with **Expo SDK 58, React Native 0.88 and TypeScript**. Choose a preset and add or remove modules. The generated project includes its own source, configuration, tests and lockfile. You can maintain it independently of this repository.

[Quick start](#quick-start) · [Choose a preset](#choose-a-preset) · [Upgrade an existing app](#upgrade-an-existing-app) · [Developer guide](./docs/GUIDE.en.md) · [Contributing](./docs/GUIDE.en.md#contributing)

## Quick start

Use Node.js 24 (24.3 or later in the 24.x series) and pnpm 9.15.9. Choose an ASCII-only path without symlinks. The generator creates `harbor` alongside the cloned repository. Its parent must exist and `harbor` must be a new directory.

```sh
git clone https://github.com/caixingorg/reactnative-zero.git
cd reactnative-zero
pnpm install --frozen-lockfile
pnpm create-app --preset lite --output ../harbor --name Harbor --slug harbor --bundle-id com.acme.harbor
cd ../harbor
pnpm install --frozen-lockfile
```

To preview the modules, dependencies and files, append `--dry-run` to the `pnpm create-app` command. Run it again without that flag to create the app.

**Check the generated app** from the `harbor` directory. These commands work without a simulator.

```sh
pnpm typecheck
pnpm exec jest --runInBand --runTestsByPath tests/home.test.tsx
```

| Target                     | Command        | What you need                                                 |
| -------------------------- | -------------- | ------------------------------------------------------------- |
| Android                    | `pnpm android` | JDK 17, Android SDK and an emulator or connected device       |
| iOS                        | `pnpm ios`     | macOS, Xcode, CocoaPods and a simulator or provisioned device |
| Existing development build | `pnpm start`   | Open the matching development client and connect to Metro     |

Build a development client for the first run. Expo Go cannot load all the native modules. Accept the privacy prompt, then try the theme switch on the home screen. Edit `src/features/home/screens/HomeScreen.tsx` to replace the demo and `app.identity.ts` to change the name, identifiers and theme. Lite works without an account. For presets with sign-in, connect your backend before testing authentication.

## Choose a preset

| Preset       | Best for                                | Included by default                                                                                                  | Example flags             |
| ------------ | --------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| `lite`       | Prototypes and single-screen tools      | Home screen, consent, theming, connectivity and local storage                                                        | `--add media,upload`      |
| `standard`   | Apps with accounts and device features  | Lite plus two tabs, sign-in, registration, settings, offline caching, camera, files and uploads                      | `--remove notifications`  |
| `enterprise` | Teams integrating payments and delivery | Standard plus payment coordination, monitoring and social auth interfaces, version policy, CI and a Fastlane preview | `--add wechat-pay,alipay` |

Set `--preset` and append the flags you need. The generator includes dependencies automatically and reports the dependency chain if a required module is removed. Run `pnpm create-app --help` or browse the [module catalog](./scripts/generator/catalog.ts).

**Choose payment providers separately.** Enterprise includes payment coordination. Select `wechat-pay`, `alipay` or `iap` for the relevant integrations. Live payments require configured drivers, merchant setup and server-side verification. See [Payments](./docs/GUIDE.en.md#payments).

## Choose a workflow

| Goal                        | Where to start                                                                                                                                                                                                             |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Generate a standalone app   | Follow the example above or run `pnpm create-app` in the template directory for interactive prompts in Chinese                                                                                                             |
| Explore the full demo       | Install dependencies in the template directory and run `pnpm android` or `pnpm ios` to explore the sample screens and capabilities                                                                                         |
| Adapt the entire repository | Run `pnpm init-app` in a **fresh clone**. It rewrites configuration in place and normally renames `origin`. The optional `--clean-starter` flag deletes demo code. See [In-place setup](./docs/GUIDE.en.md#in-place-setup) |

## Upgrade an existing app

Generated apps do not receive template updates automatically. Generate another copy with the original preset and module flags. Compare the source, dependencies and native plugins while preserving your app identity, business logic and environment files.

- **Native builds.** Regenerate native projects after adopting the variant plugin. Set `APP_VARIANT` explicitly for Release builds and match the value used for prebuild. A staging Release build is supported. See [Build variants](./docs/GUIDE.en.md#build-variants).
- **Consent and permissions.** Analytics and error reporters that support suspension reinitialize after renewed consent. Failed initializers can be retried explicitly. Each permission coordinator queues the status check, rationale, OS request and settings prompt together.
- **WeChat Pay.** With both WeChat Pay and authentication enabled, recovery checks the current user’s pending orders after consent, driver initialization and sign-in. Test a return from WeChat after the OS terminates your app.
- **Resumable uploads.** TUS checkpoints are scoped to the account and cleared on sign-out. Unfinished uploads using older checkpoints must restart because those records lack account ownership.

## Checks and documentation

Run these commands in the **template repository**. For checks inside a generated app, see [Testing and troubleshooting](./docs/GUIDE.en.md#testing-and-troubleshooting).

| Command                            | What it checks                                                                                  |
| ---------------------------------- | ----------------------------------------------------------------------------------------------- |
| `pnpm verify`                      | Types, ESLint, Maestro flow definitions and Jest                                                |
| `pnpm verify:variants`             | Three variants across two compilation modes                                                     |
| `pnpm verify:generated lite quick` | Isolated installation, configuration, code checks and tests for one sample                      |
| `pnpm verify:generated all full`   | All preset and customization samples, including exports and native prebuilds for both platforms |

Start with the [English developer guide](./docs/GUIDE.en.md). Detailed references in Chinese cover [architecture](./docs/ARCHITECTURE.md), [release operations](./docs/RELEASE.md) and [device performance testing](./docs/PERFORMANCE_BASELINE.md).

Report reproducible bugs in [Issues](https://github.com/caixingorg/reactnative-zero/issues). Read the [contribution notes](./docs/GUIDE.en.md#contributing) before opening a PR. Report vulnerabilities privately using the [security policy](./SECURITY.md).
