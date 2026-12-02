import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { DistributionsService } from './distributions.service';
import { DistributeConfirmDto, DrawDto, SwapCyclesDto } from './dto/distribution.dto';
import { CurrentUser, CurrentUserPayload } from '../auth/decorators/current-user.decorator';
import { GroupRoleGuard, GroupRoles } from '../common/guards/group-role.guard';

@ApiTags('distributions')
@ApiBearerAuth()
@UseGuards(GroupRoleGuard)
@Controller('groups/:groupId')
export class DistributionsController {
  constructor(private readonly distributions: DistributionsService) {}

  @GroupRoles('ORGANIZER')
  @Post('draw')
  draw(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Body() dto: DrawDto,
  ) {
    return this.distributions.drawBeneficiaries(user.sub, groupId, dto);
  }

  @GroupRoles('ORGANIZER', 'TREASURER')
  @Post('cycles/:cycleId/distribute/preview')
  @HttpCode(200)
  preview(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('cycleId', ParseUUIDPipe) cycleId: string,
  ) {
    return this.distributions.preview(user.sub, groupId, cycleId);
  }

  @GroupRoles('ORGANIZER')
  @Post('cycles/:cycleId/distribute/confirm')
  @HttpCode(200)
  confirm(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('cycleId', ParseUUIDPipe) cycleId: string,
    @Body() dto: DistributeConfirmDto,
  ) {
    return this.distributions.confirm(user.sub, groupId, cycleId, dto.confirmationToken);
  }

  @GroupRoles('ORGANIZER')
  @Post('cycles/swap')
  swap(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Body() body: SwapCyclesDto,
  ) {
    return this.distributions.swapTurns(user.sub, groupId, body.cycleAId, body.cycleBId);
  }

  @Get('distributions/:distributionId/certificate')
  certificate(@Param('distributionId', ParseUUIDPipe) id: string) {
    return this.distributions.certificate(id);
  }
}
