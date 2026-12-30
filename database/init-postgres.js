/**
 * Initialize PostgreSQL schema and MinIO bucket for Bro-POS.
 * Run: node database/init-postgres.js
 */
const fs = require("fs");
const path = require("path");
const { Pool } = require("pg");
const Minio = require("minio");

async function main() {
  const pool = new Pool(
    process.env.DATABASE_URL
      ? { connectionString: process.env.DATABASE_URL }
      : {
          host: process.env.POSTGRES_HOST || process.env.SERVER_LAN_IP || "127.0.0.1",
          port: Number(process.env.POSTGRES_PORT || 5432),
          user: process.env.POSTGRES_USER || "fadb",
          password: process.env.POSTGRES_PASSWORD || "",
          database: process.env.POSTGRES_DB || "fadb",
        }
  );

  try {
    const schemaPath = path.join(__dirname, "schema.postgres.sql");
    const sql = fs.readFileSync(schemaPath, "utf8");
    console.log("Applying PostgreSQL schema...");
    await pool.query(sql);
    console.log("PostgreSQL schema applied successfully.");
  } finally {
    await pool.end();
  }

  const minioEndPoint = process.env.MINIO_ENDPOINT || process.env.SERVER_LAN_IP || "127.0.0.1";
  const minioPort = Number(process.env.MINIO_PORT || 9000);
  const bucketName = process.env.MINIO_BUCKET_NAME || "pos-bucket";

  const minioClient = new Minio.Client({
    endPoint: minioEndPoint,
    port: minioPort,
    useSSL: process.env.MINIO_USE_SSL === "true",
    accessKey: process.env.MINIO_ACCESS_KEY || process.env.MINIO_ROOT_USER || "",
    secretKey: process.env.MINIO_SECRET_KEY || process.env.MINIO_ROOT_PASSWORD || "",
  });

  const exists = await minioClient.bucketExists(bucketName);
  if (!exists) {
    await minioClient.makeBucket(bucketName, process.env.MINIO_REGION || "us-east-1");
    console.log(`MinIO bucket '${bucketName}' created.`);
  } else {
    console.log(`MinIO bucket '${bucketName}' already exists.`);
  }
}

main().catch((err) => {
  console.error("Initialization failed:", err);
  process.exit(1);
});
