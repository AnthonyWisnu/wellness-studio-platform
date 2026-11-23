import { Body, Controller, Delete, Get, Optional, Param, ParseUUIDPipe, Patch, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { Db } from '../../shared/db';
import { AuditService } from '../../shared/audit.service';
import { ArchiveQueryDto } from '../../shared/dto/archive-query.dto';
import { AuthRequest, assertPermission, assertRole, SessionGuard } from '../../shared/security';
import { parseArchiveFilter } from '../../shared/utils/soft-delete';
import { AssignDto, BatchLockerDto, LockerDto, LockerStatusDto, MemberSearch } from '../dto/locker.dto';
import { LockersService } from '../services/lockers.service';

@ApiTags('lockers')
@ApiCookieAuth('wellness.sid')
@UseGuards(SessionGuard)
@Controller('me/locker')
export class MyLockerController {
  constructor(private readonly lockers: LockersService) {}

  @Get()
  mine(@Req() req: AuthRequest) {
    return this.lockers.mine(assertRole(req, 'customer').id);
  }
}

@ApiTags('admin lockers')
@ApiCookieAuth('wellness.sid')
@UseGuards(SessionGuard)
@Controller('admin/lockers')
export class AdminLockersController {
  private readonly lockers: LockersService;

  constructor(db: Db, @Optional() lockersService?: LockersService, @Optional() audit?: AuditService) {
    this.lockers = lockersService ?? new LockersService(db, audit);
  }

  @Get()
  list(@Req() req: AuthRequest, @Query() query?: ArchiveQueryDto) {
    assertPermission(req, 'lockers');
    return this.lockers.listAdmin(parseArchiveFilter(query?.archived));
  }

  @Get('eligible-customers')
  eligible(@Req() req: AuthRequest, @Query() search: MemberSearch) {
    assertPermission(req, 'lockers');
    return this.lockers.eligibleCustomers(search);
  }

  @Post()
  create(@Req() req: AuthRequest, @Body() body: LockerDto) {
    assertPermission(req, 'lockers');
    return this.lockers.create(body);
  }

  @Post('batch')
  createBatch(@Req() req: AuthRequest, @Body() body: BatchLockerDto) {
    assertPermission(req, 'lockers');
    return this.lockers.createBatch(body);
  }

  @Patch(':id')
  updateCode(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) lockerId: string,
    @Body() body: LockerDto,
  ) {
    assertPermission(req, 'lockers');
    return this.lockers.updateCode(lockerId, body);
  }

  @Delete(':id')
  remove(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) lockerId: string) {
    const admin = assertPermission(req, 'lockers');
    return this.lockers.deleteLocker(lockerId, admin.id, req);
  }

  @Post(':id/restore')
  restore(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) lockerId: string) {
    const admin = assertPermission(req, 'lockers');
    return this.lockers.restoreLocker(lockerId, admin.id, req);
  }

  @Patch(':id/status')
  updateStatus(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) lockerId: string,
    @Body() body: LockerStatusDto,
  ) {
    assertPermission(req, 'lockers');
    return this.lockers.updateStatus(lockerId, body);
  }

  @Put(':id/assignment')
  assign(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) lockerId: string, @Body() body: AssignDto) {
    const admin = assertPermission(req, 'lockers');
    return this.lockers.assign(admin.id, lockerId, body);
  }

  @Delete(':id/assignment')
  release(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) lockerId: string) {
    assertPermission(req, 'lockers');
    return this.lockers.release(lockerId);
  }
}
