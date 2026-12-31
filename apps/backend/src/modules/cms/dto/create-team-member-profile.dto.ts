import { Type } from 'class-transformer';
import {
  IsDefined,
  IsIn,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { TeamMemberContentDto } from './team-member-content.dto.js';

export class CreateTeamMemberProfileDto {
  @IsString()
  @MinLength(1)
  @MaxLength(180)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  slug!: string;

  @IsIn(['GUIDE', 'ASSISTANT', 'PORTER', 'DOCUMENTER', 'ADMIN'])
  categoryCode!: 'GUIDE' | 'ASSISTANT' | 'PORTER' | 'DOCUMENTER' | 'ADMIN';

  @IsDefined()
  @ValidateNested()
  @Type(() => TeamMemberContentDto)
  contentSnapshot!: TeamMemberContentDto;
}
