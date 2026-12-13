import { BadRequestException, ConflictException, Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { PrismaService } from '@zirocraft/database';
import type { AuditRequestContext } from '../../common/request-context.js';
import { AuditService } from '../identity-access/audit/audit.service.js';
import { CmsTemplateRegistry } from './cms-template.registry.js';

type PageRow = { id: string; slug: string; template_key: string; status: string; current_draft_revision_id: string | null; published_revision_id: string | null; };

@Injectable()
export class CmsPageService {
  constructor(private readonly prisma: PrismaService, private readonly templates: CmsTemplateRegistry, private readonly audit: AuditService) {}

  async getPublicPage(slug: string) {
    this.validateSlug(slug);
    const rows = await this.prisma.$queryRaw<Array<{ slug: string; template_key: string; revision_id: string; content_snapshot: unknown }>>`
      SELECT page.slug, page.template_key, revision.id AS revision_id, revision.content_snapshot
      FROM pages page INNER JOIN page_revisions revision
        ON revision.id = page.published_revision_id AND revision.page_id = page.id
      WHERE page.slug = ${slug} AND page.template_key = 'TEAM_DIRECTORY' AND page.status = 'PUBLISHED' AND revision.publication_state = 'PUBLISHED' LIMIT 1
    `;
    const page = rows[0];
    if (!page) {
      const redirects = await this.prisma.$queryRaw<Array<{ target_path: string }>>`
        SELECT target_path FROM slug_redirects
        WHERE entity_type='PAGE' AND lower(old_slug)=lower(${slug}) LIMIT 1
      `;
      if (redirects[0]) {
        if (!/^\/public\/pages\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(redirects[0].target_path)) {
          throw new InternalServerErrorException({ code: 'CMS_PAGE_REDIRECT_INVALID' });
        }
        return { redirectTo: redirects[0].target_path };
      }
      throw new NotFoundException({ code: 'CMS_PAGE_NOT_FOUND' });
    }
    try {
      const snapshot = this.templates.validate(page.template_key, page.content_snapshot);
      return { slug: page.slug, templateKey: page.template_key, templateVersion: snapshot.templateVersion,
        schemaVersion: snapshot.schemaVersion, revisionId: page.revision_id, content: snapshot.content, seo: snapshot.seo ?? null };
    } catch { throw new InternalServerErrorException({ code: 'CMS_PAGE_PUBLISHED_SNAPSHOT_INVALID' }); }
  }

  async listAdmin() {
    return this.prisma.$queryRaw<Array<Record<string, unknown>>>`
      SELECT id, slug, template_key AS "templateKey", status,
        current_draft_revision_id AS "currentDraftRevisionId",
        published_revision_id AS "publishedRevisionId", updated_at AS "updatedAt"
      FROM pages WHERE template_key = 'TEAM_DIRECTORY' ORDER BY slug
    `;
  }

  async getAdmin(pageId: string) {
    const rows = await this.prisma.$queryRaw<Array<{
      id: string; slug: string; template_key: string; status: string;
      current_draft_revision_id: string | null; published_revision_id: string | null;
      current_draft_snapshot: unknown | null; published_snapshot: unknown | null;
    }>>`
      SELECT page.id,page.slug,page.template_key,page.status,
        page.current_draft_revision_id,page.published_revision_id,
        draft.content_snapshot AS current_draft_snapshot,
        published.content_snapshot AS published_snapshot
      FROM pages page
      LEFT JOIN page_revisions draft
        ON draft.id=page.current_draft_revision_id AND draft.page_id=page.id
      LEFT JOIN page_revisions published
        ON published.id=page.published_revision_id AND published.page_id=page.id
      WHERE page.id=${pageId}::uuid AND page.template_key='TEAM_DIRECTORY'
    `;
    const page = rows[0];
    if (!page) throw new NotFoundException({ code: 'CMS_PAGE_NOT_FOUND' });
    return {
      pageId: page.id, slug: page.slug, templateKey: page.template_key, status: page.status,
      currentDraftRevisionId: page.current_draft_revision_id,
      publishedRevisionId: page.published_revision_id,
      draft: page.current_draft_snapshot ? this.templates.validate(page.template_key, page.current_draft_snapshot) : null,
      published: page.published_snapshot ? this.templates.validate(page.template_key, page.published_snapshot) : null,
    };
  }

  async create(input: { slug: string; templateKey: string; contentSnapshot: unknown }, actor: string, key: string, ctx: AuditRequestContext) {
    this.validateSlug(input.slug);
    const snapshot = this.templates.validate(input.templateKey, input.contentSnapshot);
    if (!key || key.length > 200) throw new BadRequestException({ code: 'CMS_PAGE_IDEMPOTENCY_KEY_REQUIRED' });
    const scope = `cms.page.create:${actor}`;
    const hash = createHash('sha256').update(JSON.stringify({ ...input, contentSnapshot: snapshot })).digest('hex');
    const pageId = randomUUID(), revisionId = randomUUID();
    return this.prisma.$transaction(async tx => {
      await tx.$queryRaw<Array<{ locked: number }>>`SELECT 1::int AS locked FROM (SELECT pg_advisory_xact_lock(hashtextextended(${scope + ':' + key}, 0))) AS lock_acquired`;
      const inserted = await tx.$queryRaw<Array<{ id: string }>>`
        INSERT INTO idempotency_records (scope,idempotency_key,request_hash,response_reference,expires_at)
        VALUES (${scope},${key},${hash},${pageId}::uuid,clock_timestamp()+INTERVAL '24 hours')
        ON CONFLICT (scope,idempotency_key) DO NOTHING RETURNING id
      `;
      if (!inserted[0]) {
        const existing = await tx.$queryRaw<Array<{ request_hash: string; response_reference: string; expired: boolean }>>`
          SELECT request_hash,response_reference,expires_at<=clock_timestamp() AS expired
          FROM idempotency_records WHERE scope=${scope} AND idempotency_key=${key}
        `;
        if (!existing[0] || existing[0].expired) throw new ConflictException({ code: 'IDEMPOTENCY_KEY_EXPIRED' });
        if (existing[0].request_hash !== hash) throw new ConflictException({ code: 'IDEMPOTENCY_CONFLICT' });
        return { pageId: existing[0].response_reference, replayed: true };
      }
      const redirectCollision = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM slug_redirects WHERE entity_type='PAGE' AND lower(old_slug)=lower(${input.slug}) LIMIT 1
      `;
      if (redirectCollision[0]) throw new ConflictException({ code: 'CMS_PAGE_SLUG_REDIRECT_COLLISION' });
      const created = await tx.$queryRaw<Array<{ id: string }>>`
        INSERT INTO pages (id,slug,template_key,status) VALUES (${pageId}::uuid,${input.slug},${input.templateKey},'DRAFT')
        ON CONFLICT DO NOTHING RETURNING id
      `;
      if (!created[0]) throw new ConflictException({ code: 'CMS_PAGE_SLUG_ALREADY_EXISTS' });
      await tx.$executeRaw`
        INSERT INTO page_revisions (id,page_id,revision_number,content_snapshot,publication_state,edited_by_user_id)
        VALUES (${revisionId}::uuid,${pageId}::uuid,1,${JSON.stringify(snapshot)}::jsonb,'DRAFT',${actor}::uuid)
      `;
      await tx.$executeRaw`UPDATE pages SET current_draft_revision_id=${revisionId}::uuid,updated_at=clock_timestamp() WHERE id=${pageId}::uuid`;
      await this.audit.record(tx,{ actorType:'HUMAN',actorUserId:actor,action:'CMS_PAGE_CREATED',entityType:'PAGE',entityId:pageId,outcome:'SUCCESS',
        requestId:ctx.requestId,sourceIp:ctx.sourceIp,userAgent:ctx.userAgent,metadata:{slug:input.slug,templateKey:input.templateKey,revisionId} });
      return { pageId,revisionId,slug:input.slug,status:'DRAFT',replayed:false };
    });
  }

  async updateDraft(pageId: string, expectedRevisionId: string, contentSnapshot: unknown, actor: string, ctx: AuditRequestContext) {
    return this.prisma.$transaction(async tx => {
      const pages = await tx.$queryRaw<PageRow[]>`SELECT * FROM pages WHERE id=${pageId}::uuid FOR UPDATE`;
      const page = pages[0];
      if (!page || page.template_key !== 'TEAM_DIRECTORY') throw new NotFoundException({ code: 'CMS_PAGE_NOT_FOUND' });
      const snapshot = this.templates.validate(page.template_key, contentSnapshot);
      let nextNumber = 1;
      if (page.current_draft_revision_id) {
        if (page.current_draft_revision_id !== expectedRevisionId) {
          throw new ConflictException({ code: 'CMS_PAGE_DRAFT_REVISION_STALE' });
        }
        const previous = await tx.$queryRaw<Array<{ revision_number: number }>>`
          SELECT revision_number FROM page_revisions
          WHERE id=${expectedRevisionId}::uuid AND page_id=${pageId}::uuid AND publication_state='DRAFT' FOR UPDATE
        `;
        if (!previous[0]) throw new ConflictException({ code: 'CMS_PAGE_DRAFT_REVISION_INVALID' });
        nextNumber = previous[0].revision_number + 1;
        await tx.$executeRaw`UPDATE page_revisions SET publication_state='DISCARDED' WHERE id=${expectedRevisionId}::uuid`;
      } else {
        if (!page.published_revision_id || page.published_revision_id !== expectedRevisionId) {
          throw new ConflictException({ code: 'CMS_PAGE_PUBLISHED_REVISION_STALE' });
        }
        const latest = await tx.$queryRaw<Array<{ next_number: number }>>`
          SELECT COALESCE(MAX(revision_number),0)+1 AS next_number FROM page_revisions WHERE page_id=${pageId}::uuid
        `;
        nextNumber = latest[0]?.next_number ?? 1;
      }
      const revisionId = randomUUID();
      await tx.$executeRaw`
        INSERT INTO page_revisions(id,page_id,revision_number,content_snapshot,publication_state,edited_by_user_id)
        VALUES(${revisionId}::uuid,${pageId}::uuid,${nextNumber},${JSON.stringify(snapshot)}::jsonb,'DRAFT',${actor}::uuid)
      `;
      await tx.$executeRaw`UPDATE pages SET current_draft_revision_id=${revisionId}::uuid,updated_at=clock_timestamp() WHERE id=${pageId}::uuid`;
      await this.audit.record(tx,{actorType:'HUMAN',actorUserId:actor,action:'CMS_PAGE_DRAFT_SAVED',entityType:'PAGE',entityId:pageId,outcome:'SUCCESS',
        requestId:ctx.requestId,sourceIp:ctx.sourceIp,userAgent:ctx.userAgent,metadata:{revisionId,revisionNumber:nextNumber}});
      return {pageId,revisionId,revisionNumber:nextNumber};
    });
  }

  async renameSlug(pageId: string, newSlug: string, expectedRevisionId: string, actor: string, ctx: AuditRequestContext) {
    this.validateSlug(newSlug);
    return this.prisma.$transaction(async tx => {
      const pages = await tx.$queryRaw<PageRow[]>`SELECT * FROM pages WHERE id=${pageId}::uuid FOR UPDATE`;
      const page = pages[0];
      if (!page || page.template_key !== 'TEAM_DIRECTORY') throw new NotFoundException({ code: 'CMS_PAGE_NOT_FOUND' });
      const currentRevisionId = page.current_draft_revision_id ?? page.published_revision_id;
      if (!currentRevisionId || currentRevisionId !== expectedRevisionId) {
        throw new ConflictException({ code: 'CMS_PAGE_REVISION_STALE' });
      }
      if (page.slug === newSlug) return { pageId, slug: page.slug, unchanged: true };
      const collisions = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM pages WHERE lower(slug)=lower(${newSlug}) AND id<>${pageId}::uuid LIMIT 1
      `;
      if (collisions[0]) throw new ConflictException({ code: 'CMS_PAGE_SLUG_ALREADY_EXISTS' });
      const redirectCollisions = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM slug_redirects WHERE entity_type='PAGE' AND lower(old_slug)=lower(${newSlug}) LIMIT 1
      `;
      if (redirectCollisions[0]) throw new ConflictException({ code: 'CMS_PAGE_SLUG_REDIRECT_COLLISION' });
      const oldSlug = page.slug;
      const targetPath = `/public/pages/${newSlug}`;
      await tx.$executeRaw`
        UPDATE slug_redirects SET target_path=${targetPath}
        WHERE entity_type='PAGE' AND target_path=${`/public/pages/${oldSlug}`}
      `;
      await tx.$executeRaw`
        INSERT INTO slug_redirects(entity_type,old_slug,target_path)
        VALUES('PAGE',${oldSlug},${targetPath})
      `;
      await tx.$executeRaw`UPDATE pages SET slug=${newSlug},updated_at=clock_timestamp() WHERE id=${pageId}::uuid`;
      await tx.$executeRaw`
        INSERT INTO outbox_messages(deduplication_key,event_type,event_version,aggregate_type,aggregate_id,payload,status)
        VALUES(${'cms.content.slug_renamed.v1:' + pageId + ':' + oldSlug},'cms.content.slug_renamed.v1',1,'PAGE',${pageId}::uuid,
          ${JSON.stringify({pageId,oldSlug,newSlug,revisionId:currentRevisionId})}::jsonb,'PENDING')
        ON CONFLICT(deduplication_key) DO NOTHING
      `;
      await this.audit.record(tx,{actorType:'HUMAN',actorUserId:actor,action:'CMS_PAGE_SLUG_RENAMED',entityType:'PAGE',entityId:pageId,outcome:'SUCCESS',
        requestId:ctx.requestId,sourceIp:ctx.sourceIp,userAgent:ctx.userAgent,metadata:{oldSlug,newSlug,revisionId:currentRevisionId}});
      return {pageId,oldSlug,slug:newSlug,redirectTo:targetPath};
    });
  }

  async preview(pageId: string, revisionId: string, actor: string, ctx: AuditRequestContext) {
    const rows=await this.prisma.$queryRaw<Array<{template_key:string;slug:string;content_snapshot:unknown}>>`
      SELECT page.template_key,page.slug,revision.content_snapshot FROM pages page
      INNER JOIN page_revisions revision ON revision.page_id=page.id
      WHERE page.id=${pageId}::uuid AND page.template_key='TEAM_DIRECTORY' AND revision.id=${revisionId}::uuid AND revision.publication_state='DRAFT'
    `;
    if(!rows[0]) throw new NotFoundException({code:'CMS_PAGE_REVISION_NOT_FOUND'});
    const snapshot=this.templates.validate(rows[0].template_key,rows[0].content_snapshot);
    await this.audit.record(this.prisma,{actorType:'HUMAN',actorUserId:actor,action:'CMS_PAGE_PREVIEWED',entityType:'PAGE',
      entityId:pageId,outcome:'SUCCESS',requestId:ctx.requestId,sourceIp:ctx.sourceIp,userAgent:ctx.userAgent,metadata:{revisionId}});
    return {slug:rows[0].slug,templateKey:rows[0].template_key,revisionId,
      templateVersion:snapshot.templateVersion,schemaVersion:snapshot.schemaVersion,content:snapshot.content,seo:snapshot.seo??null};
  }

  async publish(pageId:string,expectedRevisionId:string,actor:string,ctx:AuditRequestContext) {
    return this.prisma.$transaction(async tx=>{
      const pages=await tx.$queryRaw<PageRow[]>`SELECT * FROM pages WHERE id=${pageId}::uuid FOR UPDATE`;
      const page=pages[0]; if(!page || page.template_key !== 'TEAM_DIRECTORY') throw new NotFoundException({code:'CMS_PAGE_NOT_FOUND'});
      if(page.current_draft_revision_id!==expectedRevisionId) throw new ConflictException({code:'CMS_PAGE_DRAFT_REVISION_STALE'});
      const revisions=await tx.$queryRaw<Array<{content_snapshot:unknown}>>`
        SELECT content_snapshot FROM page_revisions WHERE id=${expectedRevisionId}::uuid AND page_id=${pageId}::uuid AND publication_state='DRAFT' FOR UPDATE
      `;
      if(!revisions[0]) throw new ConflictException({code:'CMS_PAGE_DRAFT_REVISION_INVALID'});
      this.templates.validate(page.template_key,revisions[0].content_snapshot);
      if(page.published_revision_id) await tx.$executeRaw`
        UPDATE page_revisions SET publication_state='SUPERSEDED' WHERE id=${page.published_revision_id}::uuid AND publication_state='PUBLISHED'
      `;
      await tx.$executeRaw`UPDATE page_revisions SET publication_state='PUBLISHED',published_at=clock_timestamp() WHERE id=${expectedRevisionId}::uuid`;
      await tx.$executeRaw`
        UPDATE pages SET status='PUBLISHED',published_revision_id=${expectedRevisionId}::uuid,current_draft_revision_id=NULL,updated_at=clock_timestamp()
        WHERE id=${pageId}::uuid
      `;
      await this.enqueue(tx,'cms.content.published.v1',pageId,expectedRevisionId,page.slug);
      await this.audit.record(tx,{actorType:'HUMAN',actorUserId:actor,action:'CMS_PAGE_PUBLISHED',entityType:'PAGE',entityId:pageId,outcome:'SUCCESS',
        requestId:ctx.requestId,sourceIp:ctx.sourceIp,userAgent:ctx.userAgent,metadata:{revisionId:expectedRevisionId,templateKey:page.template_key}});
      return {pageId,revisionId:expectedRevisionId,slug:page.slug,status:'PUBLISHED'};
    });
  }

  async unpublish(pageId:string,expectedPublishedRevisionId:string,actor:string,ctx:AuditRequestContext) {
    return this.prisma.$transaction(async tx=>{
      const pages=await tx.$queryRaw<PageRow[]>`SELECT * FROM pages WHERE id=${pageId}::uuid FOR UPDATE`;
      const page=pages[0]; if(!page) throw new NotFoundException({code:'CMS_PAGE_NOT_FOUND'});
      if(page.status!=='PUBLISHED'||page.published_revision_id!==expectedPublishedRevisionId) throw new ConflictException({code:'CMS_PAGE_PUBLISHED_REVISION_STALE'});
      await tx.$executeRaw`UPDATE pages SET status='UNPUBLISHED',updated_at=clock_timestamp() WHERE id=${pageId}::uuid`;
      await this.enqueue(tx,'cms.content.unpublished.v1',pageId,expectedPublishedRevisionId,page.slug);
      await this.audit.record(tx,{actorType:'HUMAN',actorUserId:actor,action:'CMS_PAGE_UNPUBLISHED',entityType:'PAGE',entityId:pageId,outcome:'SUCCESS',
        requestId:ctx.requestId,sourceIp:ctx.sourceIp,userAgent:ctx.userAgent,metadata:{revisionId:expectedPublishedRevisionId}});
      return {pageId,revisionId:expectedPublishedRevisionId,status:'UNPUBLISHED'};
    });
  }

  private async enqueue(tx:Parameters<Parameters<PrismaService['$transaction']>[0]>[0],eventType:string,pageId:string,revisionId:string,slug:string) {
    await tx.$executeRaw`
      INSERT INTO outbox_messages(deduplication_key,event_type,event_version,aggregate_type,aggregate_id,payload,status)
      VALUES(${eventType+':'+pageId+':'+revisionId},${eventType},1,'PAGE',${pageId}::uuid,${JSON.stringify({pageId,revisionId,slug})}::jsonb,'PENDING')
      ON CONFLICT(deduplication_key) DO NOTHING
    `;
  }
  private validateSlug(slug:string) {
    if(!slug||slug.length>180||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new BadRequestException({code:'CMS_PAGE_SLUG_INVALID'});
  }
}
