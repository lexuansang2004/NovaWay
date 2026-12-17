import { Type } from 'class-transformer';
import { IsDefined, IsISO8601, IsNumber, IsObject, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateIf, ValidateNested } from 'class-validator';
export class NavigationPointDto {
  @IsNumber() @Min(-90) @Max(90) lat!: number;
  @IsNumber() @Min(-180) @Max(180) lng!: number;
}
export class DestinationSearchDto {
  @IsUUID() trip_id!: string;
  @IsString() @MinLength(3) @MaxLength(160) query!: string;
  @ValidateIf((_object, value) => value !== undefined) @IsObject() @ValidateNested() @Type(() => NavigationPointDto) at?: NavigationPointDto;
}
export class NavigationRouteDto {
  @IsUUID() trip_id!: string;
  @IsDefined() @IsObject() @ValidateNested() @Type(() => NavigationPointDto) origin!: NavigationPointDto;
  @IsDefined() @IsObject() @ValidateNested() @Type(() => NavigationPointDto) destination!: NavigationPointDto;
  @IsNumber() @Min(0) @Max(150) origin_accuracy_m!: number;
  @IsISO8601() origin_timestamp!: string;
}
