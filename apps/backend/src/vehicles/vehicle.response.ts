import { Vehicle } from './vehicle.entity';

export function toVehicleResponse(vehicle: Vehicle) {
  return {
    id: vehicle.id,
    type: vehicle.type,
    license_plate: vehicle.licensePlate,
    brand_model: vehicle.brandModel,
    is_active: vehicle.isActive,
    ...(vehicle.roadProfile ? { road_profile: vehicle.roadProfile } : {}),
    ...(vehicle.roadPhotoKind ? { photo_kind: vehicle.roadPhotoKind } : {}),
  };
}
