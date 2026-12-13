# React Native Zero

**简体中文** · [English](./README.en.md)

[![主分支质量检查](https://github.com/caixingorg/reactnative-zero/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/caixingorg/reactnative-zero/actions/workflows/ci.yml)
[![派生应用验证](https://github.com/caixingorg/reactnative-zero/actions/workflows/generated-apps.yml/badge.svg?event=pull_request)](https://github.com/caixingorg/reactnative-zero/actions/workflows/generated-apps.yml)
[MIT 许可证](./LICENSE)

用 **Expo SDK 58、React Native 0.88 和 TypeScript** 创建独立的 iOS 与 Android 应用。选一套预设，按需增减模块，生成的项目自带源码、配置、测试和锁文件，可以脱离模板仓库单独维护。

[快速开始](#快速开始) · [选择预设](#选择预设) · [升级已有应用](#升级已有应用) · [开发指南](./docs/GUIDE.md) · [参与贡献](./CONTRIBUTING.md)

## 快速开始

使用 Node.js 24（24.3 及以上）和 pnpm 9.15.9。在只含 ASCII 字符的路径下操作。下例会在仓库旁创建 `harbor`，请确保该目录还不存在，父目录已存在且路径不经过符号链接。

```sh
git clone https://github.com/caixingorg/reactnative-zero.git
cd reactnative-zero
pnpm install --frozen-lockfile
pnpm create-app --preset lite --output ../harbor --name Harbor --slug harbor --bundle-id com.acme.harbor
cd ../harbor
pnpm install --frozen-lockfile
```

想先看会生成哪些文件？在 `pnpm create-app` 命令末尾加 `--dry-run`。预览会打印模块、依赖和文件清单。确认后去掉该参数再生成。

**先验证，再启动。** 在 `harbor` 目录运行以下命令，无需启动模拟器。

```sh
pnpm typecheck
pnpm exec jest --runInBand --runTestsByPath tests/home.test.tsx
```

| 目标                   | 命令           | 准备工作                                              |
| ---------------------- | -------------- | ----------------------------------------------------- |
| Android                | `pnpm android` | JDK 17、Android SDK，以及模拟器或已连接的设备         |
| iOS                    | `pnpm ios`     | macOS、Xcode、CocoaPods，以及模拟器或已配置签名的设备 |
| 已安装匹配的开发客户端 | `pnpm start`   | 打开客户端并连接 Metro                                |

项目依赖原生模块，首次运行请编译开发客户端，Expo Go 无法加载完整功能。首次同意隐私政策后，在首页切换主题试试。修改 `src/features/home/screens/HomeScreen.tsx` 即可替换首页，修改 `app.identity.ts` 可调整名称、标识及主题。Lite 无需账号即可体验。若选择带账号的预设，登录前需将示例地址换成自己的后端。

## 选择预设

| 预设         | 适用场景                 | 默认内容                                                                      | 可追加到生成命令的选项    |
| ------------ | ------------------------ | ----------------------------------------------------------------------------- | ------------------------- |
| `lite`       | 单页原型、独立工具       | 首页、隐私同意、主题、网络状态、本地存储                                      | `--add media,upload`      |
| `standard`   | 需要账号和设备功能的应用 | 在 Lite 上增加双 Tab、登录注册、设置、离线缓存、相机、文件和上传等            | `--remove notifications`  |
| `enterprise` | 需要支付与交付流程的团队 | 在 Standard 上增加支付协调、监控与社交登录接口、版本策略、CI 和 Fastlane 预览 | `--add wechat-pay,alipay` |

修改 `--preset` 后再附加对应选项。生成器会补齐依赖，若移除了其他模块需要的能力，会列出冲突链。执行 `pnpm create-app --help` 查看[全部模块](./scripts/generator/catalog.ts)。

**支付渠道单独选择。** Enterprise 默认包含支付流程，微信、支付宝和应用内购买分别通过 `wechat-pay`、`alipay`、`iap` 选装。实际交易需要配置驱动、商户信息和服务端验单。详见[支付接入](./docs/PAYMENT_INTEGRATION.md)。

## 选择工作方式

| 我想做什么       | 从哪里开始                                                                                                                                                          |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 创建独立应用     | 按上面的示例生成，或在模板目录运行 `pnpm create-app` 进入交互模式                                                                                                   |
| 体验完整示例     | 在模板目录安装依赖，运行 `pnpm android` 或 `pnpm ios`，查看示例业务与能力实验室                                                                                     |
| 以完整仓库为起点 | 在**新的克隆副本**中运行 `pnpm init-app`。它会原地改写配置，通常还会重命名 `origin`。`--clean-starter` 会删除演示代码，详见[初始化说明](./docs/GUIDE.md#原地初始化) |

## 升级已有应用

生成器的更新不会自动同步到已创建的应用。用原预设和模块选项在新目录再生成一次，对比源码、依赖和原生插件，保留自己的身份配置、业务代码和环境文件。

- **原生构建**　同步变体检查插件后重新预构建。Release 必须显式设置与预构建一致的 `APP_VARIANT`。staging 可以构建 Release 包。见[环境与构建](./docs/GUIDE.md#环境与构建)。
- **隐私与权限**　再次同意后，可暂停的埋点和错误上报会重新初始化。失败项支持显式重试。每个权限协调器依次处理状态查询、用途说明、系统请求和设置引导。
- **微信支付**　同时选装微信支付和账号能力时，授权、驱动和登录就绪后按当前用户查单。上架前在真机验证进程被回收后的返回流程。
- **断点上传**　TUS 断点按账号隔离，退出登录会清除断点。旧断点缺少账号信息，升级前未完成的上传需要重新开始。

## 验证与文档

下列命令在**模板仓库根目录**运行。生成应用的检查命令见[开发指南](./docs/GUIDE.md#验证与排障)。

| 命令                               | 检查范围                                         |
| ---------------------------------- | ------------------------------------------------ |
| `pnpm verify`                      | 类型、ESLint、Maestro 流程定义、Jest             |
| `pnpm verify:variants`             | 三种变体在两种编译模式下的配置隔离               |
| `pnpm verify:generated lite quick` | 生成独立样本并检查安装、配置、代码和测试         |
| `pnpm verify:generated all full`   | 验证全部预设及裁剪组合，另做双端导出和原生预构建 |

[开发指南](./docs/GUIDE.md) · [架构与模块](./docs/ARCHITECTURE.md) · [发布手册](./docs/RELEASE.md) · [真机性能测量](./docs/PERFORMANCE_BASELINE.md)

欢迎通过 [Issues](https://github.com/caixingorg/reactnative-zero/issues) 报告可复现的问题。提交代码前请阅读[贡献指南](./CONTRIBUTING.md)。安全问题请按[安全政策](./SECURITY.md)私下报告。
