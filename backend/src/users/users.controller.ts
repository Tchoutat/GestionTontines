import { Body, Controller, Get, HttpCode, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UsersService } from './users.service';
import { CurrentUser, CurrentUserPayload } from '../auth/decorators/current-user.decorator';
import { ChangePasswordDto, UpdateProfileDto } from './dto/user.dto';

@ApiTags('users')
@ApiBearerAuth()
@Controller('me')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  getMe(@CurrentUser() user: CurrentUserPayload) {
    return this.users.getMe(user.sub);
  }

  @Patch()
  updateMe(@CurrentUser() user: CurrentUserPayload, @Body() dto: UpdateProfileDto) {
    return this.users.updateMe(user.sub, dto);
  }

  @Post('password')
  @HttpCode(200)
  changePassword(@CurrentUser() user: CurrentUserPayload, @Body() dto: ChangePasswordDto) {
    return this.users.changePassword(user.sub, dto);
  }
}
