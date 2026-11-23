import { Body, Controller, Get, Param, Post, Put, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { AuthRequest, assertRole, SessionGuard } from '../shared/security';
import { PublishLegalDocumentDto, UpdateLegalSettingsDto } from './legal.dto';
import { LegalService } from './legal.service';

@ApiTags('public')
@Controller('public/legal')
export class PublicLegalController {
  constructor(private readonly legal: LegalService) {}

  @Get()
  list() {
    return this.legal.getPublicLegalState();
  }

  @Get(':kind')
  one(@Param('kind') kind: string) {
    return this.legal.getPublicDocument(kind);
  }
}

@ApiTags('admin legal')
@ApiCookieAuth('wellness.sid')
@UseGuards(SessionGuard)
@Controller('admin/legal')
export class AdminLegalController {
  constructor(private readonly legal: LegalService) {}

  @Get()
  overview(@Req() req: AuthRequest) {
    assertRole(req, 'superadmin');
    return this.legal.getAdminLegalState();
  }

  @Put('settings')
  updateSettings(@Req() req: AuthRequest, @Body() body: UpdateLegalSettingsDto) {
    const actor = assertRole(req, 'superadmin');
    return this.legal.updateSettings(actor.id, body, req);
  }

  @Put('documents/:kind')
  publishDocument(
    @Req() req: AuthRequest,
    @Param('kind') kind: string,
    @Body() body: PublishLegalDocumentDto,
  ) {
    const actor = assertRole(req, 'superadmin');
    return this.legal.publishDocument(kind, actor.id, body, req);
  }

  @Post('documents/:kind/reset')
  resetDocument(@Req() req: AuthRequest, @Param('kind') kind: string) {
    const actor = assertRole(req, 'superadmin');
    return this.legal.resetDocumentToDefault(kind, actor.id, req);
  }

  @Get('documents/:kind/revisions')
  revisions(@Req() req: AuthRequest, @Param('kind') kind: string) {
    assertRole(req, 'superadmin');
    return this.legal.listDocumentRevisions(kind);
  }
}
