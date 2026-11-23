import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common'
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { ArchiveQueryDto } from '../shared/dto/archive-query.dto'
import { AuthRequest, assertPermission, assertRole, SessionGuard } from '../shared/security'
import { parseArchiveFilter } from '../shared/utils/soft-delete'
import { CreateEventDto, RegisterEventDto } from './events.dto'
import { EventsService } from './events.service'

@ApiTags('public events')
@Controller('public/events')
export class PublicEventsController {
  constructor(private readonly service: EventsService) {}

  @Get()
  list() {
    return this.service.listPublic()
  }

  @Get('ticket/:ticketCode')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  ticket(@Param('ticketCode') ticketCode: string) {
    return this.service.getTicket(ticketCode)
  }

  @Get(':slug')
  detail(@Param('slug') slug: string) {
    return this.service.getPublic(slug)
  }

  @Post(':slug/register')
  @Throttle({ default: { limit: 10, ttl: 15 * 60_000 } })
  register(@Param('slug') slug: string, @Body() body: RegisterEventDto, @Req() req: AuthRequest) {
    return this.service.register(slug, body, undefined, req)
  }
}

@ApiTags('admin events')
@ApiCookieAuth('wellness.sid')
@UseGuards(SessionGuard)
@Controller('admin/events')
export class AdminEventsController {
  constructor(private readonly service: EventsService) {}

  @Get()
  list(@Req() req: AuthRequest, @Query() query?: ArchiveQueryDto) {
    assertPermission(req, 'community_events')
    return this.service.listAdmin(parseArchiveFilter(query?.archived))
  }

  @Post()
  create(@Req() req: AuthRequest, @Body() body: CreateEventDto) {
    assertPermission(req, 'community_events')
    return this.service.createEvent(body)
  }

  @Get(':slug')
  detail(@Req() req: AuthRequest, @Param('slug') slug: string) {
    assertPermission(req, 'community_events')
    return this.service.getPublic(slug, true)
  }

  @Put(':id')
  update(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CreateEventDto,
  ) {
    const admin = assertPermission(req, 'community_events')
    return this.service.updateEvent(id, body, admin.id, req)
  }

  @Delete(':id')
  delete(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    const admin = assertPermission(req, 'community_events')
    return this.service.deleteEvent(id, admin.id, req)
  }

  @Post(':id/restore')
  restore(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    const admin = assertPermission(req, 'community_events')
    return this.service.restoreEvent(id, admin.id, req)
  }

  @Get(':id/registrations')
  registrations(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    assertPermission(req, 'community_events')
    return this.service.listRegistrations(id)
  }

  @Post('registrations/:regId/check-in')
  checkIn(@Req() req: AuthRequest, @Param('regId') regId: string) {
    assertPermission(req, 'community_events')
    const cleaned = regId.trim()
    if (!cleaned || cleaned.length > 80) {
      throw new BadRequestException('Kode tiket atau identitas registrasi tidak valid')
    }
    return this.service.checkIn(cleaned)
  }
}

@ApiTags('coach events')
@ApiCookieAuth('wellness.sid')
@UseGuards(SessionGuard)
@Controller('coach/events')
export class CoachEventsController {
  constructor(private readonly service: EventsService) {}

  @Get()
  list(@Req() req: AuthRequest) {
    const actor = assertRole(req, 'coach')
    return this.service.listCoach(actor.id)
  }
}
