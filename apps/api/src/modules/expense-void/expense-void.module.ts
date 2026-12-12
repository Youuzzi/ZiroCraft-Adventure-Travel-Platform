import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { ExpenseVoidController } from './expense-void.controller.js';
import { ExpenseVoidService } from './expense-void.service.js';

@Module({
  imports: [IdentityAccessModule],
  controllers: [ExpenseVoidController],
  providers: [ExpenseVoidService],
})
export class ExpenseVoidModule {}
