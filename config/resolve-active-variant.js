// Release 与 production 变体分开，允许 staging Release 联调。
function resolveActiveVariant(env) {
  const variant = env.APP_VARIANT;
  const release =
    env.NODE_ENV === 'production' || env.CONFIGURATION === 'Release' || env.CI_RELEASE === 'true';
  if (variant === undefined && !release) return 'development';
  if (!['development', 'staging', 'production'].includes(variant)) {
    throw new Error(
      'APP_VARIANT must be development, staging or production. Set it explicitly for Release builds.',
    );
  }
  return variant;
}
module.exports = { resolveActiveVariant };
