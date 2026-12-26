import { Module } from '@nestjs/common';
import { IdentityAccessModule } from '../identity-access/identity-access.module.js';
import { ExpenseCategoryController } from './expense-category.controller.js';
import { ExpenseCategoryService } from './expense-category.service.js';

@Module({
  imports: [IdentityAccessModule],
  controllers: [ExpenseCategoryController],
  providers: [ExpenseCategoryService],
})
export class ExpenseCategoryModule {}
