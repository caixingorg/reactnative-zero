# React Native Zero 开发指南

[中文首页](../README.md) · [English guide](./GUIDE.en.md) · [架构图](./ARCHITECTURE.md) · [支付](./PAYMENT_INTEGRATION.md) · [发布](./RELEASE.md)

先确认终端所在的目录。**模板仓库**提供生成器、完整示例和维护脚本。**生成应用**只包含所选模块，具备自己的 `package.json`。两者的首页、运行时入口和检查命令都有区别。

[创建应用](#创建应用) · [原地初始化](#原地初始化) · [第一次修改](#第一次修改) · [环境与构建](#环境与构建) · [开发业务功能](#开发业务功能) · [隐私与权限](#隐私与权限) · [上传与支付](#上传与支付) · [验证与排障](#验证与排障)

## 创建应用

按[快速开始](../README.md#快速开始)准备环境。仓库的 [.nvmrc](../.nvmrc) 选择 Node 24，具体范围见 [package.json](../package.json) 的 `engines`。根工程的 `pnpm preflight` 会检查路径和代理网卡。路径必须只含 ASCII 字符，应用展示名可以用中文。

在**模板仓库**预览一份带账号、无需通知权限的项目。下例可用于暂时没有推送签名能力的 iOS 团队。

```sh
pnpm create-app --preset standard --remove notifications \
  --output ../harbor-mobile --name "Harbor Mobile" \
  --slug harbor-mobile --bundle-id com.acme.harbormobile --dry-run
```

检查输出的 `selected`、`dependencies` 和 `files`。期望保留 `account` 和 `auth`，不包含 `notifications`。去掉 `--dry-run` 即可创建。进入新目录后执行 `pnpm install --frozen-lockfile`。

| 参数                                                      | 如何选择                                                                                            |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `--preset`、`--output`、`--name`、`--slug`、`--bundle-id` | 非交互模式必填。slug 使用小写字母、数字和单个连字符。输出目录必须在模板之外                         |
| `--android-package`、`--scheme`                           | 不填时分别从 Bundle ID 和 slug 推导。替换示例标识后再配置签名、回调和深链                           |
| `--add`、`--remove`                                       | 使用[模块目录](../scripts/generator/catalog.ts)里的 ID，多个 ID 以逗号分隔，如 `--add media,upload` |
| `--api-url`、`--privacy-url`、`--terms-url`               | 生产 API、隐私政策和用户协议的公开地址。生成器拒绝含凭据、查询参数或片段的地址                      |

依赖会递归补齐。例如 `account` 依赖 `auth` 和 `i18n`，单独移除 `auth` 会使依赖关系失效。看到 `Invalid dependency` 时，从报错链左侧开始确认哪些功能还要保留。

## 原地初始化

需要保留模板仓库的示例、构建工具和 Git 历史时，可以在**全新的克隆副本**里执行以下命令。已用 `create-app` 生成项目的读者直接跳到[第一次修改](#第一次修改)。

```sh
git clone https://github.com/caixingorg/reactnative-zero.git harbor-full
cd harbor-full
pnpm install --frozen-lockfile
pnpm init-app --help
```

确认当前目录后运行 `pnpm init-app`，按提示填写身份和地址。它会改写 `app.identity.ts`、`package.json` 和环境配置。默认尝试把 `origin` 改名为 `template-upstream`，可用 `--skip-git` 保留原远端。完成后用 `git remote -v` 核对仓库归属，再配置自己的远端。

`--clean-starter` 会删除演示切片、关联路由和部分原生模块，并更新 Maestro 流程。仅在确认不需要演示内容的新副本中使用。完成后运行 `pnpm verify`。不要在已有业务仓库上重复初始化。

## 第一次修改

| 目标                     | 生成应用中的位置                                                   | 如何确认                                                    |
| ------------------------ | ------------------------------------------------------------------ | ----------------------------------------------------------- |
| 替换体验馆               | `src/features/home/screens/HomeScreen.tsx` 和同目录的 `Panels.tsx` | 刷新首页，更新 `tests/home.test.tsx` 中受影响的行为测试     |
| 修改名称、主题和隐私版本 | `app.identity.ts`                                                  | 检查主题切换。需要重新同意协议时更新 `privacyPolicyVersion` |
| 修改首页文案             | `src/shared/i18n/app-resources.ts`                                 | 检查长文本、大字体与系统语言。Lite 默认文案为中文           |
| 增加页面                 | `src/app/` 注册路由，`src/features/` 放功能实现                    | 检查进入、返回与直接打开路由                                |
| 接入账号                 | `src/features/auth/`、`src/core/network/`                          | 用测试后端验证登录、注册、刷新和退出                        |
| 更换应用图标             | `assets/icons/` 与 `config/expo-config-resolver.ts`                | 重新预构建并安装目标变体                                    |

替换首页后，先查引用再移除演示用的 `edition.ts`、`Panels.tsx` 和 `assets/coast.jpg`。模板仓库自身的首页入口是 [HomeStarterScreen.tsx](../src/features/home/screens/HomeStarterScreen.tsx)。

## 环境与构建

[app.config.ts](../app.config.ts) 读取 `config/env/<variant>.env`，同名进程变量优先。用 `EXPO_PUBLIC_API_BASE_URL`、`EXPO_PUBLIC_PRIVACY_POLICY_URL`、`EXPO_PUBLIC_USER_AGREEMENT_URL` 指定公开地址。客户端配置会随应用分发，签名口令、服务端密钥和商户私钥不要写入其中。

| `APP_VARIANT` | 应用标识后缀 | 预构建                  | 启动 Metro           |
| ------------- | ------------ | ----------------------- | -------------------- |
| `development` | `.dev`       | `pnpm prebuild:dev`     | `pnpm start`         |
| `staging`     | `.stg`       | `pnpm prebuild:staging` | `pnpm start:staging` |
| `production`  | 无           | `pnpm prebuild:prod`    | `pnpm start:prod`    |

**变体选择服务环境，Debug 和 Release 选择构建方式。** `pnpm ios` 与 `pnpm android` 固定使用 development。测试 staging Release 时，预构建和原生打包都要传同一个变体。以下为 Android 示例，命令在应用根目录执行。

```sh
APP_VARIANT=staging pnpm exec expo prebuild --platform android
(cd android && APP_VARIANT=staging ./gradlew assembleRelease)
```

iOS 归档时让 Xcode 的构建脚本也能读到匹配的 `APP_VARIANT`。更换变体、原生依赖、能力开关或插件后重新生成工程再编译。将原生改动维护在配置插件里，使用 `--clean` 前保留手工修改，它会重建原生目录。

- 生成应用的 production 配置要求有效 HTTPS 地址，禁止保留 `example.com` 及其子域名。Android 生产包还需要正式签名。
- 模板仓库按变体隔离 Metro 缓存，production 会替换[六个调试与演示模块](./ARCHITECTURE.md)。生成应用采用独立的 Metro 配置。
- 模板工程可通过 `EXPO_USE_CHINA_MIRRORS=true` 或 `false` 覆盖 `compliance.useChinaBuildMirrors`。构建镜像、默认语言和隐私同意是独立设置。

## 开发业务功能

依赖方向为 `src/app → src/features → src/shared → src/core`。以新增订单列表为例，页面放在 `src/features/orders/screens/OrderListScreen.tsx`，用 `src/features/orders/index.ts` 导出。路由只引用功能的公共入口。

```tsx
// src/app/orders.tsx
export { OrderListScreen as default } from '@/features/orders';
```

同一功能里的请求、响应校验和组件可以放在一起。多个功能共用的文案和组件放到 `src/shared`。模板仓库中的 [Feed API](../src/features/home/api/feed-api.ts) 展示了如何把返回值视为 `unknown` 并通过 Zod 校验。

**网络和账号。** 带账号的应用使用 `POST /auth/login`、`/auth/register`、`/auth/logout` 和 `/auth/refresh`。默认适配器识别数字业务码 `0`、`200`，过期码为 `401`、`40101`。并发请求共享一次刷新。修改协议时参考 [BackendAdapter](../src/core/network/types.ts) 和[默认实现](../src/core/network/default-backend-adapter.ts)。完整模板在 `createAppRuntime` 中注入，生成应用在 `src/core/runtime/index.ts` 装配。

**存储和界面。** 登录凭据使用 `secretStorage`，普通偏好和缓存使用 `keyValueStorage`。只有非敏感公开查询才适合设置 `meta.persistOffline`。完整模板的 [UI 组件](../src/core/ui/) 与[主题](../src/core/theme/)可供参考，生成项目以自己的 `src/core/ui` 导出为准。

## 隐私与权限

启用隐私门禁后，将读取设备信息或外发数据的 SDK 注册为延迟初始化项。在完整模板使用 `runtime.privacyGateStore`，生成应用可从 `@/core/runtime` 获取 `gate`。不要在模块导入时初始化 SDK。

- `phase2Initialized` 表示该轮初始化已经开始。某个钩子失败后，重新授权或显式调用 `gate.getState().ensurePhase2Initialized()` 会重试失败项。执行中和成功项保持去重。
- 撤回同意后，观测封装停止转发事件。实现 `suspend` 的委托会在重新同意后重新初始化。无 `suspend` 的委托沿用原监听，接入时还要核验 SDK 自身的后台行为。
- 权限请求从状态查询到设置引导按协调器排队。上一个请求结束后再读取下一个权限的状态。拍照等后续业务操作不占用队列。

选装 `camera` 后，将下面的组件放在功能目录。用户点击按钮时，[相机模块](../src/core/capabilities/camera/index.tsx)会按需发起授权请求。

```tsx
import { Button } from 'react-native';
import { useCameraCapability } from '@/core/capabilities/camera';

export function ScanButton({ openScanner }: { openScanner: () => void }) {
  const camera = useCameraCapability();

  async function onScanPress() {
    const granted = await camera.requestScannerAccess({
      title: '允许使用相机',
      description: '扫描包裹上的运单条码',
    });
    if (granted) openScanner();
  }

  return <Button title="扫描运单" disabled={!camera.enabled} onPress={onScanPress} />;
}
```

`openScanner` 由业务页面实现。自定义能力时，按 [PermissionRequestSpec](../src/core/permissions/types.ts) 提供 `kind`、`rationale` 与 `nativeProbe`，通过返回值的 `granted` 判断授权结果。

## 上传与支付

### 上传

`upload` 提供图片压缩、单文件上传、队列和 TUS 分片续传。账号应用优先通过 `useUploadCapability().tusUploader` 使用运行时注入的会话。直接创建上传器时传入 `getSession` 和 `subscribeSession`。无账号工程可使用公开上传。退出登录清除断点，旧版无归属断点需要重新上传。

在模板仓库运行以下本地服务，可模拟单文件上传前两次返回 503，观察重试。Android USB 设备可以在另一个终端执行 `adb reverse tcp:8787 tcp:8787`，再用 `EXPO_PUBLIC_API_BASE_URL=http://localhost:8787 pnpm android --device` 调试。

```sh
MOCK_UPLOAD_FAIL_FIRST=2 MOCK_UPLOAD_DELAY_MS=3000 pnpm mock:upload
```

### 支付

在生成应用的 `src/core/capabilities/payment/integration.ts` 中实现 `getPaymentOptions`，注入验单器和选装驱动。`src/shared/Payments.tsx` 管理初始化和释放。微信支付与 `auth` 同时启用时，恢复查单会检查当前用户、登录代次、授权和服务实例。网络异常或待支付的记录保留，权益发放以服务端为准。无账号应用需先取得可信用户标识。详见[支付接入](./PAYMENT_INTEGRATION.md)。

### 其他能力

本地音乐使用系统音频输出，蓝牙音响由用户在系统中配对。开启 `backgroundAudio` 还需要 `audio-video` 并重新预构建。完整模板提供 [OTA 扩展点](../src/core/updates/ota-coordinator.ts)和[版本策略](../src/core/version-policy/)，实际服务需要应用自行配置。

## 验证与排障

在**生成应用**中运行以下检查。生产地址配置完成后再运行 `pnpm verify:variants`。

```sh
pnpm typecheck
pnpm lint
pnpm format:check
pnpm check:cycles --strict
pnpm test:coverage --runInBand
```

| 现象                                                 | 先检查什么                                                                                 |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `Output exists` 或 `Output must be outside template` | 为输出选择一个新的同级目录，保留原项目                                                     |
| `ERR_PNPM_UNSUPPORTED_ENGINE`                        | 比较 `node -v`、`pnpm --version` 与仓库声明                                                |
| 开发客户端找不到 Metro                               | 模拟器可尝试 `REACT_NATIVE_PACKAGER_HOSTNAME=localhost pnpm ios`。真机使用可达的局域网地址 |
| `Production build blocked`                           | 检查三个公开地址。生成应用的变体检查也会读取 production                                    |
| `APP_VARIANT must match prebuild`                    | 核对生成原生工程与执行 Gradle 或 Xcode 时的变体。切换环境后重新预构建                      |
| iOS 个人团队不支持推送                               | 在新目录用 `--remove notifications` 生成测试项目，或选用有对应能力的签名团队               |

**维护模板。** `pnpm verify:generated all full` 对[样本矩阵](../tests/fixtures/app-presets/matrix.json)执行安装、测试、双端导出和预构建。使用 `pnpm verify:generated standard android` 或 `pnpm verify:generated standard ios` 可追加对应平台的调试编译。`payment` 样本没有选装微信，改动微信模块时请另建选装样本。

**升级与交付。** 原地初始化的仓库确认远端后，可用 `git fetch template-upstream` 和 `git diff HEAD template-upstream/main -- src/core config scripts` 评估变化。按需移植修复，保留业务环境文件。完整模板的 Fastlane 渠道构建、签名、内部分发与回滚见[发布手册](./RELEASE.md)。生成应用的 `delivery` 仅提供自己的检查工作流和分发预览。
