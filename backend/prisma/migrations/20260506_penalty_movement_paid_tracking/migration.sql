-- Suivi du règlement d'une pénalité manuelle (kind=CREDIT) : portion déjà payée
-- et date du dernier paiement. La pénalité est réglée quand paidAmount >= amount.

ALTER TABLE "PenaltyMovement" ADD COLUMN IF NOT EXISTS "paidAmount" DECIMAL(14, 2) NOT NULL DEFAULT 0;
ALTER TABLE "PenaltyMovement" ADD COLUMN IF NOT EXISTS "paidAt" TIMESTAMP(3);
