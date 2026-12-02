import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { RecordPenaltyPaymentDto } from '../penalty-account/dto/penalty-movement.dto';
import { SwapCyclesDto } from '../distributions/dto/distribution.dto';
import { CreateInvitationDto } from '../members/dto/member.dto';

async function errorsOf<T extends object>(cls: new () => T, body: object) {
  const errors = await validate(plainToInstance(cls, body), { whitelist: true, forbidNonWhitelisted: true });
  return errors.map((e) => e.property);
}

describe('Validation des corps de requête', () => {
  describe('RecordPenaltyPaymentDto', () => {
    it('accepte un montant positif avec date et note', async () => {
      expect(await errorsOf(RecordPenaltyPaymentDto, { amount: 2, paidAt: '2026-11-07', notes: 'ok' })).toEqual([]);
    });
    it.each([[{}], [{ amount: 0 }], [{ amount: -3 }], [{ amount: 'abc' }]])('refuse %j', async (body) => {
      expect(await errorsOf(RecordPenaltyPaymentDto, body)).toContain('amount');
    });
    it('refuse une date invalide', async () => {
      expect(await errorsOf(RecordPenaltyPaymentDto, { amount: 1, paidAt: 'pas-une-date' })).toContain('paidAt');
    });
  });

  describe('SwapCyclesDto', () => {
    it('exige deux UUID', async () => {
      expect(await errorsOf(SwapCyclesDto, {})).toEqual(['cycleAId', 'cycleBId']);
      expect(
        await errorsOf(SwapCyclesDto, {
          cycleAId: '3a1deda5-2eab-45c3-9afc-c7de8546fd04',
          cycleBId: '9de0d506-614b-46b8-963d-91e840c8e2cf',
        }),
      ).toEqual([]);
    });
  });

  describe('CreateInvitationDto', () => {
    it.each(['MEMBER', 'TREASURER', 'AUDITOR'])('accepte le rôle %s', async (role) => {
      expect(await errorsOf(CreateInvitationDto, { email: 'a@b.fr', role })).toEqual([]);
    });
    it("refuse d'inviter un organisateur", async () => {
      expect(await errorsOf(CreateInvitationDto, { email: 'a@b.fr', role: 'ORGANIZER' })).toContain('role');
    });
  });
});
