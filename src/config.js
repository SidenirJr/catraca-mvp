export function loadConfig(env = process.env) {
  return {
    port: Number(env.PORT || 3000),
    dbPath: env.DB_PATH || './data/catraca.db',
    partnerApiKey: env.PARTNER_API_KEY || 'catraca-parceiro-dev-key',
    gatewayDelayScale: Number(env.GATEWAY_DELAY_SCALE || 1),
  };
}
