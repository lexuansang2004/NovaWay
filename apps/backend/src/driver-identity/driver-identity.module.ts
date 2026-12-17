import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsersModule } from '../users/users.module';
import { VehiclesModule } from '../vehicles/vehicles.module';
import { DriverFaceProfile } from './driver-face-profile.entity';
import { DriverProfileService } from './driver-profile.service';
import { DriverProfileController } from './driver-profile.controller';
import { FaceExtractor, LocalFaceExtractor } from './local-face-extractor';
import { LocalTripStartController } from './local-trip-start.controller';
import { LocalTripStartService } from './local-trip-start.service';
import { VehicleAccessModule } from '../vehicle-access/vehicle-access.module';

@Module({
  imports: [TypeOrmModule.forFeature([DriverFaceProfile]), UsersModule, VehiclesModule, VehicleAccessModule],
  controllers: [DriverProfileController, LocalTripStartController],
  providers: [DriverProfileService, LocalTripStartService, { provide: FaceExtractor, useClass: LocalFaceExtractor }],
  exports: [DriverProfileService],
})
export class DriverIdentityModule {}
