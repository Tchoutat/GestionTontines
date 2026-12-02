-- Cas de solidarité : événement ponctuel pour lequel chaque membre doit cotiser
-- un montant fixé par l'organisateur, avec une échéance et une règle de pénalité.

CREATE TYPE "SolidarityCaseStatus" AS ENUM ('OPEN', 'CLOSED');
CREATE TYPE "SolidarityCaseContribStatus" AS ENUM ('PENDING', 'PARTIAL', 'PAID', 'LATE');

CREATE TABLE "SolidarityCase" (
  "id"               TEXT NOT NULL,
  "groupId"          TEXT NOT NULL,
  "title"            TEXT NOT NULL,
  "description"      TEXT,
  "amountPerMember"  DECIMAL(14, 2) NOT NULL,
  "dueDate"          TIMESTAMP(3) NOT NULL,
  "penaltyRule"      JSONB,
  "status"           "SolidarityCaseStatus" NOT NULL DEFAULT 'OPEN',
  "createdByUserId"  TEXT NOT NULL,
  "createdAt"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"        TIMESTAMP(3) NOT NULL,
  "closedAt"         TIMESTAMP(3),
  CONSTRAINT "SolidarityCase_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "SolidarityCase" ADD CONSTRAINT "SolidarityCase_groupId_fkey"
  FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SolidarityCase" ADD CONSTRAINT "SolidarityCase_createdByUserId_fkey"
  FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "SolidarityCase_groupId_status_idx" ON "SolidarityCase"("groupId", "status");

CREATE TABLE "SolidarityCaseContribution" (
  "id"             TEXT NOT NULL,
  "caseId"         TEXT NOT NULL,
  "memberId"       TEXT NOT NULL,
  "amountDue"      DECIMAL(14, 2) NOT NULL,
  "amountPaid"     DECIMAL(14, 2) NOT NULL DEFAULT 0,
  "penaltyApplied" DECIMAL(14, 2) NOT NULL DEFAULT 0,
  "paidAt"         TIMESTAMP(3),
  "status"         "SolidarityCaseContribStatus" NOT NULL DEFAULT 'PENDING',
  "notes"          TEXT,
  "createdAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"      TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SolidarityCaseContribution_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "SolidarityCaseContribution" ADD CONSTRAINT "SolidarityCaseContribution_caseId_fkey"
  FOREIGN KEY ("caseId") REFERENCES "SolidarityCase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SolidarityCaseContribution" ADD CONSTRAINT "SolidarityCaseContribution_memberId_fkey"
  FOREIGN KEY ("memberId") REFERENCES "GroupMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE UNIQUE INDEX "SolidarityCaseContribution_caseId_memberId_key" ON "SolidarityCaseContribution"("caseId", "memberId");
CREATE INDEX "SolidarityCaseContribution_caseId_idx" ON "SolidarityCaseContribution"("caseId");
