import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { GroupsModule } from './groups/groups.module';
import { MembersModule } from './members/members.module';
import { CyclesModule } from './cycles/cycles.module';
import { ContributionsModule } from './contributions/contributions.module';
import { DistributionsModule } from './distributions/distributions.module';
import { PenaltyAccountModule } from './penalty-account/penalty-account.module';
import { PaymentDeclarationsModule } from './payment-declarations/payment-declarations.module';
import { SolidarityFundModule } from './solidarity-fund/solidarity-fund.module';
import { MemberCashAccountModule } from './member-cash-account/member-cash-account.module';
import { SolidarityCasesModule } from './solidarity-cases/solidarity-cases.module';
import { NotificationsModule } from './notifications/notifications.module';
import { AuditModule } from './audit/audit.module';
import { AuditInterceptor } from './audit/audit.interceptor';
import { DecimalSerializerInterceptor } from './common/interceptors/decimal-serializer.interceptor';
import { StorageModule } from './storage/storage.module';
import { HealthController } from './health.controller';
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    PrismaModule,
    StorageModule,
    AuditModule,
    NotificationsModule,
    AuthModule,
    UsersModule,
    GroupsModule,
    MembersModule,
    CyclesModule,
    ContributionsModule,
    DistributionsModule,
    PenaltyAccountModule,
    PaymentDeclarationsModule,
    SolidarityFundModule,
    MemberCashAccountModule,
    SolidarityCasesModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_INTERCEPTOR, useClass: DecimalSerializerInterceptor },
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
  ],
})
export class AppModule {}
