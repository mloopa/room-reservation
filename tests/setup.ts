process.env.PGLITE_DIR = "memory";
delete process.env.DATABASE_URL;
process.env.APP_BASE_URL = "http://127.0.0.1:3847";
delete process.env.SMTP_HOST;
delete process.env.ADMIN_NOTIFY_EMAIL;
delete process.env.ADMIN_PASSWORD;
