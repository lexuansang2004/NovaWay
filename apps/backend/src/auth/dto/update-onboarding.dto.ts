import { IsIn, IsString, MaxLength, ValidateIf } from 'class-validator';

export class UpdateOnboardingDto {
  @IsIn(['dismiss', 'accept'])
  action!: 'dismiss' | 'accept';

  @ValidateIf((body: UpdateOnboardingDto) => body.action === 'accept' || body.terms_version !== undefined)
  @IsString()
  @MaxLength(32)
  terms_version?: string;
}
