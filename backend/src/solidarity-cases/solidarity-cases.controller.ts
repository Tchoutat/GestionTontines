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
import { SolidarityCasesService } from './solidarity-cases.service';
import {
  CreateSolidarityCaseDto,
  RecordCasePaymentDto,
  UpdateSolidarityCaseDto,
} from './dto/case.dto';
import { CurrentUser, CurrentUserPayload } from '../auth/decorators/current-user.decorator';
import { GroupRoleGuard, GroupRoles } from '../common/guards/group-role.guard';

@ApiTags('solidarity-cases')
@ApiBearerAuth()
@UseGuards(GroupRoleGuard)
@Controller('groups/:groupId/solidarity-cases')
export class SolidarityCasesController {
  constructor(private readonly service: SolidarityCasesService) {}

  /** Tout membre du groupe peut consulter la liste et le détail. */
  @Get()
  list(@Param('groupId', ParseUUIDPipe) groupId: string) {
    return this.service.listForGroup(groupId);
  }

  @Get(':caseId')
  detail(
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('caseId', ParseUUIDPipe) caseId: string,
  ) {
    return this.service.getDetail(groupId, caseId);
  }

  /** Seul l'organisateur peut créer / modifier / clore / supprimer. */
  @GroupRoles('ORGANIZER')
  @Post()
  create(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Body() dto: CreateSolidarityCaseDto,
  ) {
    return this.service.create(user.sub, groupId, dto);
  }

  @GroupRoles('ORGANIZER')
  @Patch(':caseId')
  update(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('caseId', ParseUUIDPipe) caseId: string,
    @Body() dto: UpdateSolidarityCaseDto,
  ) {
    return this.service.update(user.sub, groupId, caseId, dto);
  }

  @GroupRoles('ORGANIZER')
  @Post(':caseId/close')
  close(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('caseId', ParseUUIDPipe) caseId: string,
  ) {
    return this.service.close(user.sub, groupId, caseId);
  }

  @GroupRoles('ORGANIZER')
  @Delete(':caseId')
  remove(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('caseId', ParseUUIDPipe) caseId: string,
  ) {
    return this.service.remove(user.sub, groupId, caseId);
  }

  /** Organisateur ou trésorier : enregistre un paiement. */
  @GroupRoles('ORGANIZER', 'TREASURER')
  @Post(':caseId/contributions/:contributionId/pay')
  recordPayment(
    @CurrentUser() user: CurrentUserPayload,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Param('caseId', ParseUUIDPipe) caseId: string,
    @Param('contributionId', ParseUUIDPipe) contributionId: string,
    @Body() dto: RecordCasePaymentDto,
  ) {
    return this.service.recordPayment(user.sub, groupId, caseId, contributionId, dto);
  }
}
