# 发布手册

[中文首页](../README.md) · [Release checklist in English](./GUIDE.en.md#release-checklist) · [构建变体](./GUIDE.md#环境与构建)

本手册适用于完整模板的 [release.yml](../.github/workflows/release.yml) 和 [Fastfile](../fastlane/Fastfile)。生成应用的 `delivery` 选项提供独立的校验工作流和 Fastlane 预览，正式分发需要另行配置。

| 操作 | 触发结果 |
| --- | --- |
| 提交 PR | 运行质量检查与派生应用验证。改动 `modules/**` 等[原生构建相关路径](../.github/workflows/android-native-build.yml)也会编译 staging Debug |
| 合并到 `main` | 重新运行主分支质量检查。合并本身不会分发安装包 |
| 推送 `v*` 标签 | 触发发布工作流和 Maestro 测试。先完成下面的发布环境和标签保护设置 |

手动执行 [iOS Maestro](../.github/workflows/e2e-maestro.yml) 时，默认执行 `.maestro/smoke.yaml`。指定子流请使用 Git 已跟踪的 `.maestro/flows/*.yaml` 普通文件路径。

## 一、发版流程

通过 Xcode 或 Gradle 直接打 Release 包时，在 Scheme 的归档构建设置或 Gradle 进程环境中显式提供与预构建一致的 `APP_VARIANT`。例如使用 `APP_VARIANT=staging pnpm exec expo prebuild` 生成的工程，执行 `(cd android && APP_VARIANT=staging ./gradlew assembleRelease)`。缺失或不一致将中止构建。已有工程需重新 prebuild 才能应用原生检查。Fastlane 已在整个构建期间传递变体。

1. 在 PR 里把 `package.json` 的 `version` 改成目标版本，squash 合并到 `main`。
2. 在 `main` 的合并提交上选择对应的标签并推送。
   - `vX.Y.Z` 发 **production**。
   - `vX.Y.Z-rc.N`（N 为 1 到 98）发 **staging**。
3. workflow 依次执行：`guard`（标签格式、与 `package.json` 一致、提交属于 `main`、生成发布说明）→ `gate`（与 PR 相同的质量闸门）→ `android` 与 `ios` 出包并分发。
4. `android` 与 `ios` 绑定 GitHub Environment `release`，是否等待审批取决于环境的保护设置。首次发版前请核实已设置必需审核人。闸门失败时不会出包。
5. 标签必须与 `package.json` 的版本一致，否则 `guard` 直接失败。手动触发只能从 `main` 发起，并填写已存在的标签。

版本码和 iOS build number 都由标签推导（主版本不得超过 20，否则超出 Android 版本码上限）：`((主 × 1000 + 次) × 1000 + 修订) × 100 + 槽位`，正式版槽位为 99，rc 槽位为 N。因此 rc 永远小于同版本的正式版，也不依赖 CI 运行序号或提交数。

发布说明由 `<上一个 v* 标签>..<本标签>` 之间（正式版的起点是上一个正式版，rc 不算；rc 版本以上一个标签为起点）的 Conventional Commits 主题行生成（`pnpm changelog`），写入分发通知的「更新说明」。本地预览：`pnpm changelog`，或 `DISTRIBUTE_RELEASE_NOTES_FILE=dist/release-notes.md pnpm distribute:dry-run`。

### 本地打包与分发预览

在模板根目录运行 `bundle install`，通过 `bundle exec fastlane lanes` 查看任务。原生打包会执行 `prebuild --clean`，先把手工原生改动转入配置插件。以下命令按需单独执行。

```sh
bundle exec fastlane android build_channel variant:staging channel:huawei
bundle exec fastlane android build_domestic_matrix variant:staging channels:"official,huawei,xiaomi"
bundle exec fastlane ios build_archive variant:staging export_method:ad-hoc
```

产物分别写入 `dist/android/` 与 `dist/ios/`。Android 本地生产签名需要 `ANDROID_KEYSTORE_PATH` 指向仓库外的 keystore，并配置下表中的口令和别名。iOS 需要对应团队和描述文件。证书及凭证均通过受控环境注入。

使用以下命令预览分发通知。`--dry-run` 不上传产物，也不发送群消息。正式分发前核对环境、渠道、产物和接收对象。

```sh
pnpm distribute:dry-run --platform android --variant staging --channel huawei --webhook-type feishu
```

## 二、必须先完成的仓库设置

这些设置在 GitHub 上，由仓库管理员操作，代码无法替代。

- **Fork PR 的 workflow 审批**：Settings → Actions → General → Fork pull request workflows，选择 **Require approval for all outside collaborators**。这是注册自建 Mac runner 之前的硬性前提。公开仓库里，fork 的 PR 可以修改任何 workflow 的 `runs-on` 并指向自建 runner，不限于发布 workflow。
- **标签保护**：Settings → Rules → Rulesets，新增针对 `v*` 标签的规则，限制创建、更新与删除，只允许管理员。
- **Environment `release`**：必须在第一次打标签**之前**创建，并配置必需审核人；GitHub 在 workflow 首次引用时会自动创建同名环境，但自动创建的环境没有任何保护规则。并把可部署的分支与标签限制为 `v*` 标签，密钥只放在这里，不放仓库级 secret。构建 job 按 `guard` 校验通过的提交 SHA 检出，审核等待期间标签被移动也不会影响出包内容。
- 不要使用 `pull_request_target`，测试会检查这一点。

## 三、Secrets 与变量（Environment `release`）

| 名称 | 类型 | 说明 |
| :-- | :-- | :-- |
| `ANDROID_KEYSTORE_BASE64` | secret | release keystore 的 base64 |
| `ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD` | secret | 对应 README 中的签名变量 |
| `PGYER_API_KEY` | secret | 蒲公英上传 |
| `DISTRIBUTE_WEBHOOK_URL` | secret | 群机器人地址 |
| `DISTRIBUTE_WEBHOOK_TYPE` | variable | 群机器人类型 |
| `IOS_TEAM_ID`、`IOS_PROVISIONING_PROFILE` | variable | iOS 手动签名 |
| `MATCH_GIT_URL`、`MATCH_PASSWORD` | secret | 使用 fastlane match 时设置 |
| `IOS_RELEASE_ENABLED` | variable | 设为 `true` 才会运行 iOS job |

production 缺少 Android 签名变量时，release 打包会失败，不会回退成 debug 签名。

## 四、iOS 自建 Mac

- 注册 runner 之前先完成第二节的设置，runner 标签为 `self-hosted`、`macOS`、`ios-release`。
- 在 runner 注册完成之前，不要把 `IOS_RELEASE_ENABLED` 设为 `true`，否则 job 会一直排队。
- 无人值守需要提前解锁登录钥匙串，并让证书与描述文件可用。常驻 runner 加上长期解锁的钥匙串会放大意外风险，建议使用只允许 `release.yml` 的 runner 组，或者临时（ephemeral）runner。
- 这台 Mac 需要预装 Ruby（建议 3.3）与 Bundler，job 会执行 `bundle install` 安装 fastlane。
- 首次使用前，先用 `ad-hoc` 在这台 Mac 上手动跑通一次归档导出，目前还没有用真实证书验证过。

## 五、密钥备份

- production keystore **丢失即无法更新已上架的应用**，也无法找回。生成后立即做两份离线加密备份，存放在不同的物理位置，并记录别名与口令的保管人。
- 备份内容：keystore 文件、别名、两个口令。口令与 keystore 分开保管。
- 每次换保管人或换机器，核对一次备份可用：用备份的 keystore 签一个测试包，比对证书指纹。
- iOS 证书与描述文件由 match 仓库管理，备份 match 仓库与 `MATCH_PASSWORD`。

## 六、灰度与回滚

- 灰度：先发 `-rc.N`（staging）给测试，确认后再打正式标签。首次发布应先用 rc 标签验证从签名到内部分发的完整流程。
- 回滚：目前没有热更新（OTA 暂缓），回滚的做法是**用修复后的代码重新发一个更高的版本，同时在分发平台下架有问题的旧包**。不要重打或移动已有标签。
- 紧急回退：**重新分发上一个可用的构建**——在蒲公英或应用商店里把上一个正常版本重新上架，同时下架有问题的包。上一个构建的安装包要在发版时保留（流水线产物或蒲公英历史版本）。
- 强制升级与 kill switch：模板提供客户端契约 `src/core/version-policy/`（服务端接口由各应用自己实现），并已内建至 `createAppRuntime` 与 `AppRuntimeProvider`。应用在 `createAppRuntime({ versionPolicy: { adapter, fallbackUpdateUrl } })` 中注入 `VersionPolicyAdapter` 后，会在隐私门禁放行后的第二阶段自动触发版本检查，低于服务端下发的最低版本时由内置的 `ForceUpdateGate` 自动拦截到阻断升级页；网络失败时正常启动；kill switch 默认全部关闭。隐私同意之前默认不发任何请求（需要在同意前检查时设置 `allowBeforeConsent: true`，并接受 IP 等传输层信息会暴露）；同意之后也只有应用显式提供标识符来源才会附带标识符。一旦确认低于最低版本，本次会话内不会被后续响应解除；服务端没有下发可用链接时可用 `fallbackUpdateUrl` 兜底，两者都没有则不阻断。更新链接支持 `https://`、`market://`、`itms-apps://`。

## 七、故障处理

| 现象 | 处理 |
| :-- | :-- |
| `guard` 提示标签与 `package.json` 不一致 | 先合并版本号修改，再从新的 `main` 提交打标签 |
| `guard` 提示标签不在 `main` 上 | 标签打在了分支提交上，删除标签后在 `main` 上重打 |
| Android 报 production release signing 缺少变量 | 在 Environment `release` 补齐第三节的变量，重新运行 |
| iOS job 一直排队 | runner 未注册或离线；未准备好时把 `IOS_RELEASE_ENABLED` 置为空 |
| 从海外 runner 上传蒲公英很慢或失败 | 目前没有验证过海外 runner 上传蒲公英的速度，首次发版前先做一次真实上传验证 |
