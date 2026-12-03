import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { randomUUID } from 'node:crypto';
import { StorageDriver } from './storage-driver.interface';

/**
 * Stockage sur disque local. Ne convient qu'au développement ou à un hébergement
 * à disque persistant : le système de fichiers de Cloud Run est éphémère et
 * propre à chaque instance, les fichiers écrits ici n'y survivent pas.
 */
export class LocalStorageDriver implements StorageDriver {
  private readonly basePath = process.env.STORAGE_LOCAL_PATH ?? './storage';

  async save(category: string, filename: string, buffer: Buffer): Promise<string> {
    const safeName = filename.replace(/[^a-zA-Z0-9_.-]/g, '_');
    const dir = path.join(this.basePath, category);
    await fs.mkdir(dir, { recursive: true });
    const storedName = `${Date.now()}-${randomUUID()}-${safeName}`;
    const filePath = path.join(dir, storedName);
    await fs.writeFile(filePath, buffer);
    return `/files/${category}/${storedName}`;
  }

  async read(relativeUrl: string): Promise<Buffer> {
    const clean = relativeUrl.replace(/^\/files\//, '');
    return fs.readFile(path.join(this.basePath, clean));
  }
}
