import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { ApiRequest } from '../../common/request-context.js';
import { auditRequestContext } from '../../common/request-context.js';
import { CurrentUser } from '../identity-access/auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../identity-access/auth/auth.types.js';
import { SessionAuthGuard } from '../identity-access/auth/session-auth.guard.js';
import { RequirePermissions } from '../identity-access/authorization/permissions.decorator.js';
import { PermissionsGuard } from '../identity-access/authorization/permissions.guard.js';
import { CsrfGuard } from '../identity-access/security/csrf.guard.js';
import { CmsSourceService } from './cms-source.service.js';
import {
  CreateFaqDto,
  CreateGalleryDto,
  ReplaceGalleryItemsDto,
  ReplaceNavigationItemsDto,
  ReorderFaqDto,
  UpdateFaqDto,
} from './dto/cms-source.dto.js';

@Controller('admin/cms')
@UseGuards(SessionAuthGuard, PermissionsGuard)
export class CmsSourceController {
  constructor(private readonly source: CmsSourceService) {}

  @Get('navigation-menus')
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.navigation.read')
  async navigation(@Req() req: ApiRequest) {
    return { data: await this.source.listNavigation(), meta: { requestId: req.requestId } };
  }

  @Put('navigation-menus/:menuId/items')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.navigation.manage')
  async replaceNavigation(
    @Param('menuId', ParseUUIDPipe) id: string,
    @Body() body: ReplaceNavigationItemsDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: ApiRequest,
  ) {
    return {
      data: await this.source.replaceNavigation(
        id,
        body.items,
        user.userId,
        key ?? '',
        auditRequestContext(req),
      ),
      meta: { requestId: req.requestId },
    };
  }

  @Get('faqs')
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.faq.read')
  async faqs(
    @Query('category') category: string | undefined,
    @Query('isPublished') isPublished: string | undefined,
    @Req() req: ApiRequest,
  ) {
    return {
      data: await this.source.listFaqs({
        ...(category === undefined ? {} : { category }),
        ...(isPublished === undefined ? {} : { isPublished }),
      }),
      meta: { requestId: req.requestId },
    };
  }

  @Post('faqs')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.faq.manage')
  async createFaq(
    @Body() body: CreateFaqDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: ApiRequest,
  ) {
    return {
      data: await this.source.createFaq(body, user.userId, key ?? '', auditRequestContext(req)),
      meta: { requestId: req.requestId },
    };
  }

  @Post('faqs/reorder')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.faq.manage')
  async reorderFaq(
    @Body() body: ReorderFaqDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: ApiRequest,
  ) {
    return {
      data: await this.source.reorderFaq(
        body.faqIds,
        user.userId,
        key ?? '',
        auditRequestContext(req),
      ),
      meta: { requestId: req.requestId },
    };
  }

  @Put('faqs/:faqId')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.faq.manage')
  async updateFaq(
    @Param('faqId', ParseUUIDPipe) id: string,
    @Body() body: UpdateFaqDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: ApiRequest,
  ) {
    return {
      data: await this.source.updateFaq(id, body, user.userId, key ?? '', auditRequestContext(req)),
      meta: { requestId: req.requestId },
    };
  }

  @Get('galleries')
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.gallery.read')
  async galleries(
    @Query('page') page: string | undefined,
    @Query('pageSize') pageSize: string | undefined,
    @Query('status') status: string | undefined,
    @Req() req: ApiRequest,
  ) {
    const p = this.pageNumber(page, 1, 100_000),
      s = this.pageNumber(pageSize, 20, 100);
    const result = await this.source.listGalleries(p, s, status);
    return {
      data: result.items,
      meta: {
        page: p,
        pageSize: s,
        totalItems: result.total,
        totalPages: Math.ceil(result.total / s),
        requestId: req.requestId,
      },
    };
  }

  @Post('galleries')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.gallery.manage')
  async createGallery(
    @Body() body: CreateGalleryDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: ApiRequest,
  ) {
    return {
      data: await this.source.createGallery(body, user.userId, key ?? '', auditRequestContext(req)),
      meta: { requestId: req.requestId },
    };
  }

  @Put('galleries/:albumId/items')
  @UseGuards(CsrfGuard)
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('cms.gallery.manage')
  async replaceGalleryItems(
    @Param('albumId', ParseUUIDPipe) id: string,
    @Body() body: ReplaceGalleryItemsDto,
    @Headers('idempotency-key') key: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: ApiRequest,
  ) {
    return {
      data: await this.source.replaceGalleryItems(
        id,
        body.items,
        user.userId,
        key ?? '',
        auditRequestContext(req),
      ),
      meta: { requestId: req.requestId },
    };
  }

  private pageNumber(raw: string | undefined, fallback: number, max: number) {
    if (raw === undefined) return fallback;
    if (!/^\d+$/.test(raw)) throw new BadRequestException({ code: 'PAGINATION_INVALID' });
    const n = Number(raw);
    if (!Number.isSafeInteger(n) || n < 1 || n > max)
      throw new BadRequestException({ code: 'PAGINATION_INVALID' });
    return n;
  }
}
