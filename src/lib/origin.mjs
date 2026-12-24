/** @param {Record<string, string | undefined>} env */
export function appOrigin(env) {
  if (env.BETTER_AUTH_URL) return env.BETTER_AUTH_URL;
  if (env.VERCEL_ENV === "production" && env.VERCEL_PROJECT_PRODUCTION_URL)
    return "https://" + env.VERCEL_PROJECT_PRODUCTION_URL;
  return undefined;
}
