import { Body, Controller, Get, Param, ParseUUIDPipe, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { AuthRequest, assertRole, SessionGuard } from '../../shared/security';
import { AttendanceDto, CoachSessionFilter } from '../dto/attendance.dto';
import { AttendanceService } from '../services/attendance.service';

@ApiTags('coach')
@ApiCookieAuth('wellness.sid')
@UseGuards(SessionGuard)
@Controller('coach/sessions')
export class CoachController {
  constructor(private readonly attendance: AttendanceService) {}

  @Get()
  async list(@Req() req: AuthRequest, @Query() filter: CoachSessionFilter) {
    return this.attendance.coachSessions(assertRole(req, 'coach').id, filter.date);
  }

  @Get('summary')
  async summary(@Req() req: AuthRequest) {
    return this.attendance.coachSummary(assertRole(req, 'coach').id);
  }

  @Get(':id/participants')
  async participants(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.attendance.participants(assertRole(req, 'coach').id, id, req);
  }

  @Put(':id/attendance/:customerId')
  async mark(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('customerId', ParseUUIDPipe) customerId: string,
    @Body() body: AttendanceDto,
  ) {
    return this.attendance.mark(assertRole(req, 'coach').id, id, customerId, body.present);
  }
}
