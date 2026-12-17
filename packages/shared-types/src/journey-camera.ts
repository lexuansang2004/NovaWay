export interface JourneyRangeProfile {
  camera_hash: string;
  frame_width: number;
  frame_height: number;
  screen_angle: 0 | 90 | 180 | 270;
  zoom: number | null;
  beta: number;
  gamma: number;
  ground: { near: number; far: number; width: number; cameraHeight: number; frontOffset: number };
  corners: Array<{ x: number; y: number }>;
}

export interface RoadVehicleProfile {
  variant?: string;
  model_code?: string;
  model_year?: number;
  color?: string;
  color_hex?: string;
  length_mm?: number;
  width_mm?: number;
  height_mm?: number;
  displacement_cc?: number;
  engine?: string;
  catalog_id?: string;
  source_url?: string;
  geometry_confirmed?: boolean;
  photo_view?: 'standard' | 'overhead';
  scene_style?: 'compass-3d' | 'photo';
}

export interface JourneyVehiclePhoto {
  brand_model: string | null;
  vehicle_type?: 'car' | 'motorbike';
  photo: string | null;
  overhead_photo?: string;
  range_profile?: JourneyRangeProfile;
  road_profile?: RoadVehicleProfile | null;
  photo_kind?: 'captured' | 'reference' | null;
}

