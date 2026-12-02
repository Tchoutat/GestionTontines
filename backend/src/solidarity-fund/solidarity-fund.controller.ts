import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { SolidarityFundService } from './solidarity-fund.service';
import { CreateSolidarityMovementDto } from './dto/solidarity-movement.dto';
import { CurrentUser, CurrentUserPayload } from '../auth/decorators/current-user.decorator';
import { GroupRoleGuard, GroupRoles } from '../common/guards/group-role.guard';

@ApiTags('solidarity-fund')
@ApiBearerAuth()
@UseGuards(GroupRoleGuard)
@Controller('groups/:groupId/solidarity-fund')
export class SolidarityFundController {
  constructor(private readonly service: SolidarityFundService) {}

  /** Visible par tous les membres du groupe (spec §3.5 — solde en temps réel). */
  @Get()
  overview(@Param('groupId', ParseUUIDPipe) groupId: string) {
    return this.service.overview(groupId);
  }

  /** Création d'un mouvement réservée à l'organisateur. */
  @GroupRoles('ORGANIZER')
  @Post('movements')
  addMovement(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Body() dto: CreateSolidarityMovementDto,
  ) {
    return this.service.addMovement(user.sub, groupId, dto);
  }
}
