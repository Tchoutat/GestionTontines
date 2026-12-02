import { Module } from '@nestjs/common';
import { MembersController } from './members.controller';
import { InvitationsController } from './invitations.controller';
import { MembersService } from './members.service';
import { InvitationsService } from './invitations.service';

@Module({
  controllers: [MembersController, InvitationsController],
  providers: [MembersService, InvitationsService],
  exports: [MembersService],
})
export class MembersModule {}
