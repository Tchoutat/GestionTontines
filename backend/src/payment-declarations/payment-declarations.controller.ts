import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { GroupMember } from '@prisma/client';
import { CurrentUser, CurrentUserPayload } from '../auth/decorators/current-user.decorator';
import { GroupRoleGuard, GroupRoles } from '../common/guards/group-role.guard';
import { CurrentGroupMembership } from '../common/decorators/group-membership.decorator';
import { PaymentDeclarationsService } from './payment-declarations.service';
import {
  CreatePaymentDeclarationDto,
  ListPaymentDeclarationsQuery,
  RejectPaymentDeclarationDto,
} from './dto/payment-declaration.dto';

@ApiTags('payment-declarations')
@ApiBearerAuth()
@UseGuards(GroupRoleGuard)
@Controller('groups/:groupId/payment-declarations')
export class PaymentDeclarationsController {
  constructor(private readonly service: PaymentDeclarationsService) {}

  /** Tout membre actif signale un paiement de cotisation ou de pénalité. */
  @Post()
  declare(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Body() dto: CreatePaymentDeclarationDto,
  ) {
    return this.service.declare(user.sub, groupId, dto);
  }

  /** Trésorier / organisateur : toutes ; membre : les siennes. */
  @Get()
  list(
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @CurrentGroupMembership() membership: GroupMember | null,
    @Query() query: ListPaymentDeclarationsQuery,
  ) {
    return this.service.list(groupId, membership, query.status);
  }

  @GroupRoles('ORGANIZER', 'TREASURER')
  @Post(':id/confirm')
  confirm(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.confirm(user.sub, groupId, id);
  }

  @GroupRoles('ORGANIZER', 'TREASURER')
  @Post(':id/reject')
  reject(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectPaymentDeclarationDto,
  ) {
    return this.service.reject(user.sub, groupId, id, dto);
  }

  @Post(':id/cancel')
  cancel(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.cancel(user.sub, groupId, id);
  }
}
