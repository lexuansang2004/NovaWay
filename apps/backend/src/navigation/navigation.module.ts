import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { VehiclesModule } from '../vehicles/vehicles.module';
import { VehicleAuthorizationModule } from '../vehicle-authorization/vehicle-authorization.module';
import { VehicleAccessModule } from '../vehicle-access/vehicle-access.module';
import { NavigationController } from './navigation.controller';
import { NavigationService } from './navigation.service';
import { NAVIGATION_PROVIDER } from './navigation-provider';
import { HereNavigationProvider } from './here-navigation.provider';
@Module({ imports: [ConfigModule, VehiclesModule, VehicleAuthorizationModule, VehicleAccessModule], controllers: [NavigationController], providers: [NavigationService,
  { provide: NAVIGATION_PROVIDER, inject: [ConfigService], useFactory: (config: ConfigService) => new HereNavigationProvider(config.get<string>('LOCAL_NAVIGATION_GATEWAY_TOKEN') ?? '') },
] })
export class NavigationModule {}
