import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { MembersService } from './members.service';
import { UpdateMemberDto } from './dto/member.dto';
import { CurrentUser, CurrentUserPayload } from '../auth/decorators/current-user.decorator';
import { GroupRoleGuard, GroupRoles } from '../common/guards/group-role.guard';

@ApiTags('members')
@ApiBearerAuth()
@UseGuards(GroupRoleGuard)
@Controller('groups/:groupId/members')
export class MembersController {
  constructor(private readonly members: MembersService) {}

  @Get()
  list(@Param('groupId', ParseUUIDPipe) groupId: string) {
    return this.members.listForGroup(groupId);
  }

  @Get('me/contributions')
  myContributions(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
  ) {
    return this.members.myContributions(groupId, user.sub);
  }

  @Get('me/open-positions')
  openPositions(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
  ) {
    return this.members.openPositions(groupId, user.sub);
  }

  @GroupRoles('ORGANIZER')
  @Patch(':memberId')
  update(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Body() dto: UpdateMemberDto,
  ) {
    return this.members.update(user.sub, groupId, memberId, dto);
  }
}
