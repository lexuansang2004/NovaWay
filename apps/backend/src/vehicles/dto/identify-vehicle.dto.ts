import { IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import type { VehicleType } from '../vehicle.entity';

export class IdentifyVehicleDto {
  @IsIn(['car', 'motorbike']) type!: VehicleType;
  @IsOptional() @IsString() @MaxLength(100) model?: string;
  @IsOptional() @Matches(/^oem-(?:honda|yamaha|toyota)-[a-z0-9-]{1,100}$/u) candidate_id?: string;
  @IsOptional() @IsString() @MaxLength(240000) vehicle_photo?: string;
}
