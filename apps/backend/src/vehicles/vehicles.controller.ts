import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Optional,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { VehiclesService } from './vehicles.service';
import { CreateVehicleDto } from './dto/create-vehicle.dto';
import { UpdateVehicleDto } from './dto/update-vehicle.dto';
import { toVehicleResponse } from './vehicle.response';
import { loadLocalJourneyPhoto } from './local-journey-photo';
import type { JourneyVehiclePhoto } from '@novaway/shared-types';
import { IdentifyVehicleDto } from './dto/identify-vehicle.dto';
import { VehicleIdentificationService } from './vehicle-identification.service';

interface AuthenticatedRequest extends Request {
  user: { id: string; email: string };
}

@Controller('vehicles')
@UseGuards(JwtAuthGuard)
export class VehiclesController {
  private readonly journeyPhoto = loadLocalJourneyPhoto(process.env.LOCAL_JOURNEY_VEHICLE_PHOTO_FILE);

  constructor(private readonly vehiclesService: VehiclesService, @Optional() private readonly identification?: VehicleIdentificationService) {}

  @Post('identify')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'private, no-store')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 12, ttl: 60_000, getTracker: async request => (request as AuthenticatedRequest).user.id } })
  async identify(@Body() dto: IdentifyVehicleDto) {
    return this.identification?.identify(dto) ?? { matches: [], identified: null, evidence: 'none', sourceStatus: 'none' };
  }

  @Get()
  async findAll(@Req() req: AuthenticatedRequest) {
    const vehicles = await this.vehiclesService.findAllByUser(req.user.id);
    return { vehicles: vehicles.map(toVehicleResponse) };
  }

  @Get(':id/journey-photo')
  @Header('Cache-Control', 'private, no-store')
  async getJourneyPhoto(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<JourneyVehiclePhoto> {
    const vehicle = await this.vehiclesService.findOwnedRoadPhoto(id, req.user.id);
    if (!vehicle) return { brand_model: null, photo: null };
    const configured = this.journeyPhoto?.ownerId === req.user.id && this.journeyPhoto.vehicleId === id ? this.journeyPhoto : null;
    return {
      brand_model: vehicle.brandModel, vehicle_type: vehicle.type, photo: vehicle.roadPhoto ?? configured?.photo ?? null,
      road_profile: vehicle.roadProfile, photo_kind: vehicle.roadPhotoKind,
      overhead_photo: configured?.overheadPhoto, range_profile: configured?.rangeProfile,
    };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(ThrottlerGuard)
  async create(@Req() req: AuthenticatedRequest, @Body() dto: CreateVehicleDto) {
    const vehicle = await this.vehiclesService.create(req.user.id, dto);
    return toVehicleResponse(vehicle);
  }

  @Patch(':id')
  @UseGuards(ThrottlerGuard)
  async update(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: UpdateVehicleDto,
  ) {
    const vehicle = await this.vehiclesService.update(id, req.user.id, dto);
    return toVehicleResponse(vehicle);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(ThrottlerGuard)
  async remove(@Req() req: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.vehiclesService.remove(id, req.user.id);
  }

  @Post(':id/activate')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ThrottlerGuard)
  async activate(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const vehicle = await this.vehiclesService.activate(id, req.user.id);
    return { id: vehicle.id, is_active: vehicle.isActive };
  }
}
