import { Injectable } from '@nestjs/common';
import { StorageDriver } from './drivers/storage-driver.interface';
import { LocalStorageDriver } from './drivers/local-storage.driver';
import { GcsStorageDriver } from './drivers/gcs-storage.driver';

@Injectable()
export class StorageService implements StorageDriver {
  private readonly driver: StorageDriver =
    process.env.STORAGE_DRIVER === 'gcs' ? new GcsStorageDriver() : new LocalStorageDriver();

  save(category: string, filename: string, buffer: Buffer): Promise<string> {
    return this.driver.save(category, filename, buffer);
  }

  read(relativeUrl: string): Promise<Buffer> {
    return this.driver.read(relativeUrl);
  }
}
