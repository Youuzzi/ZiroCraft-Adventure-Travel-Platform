import { ArrayMaxSize, ArrayMinSize, IsArray, IsObject, IsUUID } from 'class-validator';

export class ReorderTeamMemberProfilesDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @IsUUID('4', { each: true })
  orderedProfileIds!: string[];

  @IsObject()
  expectedVersions!: Record<string, number>;
}
