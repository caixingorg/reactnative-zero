# React Native Zero developer guide

[English home](../README.en.md) · [中文指南](./GUIDE.md) · [Module catalog](../scripts/generator/catalog.ts) · [Security policy](../SECURITY.md)

Start by checking your working directory. The **template repository** contains the generator, a full demo and maintenance scripts. A **generated app** has its own `package.json` and includes only the modules selected for that app. Its screens, runtime setup and available scripts differ from the template.

[Generate an app](#generate-an-app) · [In-place setup](#in-place-setup) · [First edits](#first-edits) · [Build variants](#build-variants) · [Features](#develop-a-feature) · [Permissions](#consent-and-permissions) · [Uploads](#uploads) · [Payments](#payments) · [Troubleshooting](#testing-and-troubleshooting) · [Contributing](#contributing)

## Generate an app

Follow the [quick start](../README.en.md#quick-start) to install dependencies. The template selects Node 24 in [.nvmrc](../.nvmrc). See [package.json](../package.json) for the full supported range. Run `pnpm preflight` in the template to check for non-ASCII paths and virtual network adapters. Your display name can use Unicode.

In the **template directory**, preview a project with accounts and no push notifications. This is useful if your iOS development team cannot provision push notifications.

```sh
pnpm create-app --preset standard --remove notifications \
  --output ../harbor-mobile --name "Harbor Mobile" \
  --slug harbor-mobile --bundle-id com.acme.harbormobile --dry-run
```

Inspect `selected`, `dependencies` and `files`. You should see `account` and `auth` in the selection, with `notifications` absent. Remove `--dry-run` to create the app. Change into the new directory and run `pnpm install --frozen-lockfile`.

| Options                                                   | How to choose                                                                                                                                       |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--preset`, `--output`, `--name`, `--slug`, `--bundle-id` | Required for non-interactive generation. Use lowercase letters, numbers and single hyphens in the slug. Choose a new directory outside the template |
| `--android-package`, `--scheme`                           | Default to values derived from the bundle ID and slug. Replace example identifiers before configuring signing, callbacks and deep links             |
| `--add`, `--remove`                                       | Use comma-separated IDs from the [module catalog](../scripts/generator/catalog.ts), such as `--add media,upload`                                    |
| `--api-url`, `--privacy-url`, `--terms-url`               | Public production API, privacy policy and terms URLs. The generator rejects credentials, query strings and fragments                                |

The generator resolves dependencies recursively. For instance, `account` requires `auth` and `i18n`. Removing `auth` while keeping `account` produces an `Invalid dependency` error. Read the reported chain from the left to identify the feature that needs it.

## In-place setup

Choose this path to keep the full repository, its tooling and Git history. Work in a **fresh clone**. If you already used `create-app`, continue to [First edits](#first-edits).

```sh
git clone https://github.com/caixingorg/reactnative-zero.git harbor-full
cd harbor-full
pnpm install --frozen-lockfile
pnpm init-app --help
```

Check your working directory before running `pnpm init-app`. It rewrites `app.identity.ts`, `package.json` and the environment files. It also tries to rename `origin` to `template-upstream`. Pass `--skip-git` to preserve the current remote. Inspect `git remote -v` before connecting your own repository.

Use `--clean-starter` only on a fresh copy where you can discard the demo screens, associated routes and sample native modules. This also updates the Maestro flows. Run `pnpm verify` after initialization. Avoid running the initializer again on an app with business changes.

## First edits

| Goal                              | Path in the generated app                                               | Check                                                                                     |
| --------------------------------- | ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Replace the showcase              | `src/features/home/screens/HomeScreen.tsx` and its sibling `Panels.tsx` | Reload the app and update the relevant behavior tests in `tests/home.test.tsx`            |
| Set the brand and privacy version | `app.identity.ts`                                                       | Check light and dark mode. Update `privacyPolicyVersion` when users need to renew consent |
| Localize the showcase             | `src/shared/i18n/app-resources.ts`                                      | Check long strings and large text. Lite ships with Chinese UI copy                        |
| Add a page                        | Register the route in `src/app/` and implement it in `src/features/`    | Test navigation, back behavior and opening the route directly                             |
| Connect an account backend        | `src/features/auth/` and `src/core/network/`                            | Test sign-in, registration, token refresh and sign-out against a test server              |
| Replace icons                     | `assets/icons/` and `config/expo-config-resolver.ts`                    | Regenerate and install the target variant                                                 |

Check remaining imports and asset references before removing the showcase’s `edition.ts`, `Panels.tsx` or `assets/coast.jpg`. The template itself uses [HomeStarterScreen.tsx](../src/features/home/screens/HomeStarterScreen.tsx).

## Build variants

[app.config.ts](../app.config.ts) reads `config/env/<variant>.env`. Process environment variables override matching entries. Configure `EXPO_PUBLIC_API_BASE_URL`, `EXPO_PUBLIC_PRIVACY_POLICY_URL` and `EXPO_PUBLIC_USER_AGREEMENT_URL` with public URLs. Keep signing passwords, server secrets and merchant private keys out of client configuration.

| `APP_VARIANT` | App ID suffix | Generate native projects | Start Metro          |
| ------------- | ------------- | ------------------------ | -------------------- |
| `development` | `.dev`        | `pnpm prebuild:dev`      | `pnpm start`         |
| `staging`     | `.stg`        | `pnpm prebuild:staging`  | `pnpm start:staging` |
| `production`  | None          | `pnpm prebuild:prod`     | `pnpm start:prod`    |

**A variant selects the environment. Debug and Release select how to build the app.** Both `pnpm ios` and `pnpm android` use development. To build a staging Release on Android, set the same variant for both steps from the app directory.

```sh
APP_VARIANT=staging pnpm exec expo prebuild --platform android
(cd android && APP_VARIANT=staging ./gradlew assembleRelease)
```

For an iOS archive, make the matching `APP_VARIANT` available to the Xcode build script. Regenerate and rebuild after changing the variant, native dependencies, capability switches or config plugins. Keep native customizations in plugins. Save manual edits before using `--clean` because it regenerates native directories.

- Production requires HTTPS URLs. Generated apps reject `example.com` and its subdomains in production. Android production builds also require release signing.
- The template separates Metro caches by variant and swaps [six development modules](../metro.config.js) for production implementations. Generated apps have their own Metro configuration.
- Set `EXPO_USE_CHINA_MIRRORS=true` or `false` to override `compliance.useChinaBuildMirrors` in the template. Mirror selection is independent of language and consent settings.

## Develop a feature

Dependencies flow from `src/app → src/features → src/shared → src/core`. For an orders screen, implement `src/features/orders/screens/OrderListScreen.tsx` and export it from `src/features/orders/index.ts`. The route imports the feature’s public entry point.

```tsx
// src/app/orders.tsx
export { OrderListScreen as default } from '@/features/orders';
```

Keep feature-specific requests, response validation and components together. Move shared UI and copy to `src/shared`. The template’s [feed client](../src/features/home/api/feed-api.ts) shows how to parse an unknown response with Zod.

**Networking.** Apps with accounts use `POST /auth/login`, `/auth/register`, `/auth/logout` and `/auth/refresh`. The default adapter recognizes numeric success codes `0` and `200` and expired credentials via `401` or `40101`. Concurrent requests share a refresh operation. Compare the [adapter contract](../src/core/network/types.ts) and [default implementation](../src/core/network/default-backend-adapter.ts) before customizing the protocol. Wire it through `createAppRuntime` in the template or `src/core/runtime/index.ts` in a generated app.

**Storage and UI.** Keep login credentials in `secretStorage` and preferences in `keyValueStorage`. Enable `meta.persistOffline` only for public, non-sensitive queries. The template has [UI components](../src/core/ui/) and [theme primitives](../src/core/theme/). Check your own `src/core/ui` exports before using them in a generated app.

## Consent and permissions

When consent is required, register SDKs that collect device data or send telemetry as deferred initializers. Use `runtime.privacyGateStore` in the full template or import `gate` from `@/core/runtime` in a generated app. Avoid initializing SDKs at import time.

- `phase2Initialized` means initialization has started. Renewing consent or calling `gate.getState().ensurePhase2Initialized()` retries failed hooks. Successful and pending hooks stay deduplicated.
- Revoking consent stops event forwarding. Delegates that implement `suspend` reinitialize on renewed consent. Other delegates keep their listeners. Check the SDK’s own background behavior separately.
- Each permission coordinator queues the complete request through the settings prompt. The next request checks the latest status. Subsequent actions such as taking a photo run outside the queue.

With `camera` selected, add this component to a feature directory. The [camera capability](../src/core/capabilities/camera/index.tsx) checks permission when the user taps the button.

```tsx
import { Button } from 'react-native';
import { useCameraCapability } from '@/core/capabilities/camera';

export function ScanButton({ openScanner }: { openScanner: () => void }) {
  const camera = useCameraCapability();

  async function onScanPress() {
    const granted = await camera.requestScannerAccess({
      title: 'Allow camera access',
      description: 'Scan the tracking barcode on a parcel',
    });
    if (granted) openScanner();
  }

  return <Button title="Scan parcel" disabled={!camera.enabled} onPress={onScanPress} />;
}
```

Supply `openScanner` in your screen. For custom permissions, pass `kind`, `rationale` and a `nativeProbe` according to [PermissionRequestSpec](../src/core/permissions/types.ts). Check the returned `granted` field.

## Uploads

The `upload` module supports image compression, single-file transfers, queues and resumable TUS uploads. In an account-based app, use `useUploadCapability().tusUploader` to inherit session handling. If you create an uploader directly, supply `getSession` and `subscribeSession`. Apps without accounts can use public uploads.

Switching accounts cancels stale transfers. Signing out clears checkpoints. Existing uploads recorded without account ownership must restart after upgrading.

To exercise single-file retries in the template, start the local server with two simulated 503 responses. For Android over USB, run `adb reverse tcp:8787 tcp:8787` in a second terminal, then `EXPO_PUBLIC_API_BASE_URL=http://localhost:8787 pnpm android --device`.

```sh
MOCK_UPLOAD_FAIL_FIRST=2 MOCK_UPLOAD_DELAY_MS=3000 pnpm mock:upload
```

## Payments

In a generated app with `payment`, implement `getPaymentOptions` in `src/core/capabilities/payment/integration.ts`. Supply a server verifier and the drivers you selected. `src/shared/Payments.tsx` manages driver setup and disposal.

For WeChat Pay, opt in with `--add wechat-pay` and regenerate the native projects. With `auth` enabled, recovery checks the service instance, current user, session revision and consent. Pending orders and network failures remain available for later verification. Without authentication, supply a reliable user ID before calling `checkout.recoverPendingSessions({ userId })`.

Grant entitlements only after server verification. Test a return after process termination, a duplicate callback, an account switch and a consent withdrawal on a device. See the [payment integration reference in Chinese](./PAYMENT_INTEGRATION.md).

## Testing and troubleshooting

Run the following checks in a **generated app**. Configure production URLs before running `pnpm verify:variants`.

```sh
pnpm typecheck
pnpm lint
pnpm format:check
pnpm check:cycles --strict
pnpm test:coverage --runInBand
```

| Symptom                                              | First check                                                                                                     |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `Output exists` or `Output must be outside template` | Pick a new sibling directory and keep the old project intact                                                    |
| `ERR_PNPM_UNSUPPORTED_ENGINE`                        | Compare `node -v` and `pnpm --version` with the project requirements                                            |
| The client cannot find Metro                         | On a simulator try `REACT_NATIVE_PACKAGER_HOSTNAME=localhost pnpm ios`. For devices use a reachable LAN address |
| `Production build blocked`                           | Check all three public URLs. The variant check reads production settings too                                    |
| `APP_VARIANT must match prebuild`                    | Match the settings used for native generation and Gradle or Xcode. Regenerate after changing environments       |
| Your iOS team cannot provision push notifications    | Generate a fresh app with `--remove notifications` or use a team provisioned for push                           |

## Contributing

In the template, use a focused branch, follow Conventional Commits for the PR title and run `pnpm verify`. Include the motivation, changes and verification steps. Add screenshots for UI changes. Report vulnerabilities using the [private reporting process](../SECURITY.md). See the [full contribution guide in Chinese](../CONTRIBUTING.md).

`pnpm verify:generated all full` tests the [sample matrix](../tests/fixtures/app-presets/matrix.json) and runs native prebuilds and exports. Use `pnpm verify:generated standard android` or `pnpm verify:generated standard ios` for a platform-specific debug build. The `payment` sample does not include WeChat Pay. Generate a separate sample for that integration.

For an in-place clone with a verified upstream, review `git diff HEAD template-upstream/main -- src/core config scripts` after `git fetch template-upstream`. Port fixes selectively and preserve app-specific environment files.

## Release checklist

- Verify public HTTPS endpoints, identifiers, native capabilities, signing and both platforms on devices.
- The template’s `main` branch runs CI on push. The release workflow uses `vX.Y.Z-rc.N` for staging and `vX.Y.Z` for production. Configure the protected `release` environment, reviewers and distribution credentials before pushing any release tag.
- A generated project with `delivery` includes its own mobile checks and Fastlane preview. Review [the template release workflow](../.github/workflows/release.yml) and [operations guide in Chinese](./RELEASE.md) before adopting distribution.
