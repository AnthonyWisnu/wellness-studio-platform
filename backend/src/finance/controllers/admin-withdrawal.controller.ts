import {
  Body,
  Controller,
  Get,
  Optional,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { Db } from '../../shared/db';
import { AuditService } from '../../shared/audit.service';
import { AuthRequest, assertAnyPermission, assertPermission, SessionGuard } from '../../shared/security';
import { maxBytes, setInlineImageSecurityHeaders, type Upload } from '../../shared/media-storage';
import { WithdrawalExportFilter } from '../dto/finance-filter.dto';
import { CompleteWithdrawalDto, RejectWithdrawalDto, WithdrawalFilterDto } from '../dto/withdrawal.dto';
import { FinanceExportService } from '../services/finance-export.service';
import { WithdrawalService } from '../services/withdrawal.service';
import { sendExportFile } from '../utils/export-response';

@ApiTags('admin finance withdrawals')
@ApiCookieAuth('wellness.sid')
@UseGuards(SessionGuard)
@Controller('admin/finance')
export class AdminWithdrawalController {
  private readonly service: WithdrawalService;
  private readonly exports: FinanceExportService;

  constructor(
    db: Db,
    @Optional() audit?: AuditService,
    @Optional() withdrawalService?: WithdrawalService,
    @Optional() exportService?: FinanceExportService,
  ) {
    this.service = withdrawalService ?? new WithdrawalService(db, audit);
    this.exports = exportService ?? new FinanceExportService(db, undefined, audit);
  }

  @Get('withdrawals/summary')
  summary(@Req() req: AuthRequest) {
    assertAnyPermission(req, 'finance_payouts', 'finance_reports');
    return this.service.getWithdrawalSummary();
  }

  @Get('withdrawals/export')
  async exportWithdrawals(
    @Req() req: AuthRequest,
    @Query() filter: WithdrawalExportFilter,
    @Res() response: Response,
  ) {
    const caller = assertAnyPermission(req, 'finance_payouts', 'finance_reports');
    const exported = await this.exports.exportWithdrawals(filter, caller.id, req);
    sendExportFile(response, exported);
  }

  @Get('withdrawals')
  list(@Req() req: AuthRequest, @Query() filter: WithdrawalFilterDto) {
    const caller = assertAnyPermission(req, 'finance_payouts', 'finance_reports');
    return this.service.listAdminWithdrawals(caller, filter, req);
  }

  @Post('withdrawals/:id/complete')
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('proof', { limits: { fileSize: maxBytes, files: 1 } }))
  complete(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CompleteWithdrawalDto,
    @UploadedFile() file?: Upload,
  ) {
    const reviewer = assertPermission(req, 'finance_payouts');
    return this.service.completeWithdrawal(reviewer.id, id, body, file, req);
  }

  @Post('withdrawals/:id/reject')
  reject(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: RejectWithdrawalDto,
  ) {
    const reviewer = assertPermission(req, 'finance_payouts');
    return this.service.rejectWithdrawal(reviewer.id, id, body, req);
  }

  @Get('withdrawals/:id/proof')
  async proof(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() response: Response,
  ) {
    assertPermission(req, 'finance_payouts');
    const { mimeType, bytes } = await this.service.readProof(id);
    setInlineImageSecurityHeaders(response, mimeType, 'private, no-store');
    response.send(bytes);
  }
}
