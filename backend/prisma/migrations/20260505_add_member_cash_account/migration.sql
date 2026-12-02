-- Fond de caisse individuel par membre + minimum requis par le groupe.

ALTER TABLE "Group" ADD COLUMN IF NOT EXISTS "cashAccountMinimum" DECIMAL(14, 2);

CREATE TYPE "CashAccountMovementKind" AS ENUM ('CREDIT', 'DEBIT');

CREATE TABLE "MemberCashMovement" (
  "id"                TEXT NOT NULL,
  "groupId"           TEXT NOT NULL,
  "memberId"          TEXT NOT NULL,
  "kind"              "CashAccountMovementKind" NOT NULL,
  "amount"            DECIMAL(14, 2) NOT NULL,
  "reason"            TEXT NOT NULL,
  "performedByUserId" TEXT NOT NULL,
  "createdAt"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MemberCashMovement_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "MemberCashMovement" ADD CONSTRAINT "MemberCashMovement_groupId_fkey"
  FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "MemberCashMovement" ADD CONSTRAINT "MemberCashMovement_memberId_fkey"
  FOREIGN KEY ("memberId") REFERENCES "GroupMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "MemberCashMovement" ADD CONSTRAINT "MemberCashMovement_performedByUserId_fkey"
  FOREIGN KEY ("performedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "MemberCashMovement_groupId_createdAt_idx" ON "MemberCashMovement"("groupId", "createdAt");
CREATE INDEX "MemberCashMovement_memberId_createdAt_idx" ON "MemberCashMovement"("memberId", "createdAt");
