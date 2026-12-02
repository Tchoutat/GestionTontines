-- Compte de pénalité au niveau du groupe : table PenaltyMovement.
-- Les crédits "automatiques" (issus de Contribution.penaltyApplied) sont calculés
-- à la volée, donc on ne stocke ici que les mouvements manuels saisis par l'organisateur.

CREATE TYPE "PenaltyMovementKind" AS ENUM ('CREDIT', 'DEBIT');

CREATE TABLE "PenaltyMovement" (
  "id"                TEXT NOT NULL,
  "groupId"           TEXT NOT NULL,
  "kind"              "PenaltyMovementKind" NOT NULL,
  "amount"            DECIMAL(14, 2) NOT NULL,
  "reason"            TEXT NOT NULL,
  "performedByUserId" TEXT NOT NULL,
  "memberId"          TEXT,
  "createdAt"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PenaltyMovement_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "PenaltyMovement" ADD CONSTRAINT "PenaltyMovement_groupId_fkey"
  FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PenaltyMovement" ADD CONSTRAINT "PenaltyMovement_performedByUserId_fkey"
  FOREIGN KEY ("performedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PenaltyMovement" ADD CONSTRAINT "PenaltyMovement_memberId_fkey"
  FOREIGN KEY ("memberId") REFERENCES "GroupMember"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "PenaltyMovement_groupId_createdAt_idx" ON "PenaltyMovement"("groupId", "createdAt");
