import { IsString, Matches, MaxLength, Min, IsInt, IsUUID } from 'class-validator';

export class CreateRefundPayoutExceptionProofIntentDto {
  @IsString()
  @MaxLength(255)
  originalFilename!: string;

  @IsString()
  @Matches(/^(image\/jpeg|image\/png|application\/pdf)$/)
  mimeType!: string;

  @IsInt()
  @Min(1)
  sizeBytes!: number;

  @IsString()
  @Matches(/^[a-f0-9]{64}$/i)
  checksumSha256!: string;
}
