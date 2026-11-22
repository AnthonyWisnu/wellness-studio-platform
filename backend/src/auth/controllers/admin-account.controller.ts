import {
  Body,
  Controller,
  Get,
  Optional,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Db } from '../../shared/db';
import { AuditService } from '../../shared/audit.service';
import { AuthRequest, assertAnyPermission, assertPermission, assertRole, SessionGuard } from '../../shared/security';
import { AccountFilter, AccountStatusDto, ResetPasswordDto, StaffDto, UpdateAccountProfileDto } from '../dto/auth.dto';
import { UpdateStaffPermissionsDto } from '../dto/staff-permissions.dto';
import { AdminAccountService } from '../services/admin-account.service';

@ApiTags('admin accounts')
@Controller('admin')
export class AdminAccountController {
  private readonly service: AdminAccountService;

  constructor(
    db: Db,
    @Optional() audit?: AuditService,
    @Optional() adminAccountService?: AdminAccountService,
  ) {
    this.service = adminAccountService ?? new AdminAccountService(db, audit);
  }

  @Get('coaches')
  @UseGuards(SessionGuard)
  @ApiCookieAuth('wellness.sid')
  async coaches(@Req() req: AuthRequest, @Query() filter: AccountFilter) {
    assertAnyPermission(req, 'staff_management', 'classes_schedule', 'community_events');
    return this.service.listCoaches(filter);
  }

  @Get('accounts')
  @UseGuards(SessionGuard)
  @ApiCookieAuth('wellness.sid')
  async accounts(@Req() req: AuthRequest, @Query() filter: AccountFilter) {
    assertPermission(req, 'staff_management');
    return this.service.listAccounts(filter);
  }

  @Post('staff')
  @UseGuards(SessionGuard)
  @ApiCookieAuth('wellness.sid')
  async createStaff(@Req() req: AuthRequest, @Body() body: StaffDto) {
    const admin = assertPermission(req, 'staff_management');
    return this.service.createStaff(admin, body, req);
  }

  @Patch('staff/:id/permissions')
  @UseGuards(SessionGuard)
  @ApiCookieAuth('wellness.sid')
  async updateStaffPermissions(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateStaffPermissionsDto,
  ) {
    const admin = assertRole(req, 'superadmin');
    return this.service.updateStaffPermissions(admin.id, id, body, req);
  }

  @Patch('accounts/:id')
  @UseGuards(SessionGuard)
  @ApiCookieAuth('wellness.sid')
  async updateAccountProfile(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateAccountProfileDto,
  ) {
    const admin = assertRole(req, 'superadmin');
    return this.service.updateAccountProfile(admin.id, id, body, req);
  }

  @Patch('accounts/:id/status')
  @UseGuards(SessionGuard)
  @ApiCookieAuth('wellness.sid')
  async updateAccountStatus(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: AccountStatusDto,
  ) {
    const admin = assertRole(req, 'superadmin');
    return this.service.updateAccountStatus(admin.id, id, body, req);
  }

  @Post('accounts/:id/reset-password')
  @UseGuards(SessionGuard)
  @Throttle({ default: { limit: 10, ttl: 15 * 60_000 } })
  @ApiCookieAuth('wellness.sid')
  async resetPassword(
    @Req() req: AuthRequest,
    @Body() body: ResetPasswordDto,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const admin = assertPermission(req, 'staff_management');
    return this.service.resetPassword(admin, id, body, req);
  }
}
