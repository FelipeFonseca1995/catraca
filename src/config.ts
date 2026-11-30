export interface AppConfig {
  port: number;
  databaseUrl: string;
  sessionSecret: string;
  partnerApiKey: string;
  gatewayDelayScale: number;
}

export function loadConfig(): AppConfig {
  const scaleRaw = Number(process.env.GATEWAY_DELAY_SCALE ?? '1');
  return {
    port: Number(process.env.PORT ?? '3000'),
    databaseUrl:
      process.env.DATABASE_URL ??
      'postgres://catraca:catraca@localhost:5432/catraca',
    sessionSecret: process.env.SESSION_SECRET ?? 'catraca-session-secret-dev',
    partnerApiKey: process.env.PARTNER_API_KEY ?? 'catraca-partner-dev-key-2026',
    gatewayDelayScale: Number.isFinite(scaleRaw) && scaleRaw > 0 ? scaleRaw : 1,
  };
}
