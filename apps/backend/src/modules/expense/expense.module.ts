import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { ExpenseController } from './controller.js';
import { ExpenseService } from './service.js';
import { CategoryController } from './category/controller.js';
import { ExpenseCategoryService } from './category/service.js';

@Module({
  imports: [IdentityAccessModule],
  controllers: [ExpenseController, CategoryController],
  providers: [ExpenseService, ExpenseCategoryService],
})
export class ExpenseModule {}
