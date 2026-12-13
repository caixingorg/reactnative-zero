# 支付接入指南

[中文首页](../README.md) · [Payments in English](./GUIDE.en.md#payments) · [开发指南](./GUIDE.md#上传与支付)

先确认项目来源。完整模板包含[收银台示例](../src/features/payment/screens/CheckoutScreen.tsx)、支付驱动和本地原生模块。独立应用的内容由[生成器](../scripts/generator/enterprise.ts)按选项决定。

| 选择 | 生成结果 | 还需要接入 |
| --- | --- | --- |
| `enterprise` 或 `--add payment` | 支付协调器、待查订单存储、零元驱动及接入入口 | 在 `src/core/capabilities/payment/integration.ts` 实现 `getPaymentOptions`，传入 `verifier` 和驱动 |
| `--add wechat-pay` 或 `--add alipay` | 对应驱动、本地原生模块和配置插件，自动包含 `payment` | 配置商户、回调和服务端验单，重新预构建、编译 |
| `--add iap` | 商店支付适配器和支付协调器 | 接入商店 SDK、商品和交易验证服务 |

生成应用中的 `src/shared/Payments.tsx` 在隐私同意后初始化驱动，释放服务时移除订阅。默认的 `getPaymentOptions` 返回 `undefined`，需要主动配置。下面的目录和驱动示例以完整模板为准。

## 1. 目录组织原则

```text
app.config.ts                            # 原生工程配置入口（挂载 Config Plugin）
package.json                             # 官方有成熟 RN 包的 SDK（Stripe / expo-iap / RevenueCat）
modules/                                 # 仅原生 SDK 的渠道（支付宝 / 微信 / 离线二级聚合 SDK）
├── payment-alipay/                      # Expo Module + Config Plugin（引官方 Pod / Maven）
└── payment-wechat/                      # Expo Module + Config Plugin（自动生成 WXPayEntryActivity）
src/core/capabilities/payment/drivers/   # 薄适配器：把外部 SDK 翻译成 CheckoutDriver / StoreBillingDriver
src/app/_layout.tsx (或 App 装配层)       # 在应用层为 createPaymentService 配置驱动
```

---

## 2. 按 SDK 来源分类接入

### A. H5 与浏览器收银台
- **无需新增原生代码**：直接注册内置 `createWebCheckoutDriver()`。
- 后端下发 `{ orderId, channelCode, driverId: 'web_checkout', payload: { checkoutUrl, returnUrlPrefix } }`。
- 如需升级为系统内嵌浏览器面板（iOS `ASWebAuthenticationSession` / Android Chrome Custom Tabs），可安装 `expo-web-browser` 并在 `createWebCheckoutDriver({ openUrl })` 中注入即可。

### B. 官方有成熟 RN 包的渠道（Stripe / Adyen / Apple IAP / Google Billing）
1. **银行卡 + Apple Pay + Google Pay + PayPal（出海）**：
   - 安装 `@stripe/stripe-react-native`（或 `@adyen/react-native`），在 `app.config.ts` 的 `plugins` 中添加官方 Config Plugin（配置 Apple Pay Merchant ID 等）。
   - 写一个薄 `CheckoutDriver` 适配器，在 `isAvailable()` 中检测设备是否支持 Apple Pay / Google Pay，在 `execute()` 中拉起 PaymentSheet 并返回 `DriverExecutionResult`。
2. **Apple IAP / Google Play Billing（订阅 + 一次性买断）**：
   - **自建后端路线（零 SaaS 抽成）**：安装 `expo-iap`，使用内置适配器 [`createExpoIapBillingDriver`](../src/core/capabilities/payment/drivers/expo-iap-driver.ts) 并配置 `ServerOrderVerifier.verifyStoreTransaction`。
   - **托管订阅路线（免自建收据服务器）**：安装 `react-native-purchases`（RevenueCat），使用内置适配器 [`createRevenueCatBillingDriver`](../src/core/capabilities/payment/drivers/revenuecat-driver.ts)。
   - **硬性约束**：`StoreBillingCoordinator` 仅在后端明确返回 `shouldFinishTransaction: true` 时调用 `finishTransaction`，严禁在客户端跳过验单直接核销；Apple 审核强制要求买断/订阅页面保留「恢复购买」按钮。

### C. 官方仅提供原生 SDK 的渠道（微信支付 / 支付宝 / 云闪付）
1. 使用 `npx create-expo-module --local` 在 `modules/payment-<vendor>/` 下建本地模块（纳入 git，不被 `expo prebuild --clean` 清除）。
2. 在 `ios/*.podspec` 和 `android/build.gradle` 中声明官方 CocoaPods / Maven 坐标（**严禁将闭源 `.aar` / `.xcframework` 打包发布至公共 npm**）。
3. 在 `modules/payment-<vendor>/app.plugin.js` 中编写 Expo Config Plugin 注入 `Info.plist` URL Schemes / Universal Links 与 `AndroidManifest.xml`；微信支付模块（[`modules/payment-wechat/app.plugin.js`](../modules/payment-wechat/app.plugin.js)）会自动按宿主包名生成 `<androidPackage>.wxapi.WXPayEntryActivity` 并处理 Apple Silicon 模拟器 Pod 架构兼容。
4. 不论后端是直连微信/支付宝，还是经由二级聚合平台（拉卡拉/通联/易宝等）在服务端换取原厂签名参数，客户端均复用同一个原厂 `CheckoutDriver`。

### D. 二级平台仅提供离线 `.aar` / `.xcframework`
- 同样建本地模块 `modules/payment-<vendor>/`，将离线包放入该模块私有的 `android/libs/` 与 `ios/Frameworks/` 目录，由模块自身的 `build.gradle` / `.podspec` 本地引用，绝不手改根目录生成后的 `android/` 与 `ios/`。

---

## 3. 安全与合规红线

1. **隐私门禁**　不要在用户同意前初始化支付 SDK。完整模板可使用 `paymentService.createDeferredInitializer()`，生成应用复用 `Payments.tsx` 的生命周期管理。
2. **绝不信任客户端回调**：前端回调仅触发后端 `verifyCheckoutOrder` / `verifyStoreTransaction`，发货与权益变更完全以服务端状态为准。
3. **PCI-DSS 合规**：禁止在自定义 React Native 表单中采集真实银行卡号或 CVV，银行卡输入必须走持牌网关原生控件或托管 H5 收银台。
4. **应用商店审核隔离**：虚拟商品与软件会员订阅在 iOS 必须仅通过后端渠道下发暴露 Apple IAP，未签约的第三方支付 SDK 不得编译进二进制包。
5. **敏感数据脱敏**：支付事件与日志严禁打印签名串、支付令牌与原始商店收据。

## 4. 微信回调与进程恢复

选装 `wechat-pay` 后重新预构建原生工程。Android 回调页在 SDK 缺失或拒绝处理时直接退出。带账号的派生应用会在隐私授权、驱动就绪和登录恢复后，按当前用户向服务端查单。切换账号或撤回授权后，迟到结果不能清除待查记录。无账号模式由业务取得可靠用户标识后调用 `checkout.recoverPendingSessions({ userId })`。验证时分别模拟活动销毁和宿主进程被回收，核对失败、待支付、已支付及重复回调，禁止仅凭客户端回调发放权益。

| 验证场景 | 预期结果 |
| --- | --- |
| Android 冷启动时 SDK 尚未就绪，或无法处理 Intent | 回调页退出，订单保留到服务端查单 |
| 驱动先就绪或登录先恢复 | 条件齐备后按当前用户查单，同一服务、用户和登录代次去重 |
| 查单途中切换账号或撤回授权 | 旧结果不触发恢复通知，不删除待查记录 |
| 服务器返回待支付或网络失败 | 保留记录，供后续恢复 |
| 已处理的回调再次到达 | 验证服务端按订单幂等发放权益 |

真机回归要确认原应用进程确实被系统回收。仅销毁 Activity 无法覆盖进程重建。
