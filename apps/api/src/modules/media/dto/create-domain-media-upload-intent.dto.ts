import { IsInt, IsString, Max, MaxLength, Min, MinLength, Matches } from 'class-validator';

export class CreateDomainMediaUploadIntentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  originalFilename!: string;

  @IsString()
  @Matches(/^image\/(jpeg|png)$/)
  mimeType!: string;

  @IsInt()
  @Min(1)
  @Max(10485760)
  sizeBytes!: number;

  @IsString()
  @Matches(/^[a-f0-9]{64}$/i)
  checksumSha256!: string;
}
