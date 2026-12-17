import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Vehicle } from './vehicle.entity';
import { VehiclesController } from './vehicles.controller';
import { VehiclesService } from './vehicles.service';
import { DocumentProcessor, LocalDocumentProcessor } from '../vehicle-access/document-processor';
import { VehicleIdentificationService } from './vehicle-identification.service';
import { VehicleManufacturerCatalog } from './vehicle-manufacturer-catalog';

@Module({
  imports: [TypeOrmModule.forFeature([Vehicle])],
  controllers: [VehiclesController],
  providers: [VehiclesService, VehicleIdentificationService, VehicleManufacturerCatalog, { provide: DocumentProcessor, useClass: LocalDocumentProcessor }],
  exports: [VehiclesService],
})
export class VehiclesModule {}
