import { randomUUID } from 'node:crypto';
import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Response } from 'express';
import type { AuthRequest } from '../security';
import { appLogger } from '../logging/app-logger';

type ClientErrorBody = {
  statusCode: number;
  errorCode: string;
  message: string;
  correlationId: string;
};

type PgLikeError = {
  code?: string;
  detail?: string;
  table?: string;
  constraint?: string;
};

const GENERIC_SERVER_ERROR_MESSAGE =
  'Terjadi kesalahan pada server. Silakan coba lagi beberapa saat atau hubungi pengelola studio dengan menyertakan ID referensi.';

function mapHttpStatusToErrorCode(status: number): string {
  switch (status) {
    case HttpStatus.BAD_REQUEST:
      return 'BAD_REQUEST';
    case HttpStatus.UNAUTHORIZED:
      return 'UNAUTHORIZED';
    case HttpStatus.FORBIDDEN:
      return 'FORBIDDEN';
    case HttpStatus.NOT_FOUND:
      return 'NOT_FOUND';
    case HttpStatus.CONFLICT:
      return 'CONFLICT';
    case HttpStatus.PAYLOAD_TOO_LARGE:
      return 'PAYLOAD_TOO_LARGE';
    case HttpStatus.TOO_MANY_REQUESTS:
      return 'RATE_LIMITED';
    case HttpStatus.SERVICE_UNAVAILABLE:
      return 'SERVICE_UNAVAILABLE';
    default:
      return status >= 500 ? 'INTERNAL_SERVER_ERROR' : 'REQUEST_ERROR';
  }
}

function extractClientMessage(exception: HttpException): string {
  const response = exception.getResponse();
  if (typeof response === 'string' && response.trim()) return response;
  if (response && typeof response === 'object') {
    const rawMessage = (response as { message?: unknown }).message;
    if (Array.isArray(rawMessage)) {
      const joined = rawMessage.filter((item): item is string => typeof item === 'string').join(', ');
      if (joined) return joined;
    }
    if (typeof rawMessage === 'string' && rawMessage.trim()) return rawMessage;
  }
  return 'Permintaan tidak dapat diproses.';
}

function mapPgError(error: PgLikeError): { statusCode: number; errorCode: string; message: string } | null {
  switch (error.code) {
    case '22P02':
      return {
        statusCode: HttpStatus.BAD_REQUEST,
        errorCode: 'INVALID_IDENTIFIER',
        message: 'Format parameter permintaan tidak valid.',
      };
    case '22003':
      return {
        statusCode: HttpStatus.BAD_REQUEST,
        errorCode: 'VALUE_OUT_OF_RANGE',
        message: 'Nilai angka di luar batas yang diizinkan.',
      };
    case '23505':
      return {
        statusCode: HttpStatus.CONFLICT,
        errorCode: 'RESOURCE_CONFLICT',
        message: 'Data yang sama sudah tercatat di sistem.',
      };
    case '23503':
      return {
        statusCode: HttpStatus.CONFLICT,
        errorCode: 'RELATION_CONFLICT',
        message: 'Data tidak dapat diproses karena masih terhubung dengan catatan lain.',
      };
    case '57014':
    case '57P01':
      return {
        statusCode: HttpStatus.SERVICE_UNAVAILABLE,
        errorCode: 'SERVICE_TEMPORARILY_UNAVAILABLE',
        message: 'Layanan sementara sibuk. Silakan coba beberapa saat lagi.',
      };
    default:
      return null;
  }
}

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const req = http.getRequest<AuthRequest | undefined>();
    const res = http.getResponse<Response>();
    const correlationId = req?.correlationId ?? randomUUID();

    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let errorCode = 'INTERNAL_SERVER_ERROR';
    let message = GENERIC_SERVER_ERROR_MESSAGE;

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      errorCode = mapHttpStatusToErrorCode(statusCode);
      if (statusCode < 500 || statusCode === HttpStatus.SERVICE_UNAVAILABLE) {
        message = extractClientMessage(exception);
      } else {
        message = GENERIC_SERVER_ERROR_MESSAGE;
      }
    } else if (exception && typeof exception === 'object' && typeof (exception as PgLikeError).code === 'string') {
      const mapped = mapPgError(exception as PgLikeError);
      if (mapped) {
        statusCode = mapped.statusCode;
        errorCode = mapped.errorCode;
        message = mapped.message;
      }
    }

    const logMeta = {
      correlationId,
      method: req?.method,
      path: req?.path,
      statusCode,
      errorCode,
      actorId: req?.actor?.id ?? null,
      error: exception,
    };

    if (statusCode >= 500) {
      appLogger.error('GlobalExceptionFilter', 'Kesalahan server saat memproses permintaan', logMeta);
    } else {
      appLogger.warn('GlobalExceptionFilter', 'Permintaan ditolak atau tidak valid', logMeta);
    }

    const body: ClientErrorBody = {
      statusCode,
      errorCode,
      message,
      correlationId,
    };
    res.setHeader('X-Request-Id', correlationId);
    res.status(statusCode).json(body);
  }
}
