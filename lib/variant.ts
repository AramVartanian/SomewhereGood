const MAX_VARIANT_LENGTH = 60;

type VariantEnv = Record<string, string | undefined>;

/**
 * Which product version served a request: the Git branch Vercel built
 * (main, version-a, version-b), APP_VARIANT when set, or "local".
 * Used to compare versions in /admin.
 */
export function appVariant(env: VariantEnv = process.env): string {
  const value = env.APP_VARIANT || env.VERCEL_GIT_COMMIT_REF || "local";
  return value.slice(0, MAX_VARIANT_LENGTH);
}
