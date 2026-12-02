-- Fonds de solidarité au niveau du groupe : table SolidarityMovement.
-- Les crédits "automatiques" sont calculés à la volée (Group.solidarityPercent
-- × cotisations payées). On stocke ici uniquement les mouvements manuels.

CREATE TYPE "SolidarityMovementKind" AS ENUM ('CREDIT', 'DEBIT');

CREATE TABLE "SolidarityMovement" (
  "id"                TEXT NOT NULL,
  "groupId"           TEXT NOT NULL,
  "kind"              "SolidarityMovementKind" NOT NULL,
  "amount"            DECIMAL(14, 2) NOT NULL,
  "reason"            TEXT NOT NULL,
  "performedByUserId" TEXT NOT NULL,
  "memberId"          TEXT,
  "createdAt"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SolidarityMovement_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "SolidarityMovement" ADD CONSTRAINT "SolidarityMovement_groupId_fkey"
  FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SolidarityMovement" ADD CONSTRAINT "SolidarityMovement_performedByUserId_fkey"
  FOREIGN KEY ("performedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SolidarityMovement" ADD CONSTRAINT "SolidarityMovement_memberId_fkey"
  FOREIGN KEY ("memberId") REFERENCES "GroupMember"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "SolidarityMovement_groupId_createdAt_idx" ON "SolidarityMovement"("groupId", "createdAt");
