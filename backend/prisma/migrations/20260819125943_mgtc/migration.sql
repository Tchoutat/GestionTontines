-- DropForeignKey
ALTER TABLE "SolidarityCaseContribution" DROP CONSTRAINT "SolidarityCaseContribution_memberId_fkey";

-- AddForeignKey
ALTER TABLE "SolidarityCaseContribution" ADD CONSTRAINT "SolidarityCaseContribution_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "GroupMember"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
