/**
 * Initialize PostgreSQL database, schema, and MinIO bucket for Bro-POS (Homelab).
 * Run: node database/init-postgres.js
 */
const fs = require("fs");
const path = require("path");
const { Pool } = require("pg");
const Minio = require("minio");

function loadDotEnv() {
  const envPath = path.join(__dirname, "..", ".env");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

function assertSafeDbName(name) {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]{0,62}$/.test(name)) {
    throw new Error(`Invalid PostgreSQL database identifier: ${name}`);
  }
}

async function ensureDatabaseExists(baseConfig, targetDb) {
  assertSafeDbName(targetDb);
  const adminPool = new Pool({
    ...baseConfig,
    database: "postgres",
    max: 2,
    connectionTimeoutMillis: 5000,
  });

  try {
    const res = await adminPool.query(
      "SELECT 1 FROM pg_database WHERE datname = $1",
      [targetDb],
    );
    if (res.rowCount === 0) {
      await adminPool.query(`CREATE DATABASE "${targetDb}" OWNER "${baseConfig.user}"`);
      console.log(`PostgreSQL database '${targetDb}' created.`);
    } else {
      console.log(`PostgreSQL database '${targetDb}' already exists.`);
    }
  } finally {
    await adminPool.end();
  }
}

async function main() {
  loadDotEnv();

  const ssl =
    process.env.POSTGRES_SSL === "true"
      ? { rejectUnauthorized: false }
      : false;

  let pool;
  if (process.env.DATABASE_URL) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl,
      max: 2,
    });
  } else {
    const targetDb = process.env.POSTGRES_DB || process.env.PGDATABASE || "bro_pos";
    const baseConfig = {
      host: process.env.POSTGRES_HOST || process.env.PGHOST || process.env.SERVER_LAN_IP || "127.0.0.1",
      port: Number(process.env.POSTGRES_PORT || process.env.PGPORT || 5432),
      user: process.env.POSTGRES_USER || process.env.PGUSER || "fadb",
      password: process.env.POSTGRES_PASSWORD || process.env.PGPASSWORD || "",
      ssl,
    };

    await ensureDatabaseExists(baseConfig, targetDb);

    pool = new Pool({
      ...baseConfig,
      database: targetDb,
      max: 2,
    });
  }

  try {
    const schemaPath = path.join(__dirname, "schema.postgres.sql");
    const sql = fs.readFileSync(schemaPath, "utf8");
    console.log("Applying PostgreSQL schema...");
    await pool.query(sql);
    console.log("PostgreSQL schema applied successfully.");
  } finally {
    await pool.end();
  }

  const minioEndPoint =
    process.env.MINIO_ENDPOINT || process.env.SERVER_LAN_IP || "127.0.0.1";
  const minioPort = Number(process.env.MINIO_PORT || 9000);
  const bucketName = process.env.MINIO_BUCKET_NAME || "pos-bucket";

  const minioClient = new Minio.Client({
    endPoint: minioEndPoint,
    port: minioPort,
    useSSL: process.env.MINIO_USE_SSL === "true",
    accessKey: process.env.MINIO_ACCESS_KEY || process.env.MINIO_ROOT_USER || "",
    secretKey:
      process.env.MINIO_SECRET_KEY || process.env.MINIO_ROOT_PASSWORD || "",
  });

  const exists = await minioClient.bucketExists(bucketName);
  if (!exists) {
    await minioClient.makeBucket(
      bucketName,
      process.env.MINIO_REGION || "us-east-1",
    );
    console.log(`MinIO bucket '${bucketName}' created.`);
  } else {
    console.log(`MinIO bucket '${bucketName}' already exists.`);
  }
}

main().catch((err) => {
  console.error("Initialization failed:", err);
  process.exit(1);
});
