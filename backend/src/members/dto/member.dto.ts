import { IsEmail, IsEnum, IsOptional, IsString, IsIn } from 'class-validator';
import { GroupMemberRole, GroupMemberStatus } from '@prisma/client';

export class CreateInvitationDto {
  @IsEmail()
  email!: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsIn(['TREASURER', 'MEMBER', 'AUDITOR'], { message: 'Rôle invitable : TREASURER, MEMBER ou AUDITOR' })
  role?: Exclude<GroupMemberRole, 'ORGANIZER'>;
}

export class UpdateMemberDto {
  @IsOptional()
  @IsEnum(GroupMemberRole)
  role?: GroupMemberRole;

  @IsOptional()
  @IsEnum(GroupMemberStatus)
  status?: GroupMemberStatus;

  @IsOptional()
  @IsString()
  suspensionReason?: string;
}
