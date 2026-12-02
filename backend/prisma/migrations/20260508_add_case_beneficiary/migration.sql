-- Bénéficiaire d'un cas de solidarité : le membre qui reçoit l'aide.
-- Il ne paie pas pour son propre cas (aucune contribution générée pour lui).

ALTER TABLE "SolidarityCase" ADD COLUMN IF NOT EXISTS "beneficiaryMemberId" TEXT;

ALTER TABLE "SolidarityCase" ADD CONSTRAINT "SolidarityCase_beneficiaryMemberId_fkey"
  FOREIGN KEY ("beneficiaryMemberId") REFERENCES "GroupMember"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX IF NOT EXISTS "SolidarityCase_beneficiaryMemberId_idx" ON "SolidarityCase"("beneficiaryMemberId");
