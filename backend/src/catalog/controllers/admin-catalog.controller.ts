import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiCreatedResponse, ApiTags } from '@nestjs/swagger';
import { AuthRequest, assertAnyPermission, assertPermission, assertRole, SessionGuard } from '../../shared/security';
import { CancellationsService } from '../../booking/cancellations';
import {
  AdminSessionFilter,
  ClassTypeDto,
  ClassTypeStatusDto,
  PackageChangeDto,
  PackageDto,
  PolicyDto,
  ScheduleRuleDto,
  SessionDto,
  UpdateScheduleRuleDto,
} from '../admin.dto';
import { CatalogAdminService } from '../services/catalog-admin.service';
import { ExecutiveMetricsService } from '../services/executive-metrics.service';

@ApiTags('admin')
@ApiCookieAuth('wellness.sid')
@UseGuards(SessionGuard)
@Controller('admin')
export class AdminController {
  constructor(
    private readonly catalog: CatalogAdminService,
    private readonly metrics: ExecutiveMetricsService,
    private readonly cancellations: CancellationsService,
  ) {}

  @Get('policies')
  policies(@Req() req: AuthRequest) {
    assertPermission(req, 'studio_policy');
    return this.catalog.getPolicies();
  }

  @Patch('policies')
  setPolicies(@Req() req: AuthRequest, @Body() body: PolicyDto) {
    const admin = assertPermission(req, 'studio_policy');
    return this.catalog.setPolicies(admin.id, body, req);
  }

  @Get('class-types')
  classTypes(@Req() req: AuthRequest) {
    assertAnyPermission(req, 'classes_schedule', 'community_events');
    return this.catalog.listClassTypes();
  }

  @Post('class-types')
  createClassType(@Req() req: AuthRequest, @Body() body: ClassTypeDto) {
    assertPermission(req, 'classes_schedule');
    return this.catalog.createClassType(body);
  }

  @Patch('class-types/:id')
  changeClassType(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() body: ClassTypeDto) {
    assertPermission(req, 'classes_schedule');
    return this.catalog.changeClassType(id, body);
  }

  @Patch('class-types/:id/status')
  setClassTypeStatus(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() body: ClassTypeStatusDto) {
    assertPermission(req, 'classes_schedule');
    return this.catalog.setClassTypeStatus(id, body);
  }

  @Delete('class-types/:id')
  deleteClassType(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    assertPermission(req, 'classes_schedule');
    return this.catalog.deleteClassType(id);
  }

  @Get('package-options')
  packages(@Req() req: AuthRequest) {
    assertAnyPermission(req, 'classes_schedule', 'studio_content');
    return this.catalog.listPackages();
  }

  @Post('package-options')
  createPackage(@Req() req: AuthRequest, @Body() body: PackageDto) {
    assertPermission(req, 'classes_schedule');
    return this.catalog.createPackage(body);
  }

  @Patch('package-options/:id')
  changePackage(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() body: PackageChangeDto) {
    assertPermission(req, 'classes_schedule');
    return this.catalog.changePackage(id, body);
  }

  @Delete('package-options/:id')
  deletePackage(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    assertPermission(req, 'classes_schedule');
    return this.catalog.deletePackage(id);
  }

  @Get('sessions')
  sessions(@Req() req: AuthRequest, @Query() filter: AdminSessionFilter) {
    assertAnyPermission(req, 'classes_schedule', 'front_desk', 'lockers');
    return this.catalog.listSessions(filter);
  }

  @Get('dashboard-summary')
  dashboardSummary(@Req() req: AuthRequest) {
    assertAnyPermission(req, 'classes_schedule', 'front_desk', 'lockers');
    return this.catalog.dashboardSummary();
  }

  @Get('executive-metrics')
  executiveMetrics(@Req() req: AuthRequest) {
    assertRole(req, 'superadmin');
    return this.metrics.compute();
  }

  @Post('sessions')
  createSession(@Req() req: AuthRequest, @Body() body: SessionDto) {
    assertPermission(req, 'classes_schedule');
    return this.catalog.createSession(body);
  }

  @Patch('sessions/:id')
  changeSession(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() body: SessionDto) {
    assertPermission(req, 'classes_schedule');
    return this.catalog.changeSession(id, body);
  }

  @Delete('sessions/:id')
  deleteSession(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    assertPermission(req, 'classes_schedule');
    return this.catalog.deleteSession(id);
  }

  @Post('sessions/:id/cancel')
  @ApiCreatedResponse({
    schema: {
      example: {
        id: 'd6d920d7-a0c1-46ac-8793-e5f84b004e2d',
        status: 'cancelled',
        bookingsCancelled: 4,
        previousCancellationsRestored: 1,
        creditedBalanceIdr: 150000,
        quotaReturned: 2,
      },
    },
  })
  cancelSession(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    const admin = assertPermission(req, 'classes_schedule');
    return this.cancellations.cancelSession(id, admin.id, req);
  }

  @Get('schedule-rules')
  rules(@Req() req: AuthRequest) {
    assertPermission(req, 'classes_schedule');
    return this.catalog.listRules();
  }

  @Post('schedule-rules')
  createRule(@Req() req: AuthRequest, @Body() body: ScheduleRuleDto) {
    assertPermission(req, 'classes_schedule');
    return this.catalog.createRule(body);
  }

  @Patch('schedule-rules/:id')
  updateRule(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateScheduleRuleDto) {
    assertPermission(req, 'classes_schedule');
    return this.catalog.updateRule(id, body);
  }

  @Delete('schedule-rules/:id')
  deleteRule(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    assertPermission(req, 'classes_schedule');
    return this.catalog.deleteRule(id);
  }
}
