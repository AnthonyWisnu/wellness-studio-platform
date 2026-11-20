import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { AuthRequest, assertAnyPermission, assertPermission, assertRole, SessionGuard } from '../../shared/security';
import { CheckInDto, CorrectionDto } from '../dto/attendance.dto';
import { AttendanceService } from '../services/attendance.service';

@ApiTags('admin-attendance')
@ApiCookieAuth('wellness.sid')
@UseGuards(SessionGuard)
@Controller('admin/sessions')
export class AdminAttendanceController {
  constructor(private readonly attendance: AttendanceService) {}

  @Get(':id/participants')
  async participants(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    assertAnyPermission(req, 'front_desk', 'classes_schedule');
    return this.attendance.adminParticipants(id);
  }

  @Put(':id/attendance/:customerId')
  async correct(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('customerId', ParseUUIDPipe) customerId: string,
    @Body() body: CorrectionDto,
  ) {
    return this.attendance.correct(assertRole(req, 'superadmin').id, id, customerId, body.present, body.reason);
  }

  @Get(':id/attendance-corrections')
  async corrections(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    assertPermission(req, 'front_desk');
    return this.attendance.corrections(id);
  }

  @Post('check-in')
  async checkIn(@Req() req: AuthRequest, @Body() body: CheckInDto) {
    const admin = assertPermission(req, 'front_desk');
    return this.attendance.checkInByBooking(admin.id, body.bookingId.trim());
  }
}
