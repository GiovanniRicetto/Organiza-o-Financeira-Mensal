/**
 * Lê as variáveis de ambiente e retorna a configuração do servidor.
 * Nenhuma credencial ou segredo é embutido (hardcoded) no código-fonte.
 */
export function getConfig(env = process.env) {
  const appMode =
    env.APP_MODE === 'test' || (env.APP_MODE !== 'production' && env.VERCEL_ENV === 'preview')
      ? 'test'
      : 'production';

  return {
    username: env.AUTH_USERNAME || '',
    passwordHash: env.AUTH_PASSWORD_HASH || '',
    sessionSecret: env.SESSION_SECRET || '',
    databaseUrl: env.POSTGRES_URL || env.DATABASE_URL || '',
    isProduction: Boolean(env.VERCEL) || env.NODE_ENV === 'production',
    appMode,
    sessionTtlMs: 8 * 60 * 60 * 1000
  };
}
