import * as Minio from "minio";

const getMinioClient = () => {
  return new Minio.Client({
    endPoint:
      process.env.MINIO_ENDPOINT ||
      process.env.SERVER_LAN_IP ||
      "127.0.0.1",
    port: process.env.MINIO_PORT ? parseInt(process.env.MINIO_PORT, 10) : 9000,
    useSSL: process.env.MINIO_USE_SSL === "true",
    accessKey:
      process.env.MINIO_ACCESS_KEY ||
      process.env.MINIO_ROOT_USER ||
      "",
    secretKey:
      process.env.MINIO_SECRET_KEY ||
      process.env.MINIO_ROOT_PASSWORD ||
      "",
  });
};

export const minioClient = getMinioClient();

const ensuredBuckets = new Set<string>();

export async function ensureBucketExists(bucketName: string): Promise<void> {
  if (ensuredBuckets.has(bucketName)) return;
  const exists = await minioClient.bucketExists(bucketName);
  if (!exists) {
    await minioClient.makeBucket(bucketName, process.env.MINIO_REGION || "us-east-1");
  }
  ensuredBuckets.add(bucketName);
}

/**
 * Mengunggah file buffer ke MinIO dan mengembalikan proxy path.
 *
 * @param buffer Buffer dari file yang diupload
 * @param originalFilename Nama asli file
 * @param mimeType Mime type file (contoh: image/jpeg)
 * @param folder Nama folder di bucket (contoh: "products" atau "payments")
 * @returns Proxy URL (misalnya /api/files?path=...)
 */
export async function uploadFileToMinio(
  buffer: Buffer,
  originalFilename: string,
  mimeType: string,
  folder: string = "uploads",
  tenantId?: string | null
): Promise<{ url: string; minioPath: string }> {
  const bucketName = process.env.MINIO_BUCKET_NAME || "pos-bucket";

  await ensureBucketExists(bucketName);

  const ext = originalFilename.includes(".")
    ? originalFilename.split(".").pop()
    : "bin";
  const timestamp = new Date().getTime();
  const randomStr = Math.random().toString(36).substring(2, 8);

  const baseFolder = tenantId ? `${tenantId}/${folder}` : `system/${folder}`;
  const newFilename = `${baseFolder}/${timestamp}-${randomStr}.${ext}`;

  await minioClient.putObject(bucketName, newFilename, buffer, buffer.length, {
    "Content-Type": mimeType,
  });

  return {
    url: `/api/files?path=${encodeURIComponent(newFilename)}`,
    minioPath: newFilename,
  };
}

/**
 * Membuat presigned URL (berlaku sementara) untuk file di MinIO.
 *
 * @param objectName Nama objek di MinIO (contoh: "uploads/123-abc.jpg")
 * @param expiry Waktu kedaluwarsa dalam detik (default 1 jam)
 * @returns Presigned URL string
 */
export async function getSignedUrlForFile(
  objectName: string,
  expiry: number = 3600
): Promise<string> {
  const bucketName = process.env.MINIO_BUCKET_NAME || "pos-bucket";
  await ensureBucketExists(bucketName);
  return await minioClient.presignedGetObject(bucketName, objectName, expiry);
}
