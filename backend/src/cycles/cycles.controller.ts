import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { GroupMember } from '@prisma/client';
import { CyclesService } from './cycles.service';
import { UpdateCycleDto } from './dto/cycle.dto';
import { CurrentUser, CurrentUserPayload } from '../auth/decorators/current-user.decorator';
import { GroupRoleGuard, GroupRoles } from '../common/guards/group-role.guard';
import { CurrentGroupMembership } from '../common/decorators/group-membership.decorator';

@ApiTags('cycles')
@ApiBearerAuth()
@UseGuards(GroupRoleGuard)
@Controller('groups/:groupId/cycles')
export class CyclesController {
  constructor(private readonly cycles: CyclesService) {}

  @Get()
  list(@Param('groupId', ParseUUIDPipe) groupId: string) {
    return this.cycles.listForGroup(groupId);
  }

  @Get(':cycleId')
  getDetail(
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('cycleId', ParseUUIDPipe) cycleId: string,
    @CurrentGroupMembership() membership: GroupMember | null,
  ) {
    return this.cycles.getDetail(groupId, cycleId, membership?.role ?? null);
  }

  @GroupRoles('ORGANIZER', 'TREASURER')
  @Post(':cycleId/open')
  open(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('cycleId', ParseUUIDPipe) cycleId: string,
  ) {
    return this.cycles.open(user.sub, groupId, cycleId);
  }

  @GroupRoles('ORGANIZER')
  @Patch(':cycleId')
  update(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('cycleId', ParseUUIDPipe) cycleId: string,
    @Body() dto: UpdateCycleDto,
  ) {
    return this.cycles.update(user.sub, groupId, cycleId, dto);
  }
}
