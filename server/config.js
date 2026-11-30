const DEFAULT_HASH =
  'scrypt$16384$8$1$ELG21oFp11H632AkzNLfFw==$Z/UqBY0Df9gJzvjMmYvVEbPP6q8ZbMHaRm6ijufQm4i8oDuG60mzjwEoBJfqh9aXkgDf/th+OAAePenDLQtpEw==';

/**
 * Lê as variáveis de ambiente e retorna a configuração do servidor.
 */
export function getConfig(env = process.env) {
  const appMode =
    env.APP_MODE === 'test' || (env.APP_MODE !== 'production' && env.VERCEL_ENV === 'preview')
      ? 'test'
      : 'production';

  return {
    username: env.AUTH_USERNAME || 'ZappaRicetto',
    passwordHash: env.AUTH_PASSWORD_HASH || DEFAULT_HASH,
    sessionSecret: env.SESSION_SECRET,
    databaseUrl: env.POSTGRES_URL || env.DATABASE_URL || '',
    isProduction: Boolean(env.VERCEL) || env.NODE_ENV === 'production',
    appMode,
    sessionTtlMs: 8 * 60 * 60 * 1000
  };
}
