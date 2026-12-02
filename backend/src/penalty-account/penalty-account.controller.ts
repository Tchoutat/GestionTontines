import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PenaltyAccountService } from './penalty-account.service';
import { CreatePenaltyMovementDto, RecordPenaltyPaymentDto } from './dto/penalty-movement.dto';
import { CurrentUser, CurrentUserPayload } from '../auth/decorators/current-user.decorator';
import { GroupRoleGuard, GroupRoles } from '../common/guards/group-role.guard';

@ApiTags('penalty-account')
@ApiBearerAuth()
@UseGuards(GroupRoleGuard)
@Controller('groups/:groupId/penalty-account')
export class PenaltyAccountController {
  constructor(private readonly service: PenaltyAccountService) {}

  /** Tout membre du groupe peut consulter le compte de pénalité. */
  @Get()
  overview(@Param('groupId', ParseUUIDPipe) groupId: string) {
    return this.service.overview(groupId);
  }

  /** Seul l'organisateur peut saisir un mouvement manuel. */
  @GroupRoles('ORGANIZER')
  @Post('movements')
  addMovement(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Body() dto: CreatePenaltyMovementDto,
  ) {
    return this.service.addMovement(user.sub, groupId, dto);
  }

  /** Enregistrer un paiement pour une pénalité manuelle (organisateur + trésorier). */
  @GroupRoles('ORGANIZER', 'TREASURER')
  @Post('movements/:movementId/pay')
  recordManualPenaltyPayment(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('movementId', ParseUUIDPipe) movementId: string,
    @Body() body: RecordPenaltyPaymentDto,
  ) {
    return this.service.recordManualPenaltyPayment(user.sub, groupId, movementId, {
      amount: body.amount,
      paidAt: body.paidAt,
      notes: body.notes,
    });
  }
}
