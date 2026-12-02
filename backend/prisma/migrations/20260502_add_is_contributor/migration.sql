-- Ajout du flag isContributor sur GroupMember.
-- True par défaut (pas de changement de comportement pour les membres existants).
ALTER TABLE "GroupMember" ADD COLUMN IF NOT EXISTS "isContributor" BOOLEAN NOT NULL DEFAULT true;
