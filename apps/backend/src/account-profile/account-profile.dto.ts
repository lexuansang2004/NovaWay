import { IsBoolean, IsInt, IsObject, Min } from 'class-validator';

export class SaveAccountProfileDto {
  @IsInt() @Min(0) expected_revision!: number;
  @IsBoolean() consent!: boolean;
  @IsObject() profile!: Record<string, unknown>;
}
