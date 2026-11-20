import { Body, Controller, Get, Headers, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiCreatedResponse, ApiHeader, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthRequest, assertRole, SessionGuard } from '../../shared/security';
import { PaymentsService } from '../../payments/payments';
import { CancellationsService } from '../cancellations';
import { BookingDto, BookingListFilter } from '../dto/booking.dto';
import { BookingService } from '../services/booking.service';

@ApiTags('bookings')
@ApiCookieAuth('wellness.sid')
@Controller()
@UseGuards(SessionGuard)
export class BookingController {
  constructor(
    private readonly bookings: BookingService,
    private readonly payments: PaymentsService,
    private readonly cancellations: CancellationsService,
  ) {}

  @Get('sessions/:id/booking-options')
  @ApiOkResponse({
    schema: {
      example: {
        bookable: true,
        reason: null,
        seatsLeft: 5,
        memberOnDate: true,
        quotaTotal: 8,
        quotaUsed: 2,
        quotaAvailable: true,
        singlePriceIdr: 75000,
      },
    },
  })
  options(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.bookings.getOptions(assertRole(req, 'customer').id, id);
  }

  @Post('bookings')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiCreatedResponse({
    description: 'Gratis, jatah, atau saldo penuh langsung confirmed. Bila masih ada tagihan, respons berisi token dan URL Snap Midtrans.',
  })
  @ApiHeader({ name: 'Idempotency-Key', required: true, description: 'Kunci unik 8-128 karakter untuk satu upaya booking.' })
  create(@Req() req: AuthRequest, @Body() body: BookingDto, @Headers('idempotency-key') key: string | undefined) {
    return this.bookings.createBooking(assertRole(req, 'customer').id, body, key);
  }

  @Get('bookings')
  list(@Req() req: AuthRequest, @Query() filter: BookingListFilter) {
    return this.bookings.listCustomerBookings(assertRole(req, 'customer').id, filter);
  }

  @Post('bookings/:id/resume-payment')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  resume(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.payments.resumeBooking(id, assertRole(req, 'customer').id);
  }

  @Get('bookings/:id')
  detail(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.bookings.getBookingDetail(assertRole(req, 'customer').id, id);
  }

  @Post('bookings/:id/cancel')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiCreatedResponse({
    schema: {
      example: {
        id: 'd6d920d7-a0c1-46ac-8793-e5f84b004e2d',
        status: 'cancelled',
        cancellationOrigin: 'customer',
        creditedBalanceIdr: 75000,
        quotaReturned: false,
      },
    },
  })
  cancel(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.cancellations.cancelCustomer(id, assertRole(req, 'customer').id);
  }
}
