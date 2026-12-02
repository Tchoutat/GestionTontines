-- AlterEnum
ALTER TYPE "PaymentDeclarationKind" ADD VALUE 'SOLIDARITY_CASE';

-- AlterTable
ALTER TABLE "PaymentDeclaration" ADD COLUMN     "solidarityCaseContributionId" TEXT;

-- AddForeignKey
ALTER TABLE "PaymentDeclaration" ADD CONSTRAINT "PaymentDeclaration_solidarityCaseContributionId_fkey" FOREIGN KEY ("solidarityCaseContributionId") REFERENCES "SolidarityCaseContribution"("id") ON DELETE CASCADE ON UPDATE CASCADE;
