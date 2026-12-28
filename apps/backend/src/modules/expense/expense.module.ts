import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { ExpenseController } from './expense.controller.js';
import { ExpenseService } from './expense.service.js';
import { CategoryController } from './category/expense-category.controller.js';
import { ExpenseCategoryService } from './category/expense-category.service.js';

@Module({
  imports: [IdentityAccessModule],
  controllers: [ExpenseController, CategoryController],
  providers: [ExpenseService, ExpenseCategoryService],
})
export class ExpenseModule {}
