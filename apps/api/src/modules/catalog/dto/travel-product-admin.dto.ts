import { IsIn, IsObject, IsString, IsUUID, Matches, MaxLength } from 'class-validator';

const slugPattern = /^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/;

export class CreateTravelProductDto {
  @IsString()
  @Matches(slugPattern)
  @MaxLength(180)
  slug!: string;

  @IsIn(['OPEN_TRIP', 'PRIVATE_TRIP'])
  participationType!: 'OPEN_TRIP' | 'PRIVATE_TRIP';

  @IsObject()
  contentSnapshot!: Record<string, unknown>;
}

export class UpdateTravelProductDraftDto {
  @IsUUID()
  expectedRevisionId!: string;

  @IsObject()
  contentSnapshot!: Record<string, unknown>;
}

export class ReviewTravelProductRevisionDto {
  @IsUUID()
  revisionId!: string;
}
