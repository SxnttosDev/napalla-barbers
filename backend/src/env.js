require('dotenv').config();
const { z } = require('zod');

const parsed = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().default(3000),
  JWT_SECRET: z.string().min(32),
  ADMIN_USER: z.string().min(3),
  ADMIN_PASSWORD: z.string().min(10).max(72),
  CORS_ORIGINS: z.string().default('http://localhost:3000'),
  DB_PATH: z.string().default('./data/napalla.db'),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
}).safeParse(process.env);

if (!parsed.success) {
  console.error('Variáveis de ambiente inválidas:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}
const env = parsed.data;
env.origins = env.CORS_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean);
module.exports = env;
