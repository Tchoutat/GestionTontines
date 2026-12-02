import { PrismaClient, Prisma, Periodicity } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

function addPeriods(date: Date, periodicity: Periodicity, count: number): Date {
  const d = new Date(date);
  switch (periodicity) {
    case 'WEEKLY': d.setDate(d.getDate() + 7 * count); break;
    case 'BIWEEKLY': d.setDate(d.getDate() + 14 * count); break;
    case 'MONTHLY': d.setMonth(d.getMonth() + count); break;
    case 'QUARTERLY': d.setMonth(d.getMonth() + 3 * count); break;
  }
  return d;
}
function buildCycleDates(startDate: Date, periodicity: Periodicity, plannedCycles: number) {
  const cycles: { startDate: Date; endDate: Date; number: number }[] = [];
  for (let i = 0; i < plannedCycles; i++) {
    cycles.push({
      startDate: addPeriods(startDate, periodicity, i),
      endDate: addPeriods(startDate, periodicity, i + 1),
      number: i + 1,
    });
  }
  return cycles;
}

async function main() {
  const password = async (pwd: string) => bcrypt.hash(pwd, 10);

  const [admin, organizer, treasurer, member1, member2, member3] = await Promise.all([
    prisma.user.upsert({
      where: { email: 'admin@gct.local' },
      update: {},
      create: {
        firstName: 'Super',
        lastName: 'Admin',
        email: 'admin@gct.local',
        passwordHash: await password('Admin123!'),
        platformRole: 'SUPER_ADMIN',
      },
    }),
    prisma.user.upsert({
      where: { email: 'organisateur@gct.local' },
      update: { platformRole: 'ORGANIZER' },
      create: {
        firstName: 'Awa',
        lastName: 'Diallo',
        email: 'organisateur@gct.local',
        passwordHash: await password('Orga123!'),
        platformRole: 'ORGANIZER',
      },
    }),
    prisma.user.upsert({
      where: { email: 'tresorier@gct.local' },
      update: {},
      create: {
        firstName: 'Marc',
        lastName: 'Dubois',
        email: 'tresorier@gct.local',
        passwordHash: await password('Treso123!'),
      },
    }),
    prisma.user.upsert({
      where: { email: 'membre1@gct.local' },
      update: {},
      create: {
        firstName: 'Fatou',
        lastName: 'Ndiaye',
        email: 'membre1@gct.local',
        passwordHash: await password('Membre123!'),
      },
    }),
    prisma.user.upsert({
      where: { email: 'membre2@gct.local' },
      update: {},
      create: {
        firstName: 'Kofi',
        lastName: 'Mensah',
        email: 'membre2@gct.local',
        passwordHash: await password('Membre123!'),
      },
    }),
    prisma.user.upsert({
      where: { email: 'membre3@gct.local' },
      update: {},
      create: {
        firstName: 'Lara',
        lastName: 'Santos',
        email: 'membre3@gct.local',
        passwordHash: await password('Membre123!'),
      },
    }),
  ]);

  const existing = await prisma.group.findFirst({ where: { name: 'Tontine Démo' } });
  if (existing) {
    console.log('Seed déjà appliquée, rien à faire.');
    return;
  }

  const startDate = new Date();
  startDate.setHours(0, 0, 0, 0);
  const cycleDates = buildCycleDates(startDate, 'MONTHLY', 5);

  const group = await prisma.group.create({
    data: {
      name: 'Tontine Démo',
      description: 'Groupe de démonstration pour tester le cycle complet : cotisations, tirage, distribution.',
      type: 'ROTATIVE',
      currency: 'EUR',
      contributionAmount: new Prisma.Decimal(100),
      periodicity: 'MONTHLY',
      startDate,
      plannedCycles: 5,
      penaltyRule: { type: 'PERCENT', value: 5 },
      drawMode: 'RANDOM',
      members: {
        create: [
          { userId: organizer.id, role: 'ORGANIZER', status: 'ACTIVE' },
          { userId: treasurer.id, role: 'TREASURER', status: 'ACTIVE' },
          { userId: member1.id, role: 'MEMBER', status: 'ACTIVE' },
          { userId: member2.id, role: 'MEMBER', status: 'ACTIVE' },
          { userId: member3.id, role: 'MEMBER', status: 'ACTIVE' },
        ],
      },
      cycles: {
        create: cycleDates.map((c, idx) => ({
          number: c.number,
          startDate: c.startDate,
          endDate: c.endDate,
          status: idx === 0 ? 'OPEN' : 'SCHEDULED',
        })),
      },
    },
    include: { cycles: true, members: true },
  });

  const firstCycle = group.cycles.find((c) => c.number === 1)!;
  await prisma.contribution.createMany({
    data: group.members.map((m) => ({
      cycleId: firstCycle.id,
      memberId: m.id,
      amountDue: new Prisma.Decimal(100),
    })),
  });

  console.log('Seed OK — groupe:', group.name);
  console.log('Comptes de test : voir README.md');
  // Silence unused warnings
  void admin;
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
