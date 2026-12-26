import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { ExpenseCreateController } from './expense-create.controller.js';
import { ExpenseCreateService } from './expense-create.service.js';

@Module({
  imports: [IdentityAccessModule],
  controllers: [ExpenseCreateController],
  providers: [ExpenseCreateService],
})
export class ExpenseCreateModule {}
