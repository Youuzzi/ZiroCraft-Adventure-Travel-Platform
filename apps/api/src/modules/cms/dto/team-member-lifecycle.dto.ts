import { IsInt, IsString, IsUUID, MaxLength, Min, MinLength } from 'class-validator';

export class PublishTeamMemberProfileDto {
  @IsUUID()
  expectedRevisionId!: string;
}

export class UnpublishTeamMemberProfileDto {
  @IsUUID()
  expectedPublishedRevisionId!: string;
}

export class ArchiveTeamMemberProfileDto {
  @IsInt()
  @Min(1)
  expectedVersion!: number;

  @IsString()
  @MinLength(10)
  @MaxLength(500)
  reason!: string;
}

export class PreviewTeamMemberProfileDto {
  @IsUUID()
  revisionId!: string;
}
