import { Storage } from '@google-cloud/storage';
import { randomUUID } from 'node:crypto';
import { StorageDriver } from './storage-driver.interface';

/**
 * Stockage sur Google Cloud Storage (ou Firebase Storage, qui est le même
 * service) — nécessaire sur Cloud Run, dont le système de fichiers est
 * éphémère. Les fichiers ne sont pas rendus publics : ils ne sont relus qu'au
 * travers de l'API (`read`), jamais par URL directe du bucket.
 */
export class GcsStorageDriver implements StorageDriver {
  private readonly storage = new Storage();
  private readonly bucketName = process.env.STORAGE_GCS_BUCKET;

  constructor() {
    if (!this.bucketName) {
      throw new Error('STORAGE_GCS_BUCKET doit être défini quand STORAGE_DRIVER=gcs');
    }
  }

  private get bucket() {
    return this.storage.bucket(this.bucketName!);
  }

  async save(category: string, filename: string, buffer: Buffer): Promise<string> {
    const safeName = filename.replace(/[^a-zA-Z0-9_.-]/g, '_');
    const storedName = `${Date.now()}-${randomUUID()}-${safeName}`;
    const objectPath = `${category}/${storedName}`;
    await this.bucket.file(objectPath).save(buffer, { resumable: false });
    return `/files/${objectPath}`;
  }

  async read(relativeUrl: string): Promise<Buffer> {
    const objectPath = relativeUrl.replace(/^\/files\//, '');
    const [buffer] = await this.bucket.file(objectPath).download();
    return buffer;
  }
}
