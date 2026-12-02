import { PrismaService } from '../prisma/prisma.service';

export const AUTO_CLOSE_REASON =
  'Clôturé automatiquement : la somme due a déjà été réglée et enregistrée.';

/**
 * Une fois une cotisation (ou une pénalité manuelle) intégralement réglée, les
 * paiements encore « en attente » signalés pour elle n'ont plus d'objet : on les
 * clôture pour que plus personne ne puisse les confirmer ni les rejeter.
 */
export async function closeSettledDeclarations(
  prisma: PrismaService,
  target: { contributionId: string } | { penaltyMovementId: string },
  actorUserId: string,
): Promise<number> {
  const res = await prisma.paymentDeclaration.updateMany({
    where: { ...target, status: 'PENDING' },
    data: {
      status: 'CANCELLED',
      rejectionReason: AUTO_CLOSE_REASON,
      reviewedByUserId: actorUserId,
      reviewedAt: new Date(),
    },
  });
  return res.count;
}
