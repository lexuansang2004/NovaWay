import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';

export class RoadVehicleProfileDto {
  @IsOptional() @IsString() @MaxLength(60) variant?: string;
  @IsOptional() @IsString() @MaxLength(30) model_code?: string;
  @IsOptional() @IsInt() @Min(1980) @Max(2100) model_year?: number;
  @IsOptional() @IsString() @MaxLength(60) color?: string;
  @IsOptional() @Matches(/^#[0-9a-f]{6}$/i) color_hex?: string;
  @IsOptional() @IsInt() @Min(600) @Max(12000) length_mm?: number;
  @IsOptional() @IsInt() @Min(300) @Max(3000) width_mm?: number;
  @IsOptional() @IsInt() @Min(400) @Max(4000) height_mm?: number;
  @IsOptional() @IsInt() @Min(1) @Max(10000) displacement_cc?: number;
  @IsOptional() @IsString() @MaxLength(80) engine?: string;
  @IsOptional() @Matches(/^(?:yamaha-nouvo-gp-2015|yamaha-janus-125-2024|vinfast-(?:evo-grand(?:-lite)?|vf3)|oem-(?:honda|yamaha|toyota)-[a-z0-9-]{1,100})$/u)
  catalog_id?: string;
  @IsOptional() @IsString() @MaxLength(220) source_url?: string;
  @IsOptional() @IsBoolean() geometry_confirmed?: boolean;
  @IsOptional() @IsIn(['standard', 'overhead']) photo_view?: 'standard' | 'overhead';
  @IsOptional() @IsIn(['compass-3d', 'photo']) scene_style?: 'compass-3d' | 'photo';
}

