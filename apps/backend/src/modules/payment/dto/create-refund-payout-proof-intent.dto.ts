import { IsInt, IsString, Matches, MaxLength, Min } from 'class-validator';

export class CreateRefundPayoutProofIntentDto {
  @IsString()
  @MaxLength(255)
  originalFilename!: string;

  @IsString()
  @Matches(/^(image\/jpeg|image\/png)$/)
  mimeType!: string;

  @IsInt()
  @Min(1)
  sizeBytes!: number;

  @IsString()
  @Matches(/^[a-f0-9]{64}$/i)
  checksumSha256!: string;
}
