import type { Response } from 'express';
import type { FinanceExportResult } from '../services/admin-finance.service';
import { formatDateTagInTimezone } from './csv';

export function sendExportFile(res: Response, exported: FinanceExportResult): void {
  const dateTag = formatDateTagInTimezone(new Date(), exported.timezone);
  res.setHeader('Content-Type', exported.contentType);
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${exported.filenamePrefix}-${dateTag}.${exported.extension}"`,
  );
  res.setHeader('X-Export-Truncated', exported.truncated ? 'true' : 'false');
  res.setHeader('X-Export-Row-Count', String(exported.rowCount));
  res.setHeader('X-Export-Max-Rows', String(exported.limit));
  res.setHeader(
    'Access-Control-Expose-Headers',
    'Content-Disposition, X-Export-Truncated, X-Export-Row-Count, X-Export-Max-Rows',
  );
  res.send(exported.body);
}
