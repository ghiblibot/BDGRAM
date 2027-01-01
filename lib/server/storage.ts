import "server-only";
import { S3Client, PutObjectCommand, HeadObjectCommand, GetObjectCommand, DeleteObjectCommand, PutBucketCorsCommand, CopyObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

function config() {
  const endpoint = process.env.AWS_ENDPOINT_URL_S3;
  const region = process.env.AWS_REGION;
  const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
  const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;
  const bucket = process.env.S3_BUCKET_NAME;
  if (!endpoint || !region || !accessKeyId || !secretAccessKey || !bucket) {
    throw new Error("Private media storage is not configured.");
  }
  return { endpoint, region, credentials: { accessKeyId, secretAccessKey }, bucket };
}

let cached: { client: S3Client; bucket: string } | undefined;
export function getStorage() {
  if (!cached) {
    const c = config();
    cached = { client: new S3Client({ endpoint: c.endpoint, region: c.region, credentials: c.credentials, forcePathStyle: true }), bucket: c.bucket };
  }
  return cached;
}

let corsReady: Promise<void> | undefined;
async function ensureBrowserCors() {
  if (!corsReady) {
    corsReady = (async () => {
      const { client, bucket } = getStorage();
      const origin = process.env.APP_URL;
      if (!origin) throw new Error("APP_URL is not configured.");
      await client.send(new PutBucketCorsCommand({
        Bucket: bucket,
        CORSConfiguration: {
          CORSRules: [{
            AllowedOrigins: [new URL(origin).origin],
            AllowedMethods: ["GET", "PUT", "HEAD", "DELETE"],
            AllowedHeaders: ["*"],
            ExposeHeaders: ["ETag"],
            MaxAgeSeconds: 3000,
          }],
        },
      }));
    })().catch(error => { corsReady = undefined; throw error; });
  }
  await corsReady;
}

export async function createUploadUrl(key: string, contentType: string, contentLength: number) {
  await ensureBrowserCors();
  const { client, bucket } = getStorage();
  const command = new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: contentType, ContentLength: contentLength });
  return getSignedUrl(client, command, { expiresIn: 300 });
}

export async function inspectStoredObject(key: string) {
  const { client, bucket } = getStorage();
  return client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
}

export async function readObjectPrefix(key: string) {
  const { client, bucket } = getStorage();
  const result = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key, Range: "bytes=0-31" }));
  if (!result.Body) return new Uint8Array();
  return result.Body.transformToByteArray();
}

export async function createDownloadUrl(key: string) {
  const { client, bucket } = getStorage();
  return getSignedUrl(client, new GetObjectCommand({ Bucket: bucket, Key: key }), { expiresIn: 120 });
}

export async function promoteStoredObject(sourceKey: string, destinationKey: string) {
  const { client, bucket } = getStorage();
  const copySource = `${bucket}/${sourceKey.split("/").map(encodeURIComponent).join("/")}`;
  await client.send(new CopyObjectCommand({ Bucket: bucket, Key: destinationKey, CopySource: copySource }));
}

export async function removeStoredObject(key: string) {
  const { client, bucket } = getStorage();
  await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}
