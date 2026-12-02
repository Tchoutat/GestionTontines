import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ContributionsService } from './contributions.service';
import { RecordPaymentDto } from './dto/contribution.dto';
import { CurrentUser, CurrentUserPayload } from '../auth/decorators/current-user.decorator';
import { GroupRoleGuard, GroupRoles } from '../common/guards/group-role.guard';

@ApiTags('contributions')
@ApiBearerAuth()
@UseGuards(GroupRoleGuard)
@Controller('groups/:groupId/cycles/:cycleId/contributions')
export class ContributionsController {
  constructor(private readonly contributions: ContributionsService) {}

  @Get()
  list(@Param('cycleId', ParseUUIDPipe) cycleId: string) {
    return this.contributions.listForCycle(cycleId);
  }

  @GroupRoles('ORGANIZER', 'TREASURER')
  @Post(':memberId/pay')
  pay(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('cycleId', ParseUUIDPipe) cycleId: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Body() dto: RecordPaymentDto,
  ) {
    return this.contributions.recordPayment(user.sub, groupId, cycleId, memberId, dto);
  }
}
