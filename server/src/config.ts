import 'dotenv/config';

function req(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return v;
}

export const config = {
  port: Number(process.env.PORT ?? 8080),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  databasePath: process.env.DATABASE_PATH ?? './data/hay.sqlite',
  backupDir: process.env.BACKUP_DIR ?? './backups',
  cookieSecure: (process.env.COOKIE_SECURE ?? 'true') !== 'false',
  reminderTimezone: process.env.REMINDER_TIMEZONE ?? 'Asia/Riyadh',

  auth: {
    username: req('AUTH_USERNAME', 'admin'),
    password: req('AUTH_PASSWORD', 'changeme'),
    sessionSecret: req('SESSION_SECRET', 'dev-insecure-secret-change-me'),
  },

  vapid: {
    publicKey: process.env.VAPID_PUBLIC_KEY ?? '',
    privateKey: process.env.VAPID_PRIVATE_KEY ?? '',
    subject: process.env.VAPID_SUBJECT ?? 'mailto:admin@example.com',
  },
};

export const pushEnabled = Boolean(config.vapid.publicKey && config.vapid.privateKey);
