import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { GroupMember } from '@prisma/client';
import { MemberCashAccountService } from './member-cash-account.service';
import { CreateCashMovementDto } from './dto/cash-movement.dto';
import { CurrentUser, CurrentUserPayload } from '../auth/decorators/current-user.decorator';
import { GroupRoleGuard } from '../common/guards/group-role.guard';

@ApiTags('member-cash-account')
@ApiBearerAuth()
@UseGuards(GroupRoleGuard)
@Controller('groups/:groupId/cash-accounts')
export class MemberCashAccountController {
  constructor(private readonly service: MemberCashAccountService) {}

  /** Vue d'ensemble accessible à tout membre du groupe. */
  @Get()
  overview(@Param('groupId', ParseUUIDPipe) groupId: string) {
    return this.service.overview(groupId);
  }

  /** Détail d'un membre (accessible à tout membre du groupe). */
  @Get(':memberId')
  memberDetail(
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
  ) {
    return this.service.memberDetail(groupId, memberId);
  }

  /** Création d'un mouvement (les règles de rôles sont gérées dans le service). */
  @Post(':memberId/movements')
  addMovement(
    @CurrentUser() user: CurrentUserPayload,
    @Req() req: Request,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Body() dto: CreateCashMovementDto,
  ) {
    const membership = (req as Request & { groupMembership?: GroupMember }).groupMembership;
    return this.service.addMovement(
      user.sub,
      membership?.role ?? null,
      user.platformRole,
      groupId,
      memberId,
      dto,
    );
  }
}
