import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { InvitationsService } from './invitations.service';
import { CreateInvitationDto } from './dto/member.dto';
import { CurrentUser, CurrentUserPayload } from '../auth/decorators/current-user.decorator';
import { Public } from '../auth/decorators/public.decorator';
import { GroupRoleGuard, GroupRoles } from '../common/guards/group-role.guard';

@ApiTags('invitations')
@Controller()
export class InvitationsController {
  constructor(private readonly invitations: InvitationsService) {}

  @ApiBearerAuth()
  @UseGuards(GroupRoleGuard)
  @GroupRoles('ORGANIZER')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('groups/:groupId/invitations')
  invite(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Body() dto: CreateInvitationDto,
  ) {
    return this.invitations.invite(user.sub, groupId, dto);
  }

  @ApiBearerAuth()
  @UseGuards(GroupRoleGuard)
  @Get('groups/:groupId/invitations')
  listPending(@Param('groupId', ParseUUIDPipe) groupId: string) {
    return this.invitations.listPendingForGroup(groupId);
  }

  @ApiBearerAuth()
  @UseGuards(GroupRoleGuard)
  @GroupRoles('ORGANIZER')
  @Delete('groups/:groupId/invitations/:invitationId')
  revoke(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('invitationId', ParseUUIDPipe) invitationId: string,
  ) {
    return this.invitations.revoke(user.sub, groupId, invitationId);
  }

  @Public()
  @Get('invitations/:token')
  preview(@Param('token') token: string) {
    return this.invitations.preview(token);
  }

  @ApiBearerAuth()
  @Post('invitations/:token/accept')
  @HttpCode(200)
  accept(@CurrentUser() user: CurrentUserPayload, @Param('token') token: string) {
    return this.invitations.accept(token, user.sub);
  }
}
