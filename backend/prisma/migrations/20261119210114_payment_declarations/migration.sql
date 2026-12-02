-- CreateEnum
CREATE TYPE "PaymentDeclarationKind" AS ENUM ('CONTRIBUTION', 'MANUAL_PENALTY');

-- CreateEnum
CREATE TYPE "PaymentDeclarationStatus" AS ENUM ('PENDING', 'CONFIRMED', 'REJECTED', 'CANCELLED');

-- CreateTable
CREATE TABLE "PaymentDeclaration" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "kind" "PaymentDeclarationKind" NOT NULL,
    "contributionId" TEXT,
    "penaltyMovementId" TEXT,
    "amount" DECIMAL(14,2) NOT NULL,
    "mode" "PaymentMode" NOT NULL DEFAULT 'MANUAL',
    "paidAt" TIMESTAMP(3) NOT NULL,
    "reference" TEXT,
    "note" TEXT,
    "status" "PaymentDeclarationStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedByUserId" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaymentDeclaration_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PaymentDeclaration_groupId_status_idx" ON "PaymentDeclaration"("groupId", "status");

-- CreateIndex
CREATE INDEX "PaymentDeclaration_memberId_idx" ON "PaymentDeclaration"("memberId");

-- AddForeignKey
ALTER TABLE "PaymentDeclaration" ADD CONSTRAINT "PaymentDeclaration_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentDeclaration" ADD CONSTRAINT "PaymentDeclaration_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "GroupMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentDeclaration" ADD CONSTRAINT "PaymentDeclaration_contributionId_fkey" FOREIGN KEY ("contributionId") REFERENCES "Contribution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentDeclaration" ADD CONSTRAINT "PaymentDeclaration_penaltyMovementId_fkey" FOREIGN KEY ("penaltyMovementId") REFERENCES "PenaltyMovement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentDeclaration" ADD CONSTRAINT "PaymentDeclaration_reviewedByUserId_fkey" FOREIGN KEY ("reviewedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
