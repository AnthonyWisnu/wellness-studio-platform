import { Module } from '@nestjs/common';
import { AdminLockersController, MyLockerController } from './controllers/lockers.controller';
import { LockersService } from './services/lockers.service';

@Module({
  controllers: [AdminLockersController, MyLockerController],
  providers: [LockersService],
  exports: [LockersService],
})
export class LockersModule {}
