import { Module } from '@nestjs/common';
import { ConnectionsModule } from '../connections/connections.module';
import { DiscoveryService } from './discovery.service';
import { DiscoveryController } from './discovery.controller';
import { AgreementsService } from './agreements.service';
import { AgreementsController } from './agreements.controller';
import { AgreementVault } from './agreement-vault';
import { DocumentProcessor,LocalDocumentProcessor } from './document-processor';
import { VehicleUseService } from './vehicle-use.service';
import { VehicleUseController } from './vehicle-use.controller';
@Module({imports:[ConnectionsModule],providers:[DiscoveryService,AgreementsService,AgreementVault,VehicleUseService,{provide:DocumentProcessor,useClass:LocalDocumentProcessor}],controllers:[DiscoveryController,AgreementsController,VehicleUseController],exports:[DiscoveryService,AgreementsService,VehicleUseService]})
export class VehicleAccessModule{}
