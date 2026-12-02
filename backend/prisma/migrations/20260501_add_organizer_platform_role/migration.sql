-- Ajout de la valeur ORGANIZER à l'enum PlatformRole.
-- ALTER TYPE ... ADD VALUE ne peut pas être exécuté dans une transaction.
ALTER TYPE "PlatformRole" ADD VALUE IF NOT EXISTS 'ORGANIZER';
