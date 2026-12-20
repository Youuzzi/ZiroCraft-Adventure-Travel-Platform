import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { ExpenseReadController } from './expense-read.controller.js';
import { ExpenseReadService } from './expense-read.service.js';

@Module({
  imports: [IdentityAccessModule],
  controllers: [ExpenseReadController],
  providers: [ExpenseReadService],
})
export class ExpenseReadModule {}
