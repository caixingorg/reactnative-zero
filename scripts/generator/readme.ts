import type { GenerationInput } from './plan';
export function readme(input: GenerationInput, ids: string[], version: string) {
  return [
    '# ' + input.identity.slug,
    '',
    '来源版本 ' + version + ' · ' + input.preset + ' · ' + ids.join(', '),
    '',
    '使用 Node 22.13+（22.x）、24.3+（24.x）或 26.x 和 pnpm 9.15.9。执行 pnpm install --frozen-lockfile，然后运行 pnpm ios 或 pnpm android。已有开发客户端可运行 pnpm start。',
    '',
    '可替换的体验馆位于 src/features/home/screens/HomeScreen.tsx，演示面板在同目录 Panels.tsx，插画在 assets/coast.jpg。替换首页后可移除面板、edition.ts 与插画，并同步更新 tests/home.test.tsx。通过 src/app 增加路由。修改 app.identity.ts 更换品牌、主题和隐私版本。新增原生模块后需重新生成原生工程。',
    '',
    '在 config/env 中为 development、staging 和 production 填写公开 API、隐私与用户协议地址。请勿写入密钥。生产环境要求真实 HTTPS 地址和独立签名。',
    '',
    ...(ids.includes('account')
      ? [
          '账号接口使用 POST /auth/login、/auth/register、/auth/logout 和 /auth/refresh。请先替换示例域名，对照 src/features/auth 与 src/core/network 中的响应校验接入后端。',
          '',
        ]
      : []),
    ...(ids.includes('account') && ids.includes('media')
      ? ['注册页和个人页的头像仅供本地预览，不会上传或保存。', '']
      : []),
    '本地检查依次执行 pnpm typecheck、pnpm lint、pnpm test:coverage --runInBand。使用 pnpm prebuild:staging 或 pnpm prebuild:prod 生成原生工程。升级时在副本中比较内核和配置，保留业务修改。',
    '',
  ].join('\n');
}
