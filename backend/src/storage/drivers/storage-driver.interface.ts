export interface StorageDriver {
  /** Enregistre un fichier et renvoie l'URL relative à utiliser pour le relire. */
  save(category: string, filename: string, buffer: Buffer): Promise<string>;
  /** Relit un fichier à partir de l'URL relative renvoyée par `save`. */
  read(relativeUrl: string): Promise<Buffer>;
}
