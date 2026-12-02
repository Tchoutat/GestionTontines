import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { GroupsService } from './groups.service';
import { CreateGroupDto, UpdateGroupDto } from './dto/group.dto';
import { CurrentUser, CurrentUserPayload } from '../auth/decorators/current-user.decorator';
import { GroupRoleGuard, GroupRoles } from '../common/guards/group-role.guard';
import { PlatformRoles } from '../auth/decorators/roles.decorator';
import { PlatformRolesGuard } from '../auth/guards/platform-roles.guard';

@ApiTags('groups')
@ApiBearerAuth()
@Controller('groups')
export class GroupsController {
  constructor(private readonly groups: GroupsService) {}

  @UseGuards(PlatformRolesGuard)
  @PlatformRoles('SUPER_ADMIN', 'ORGANIZER')
  @Post()
  create(@CurrentUser() user: CurrentUserPayload, @Body() dto: CreateGroupDto) {
    return this.groups.create(user.sub, dto);
  }

  @Get()
  list(@CurrentUser() user: CurrentUserPayload) {
    return this.groups.listForUser(user.sub, user.platformRole);
  }

  @Get(':id')
  findOne(@CurrentUser() user: CurrentUserPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.groups.findOne(user.sub, id, user.platformRole);
  }

  @Get(':id/dashboard')
  dashboard(@CurrentUser() user: CurrentUserPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.groups.dashboard(user.sub, id, user.platformRole);
  }

  @UseGuards(GroupRoleGuard)
  @GroupRoles('ORGANIZER')
  @Patch(':id')
  update(
    @CurrentUser() user: CurrentUserPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGroupDto,
  ) {
    return this.groups.update(user.sub, id, dto);
  }

  @UseGuards(GroupRoleGuard)
  @GroupRoles('ORGANIZER')
  @Post(':id/close')
  close(@CurrentUser() user: CurrentUserPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.groups.close(user.sub, id);
  }

  @UseGuards(GroupRoleGuard)
  @GroupRoles('ORGANIZER')
  @Delete(':id')
  remove(@CurrentUser() user: CurrentUserPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.groups.remove(user.sub, id);
  }
}
