import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDefined,
  IsOptional,
  IsUUID,
  ValidateNested,
} from 'class-validator';
import { TeamMemberContentDto } from './team-member-content.dto.js';
import { TeamMemberMediaAssociationDto } from './team-member-media-association.dto.js';

export class UpdateTeamMemberProfileDraftDto {
  @IsOptional()
  @IsUUID()
  expectedRevisionId?: string | null;

  @IsDefined()
  @ValidateNested()
  @Type(() => TeamMemberContentDto)
  contentSnapshot!: TeamMemberContentDto;

  @IsDefined()
  @IsArray()
  @ArrayMaxSize(21)
  @ValidateNested({ each: true })
  @Type(() => TeamMemberMediaAssociationDto)
  mediaAssociations!: TeamMemberMediaAssociationDto[];
}
