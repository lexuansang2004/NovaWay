import { Type } from 'class-transformer';
import { RoadVehicleProfileDto } from './road-vehicle-profile.dto';
import { IsIn, IsObject, IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';
import { VehicleType } from '../vehicle.entity';

export class CreateVehicleDto {
  @IsIn(['motorbike', 'car'])
  type!: VehicleType;

  @IsString()
  @MaxLength(20)
  license_plate!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  brand_model?: string;
  @IsOptional() @IsObject() @ValidateNested() @Type(() => RoadVehicleProfileDto)
  road_profile?: RoadVehicleProfileDto;

  @IsOptional() @IsString() @MaxLength(240000)
  vehicle_photo?: string;
}
