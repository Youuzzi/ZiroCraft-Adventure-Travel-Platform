import { IsObject, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class CreateCmsPageDto {
  @IsString()
  @MinLength(1)
  @MaxLength(180)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  slug!: string;

  @IsString()
  @Matches(/^(HOME|ABOUT|CONTACT|POLICY|TEAM_DIRECTORY)$/)
  templateKey!: 'HOME' | 'ABOUT' | 'CONTACT' | 'POLICY' | 'TEAM_DIRECTORY';

  @IsObject()
  contentSnapshot!: Record<string, unknown>;
}

export class UpdateCmsPageDraftDto {
  @IsString()
  @Matches(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i)
  expectedRevisionId!: string;

  @IsObject()
  contentSnapshot!: Record<string, unknown>;
}

export class PublishCmsPageDto {
  @IsString()
  @Matches(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i)
  expectedRevisionId!: string;
}

export class UnpublishCmsPageDto {
  @IsString()
  @Matches(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i)
  expectedPublishedRevisionId!: string;
}

export class PreviewCmsPageDto {
  @IsString()
  @Matches(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i)
  revisionId!: string;
}
