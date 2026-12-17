import type { JourneyVehiclePhoto, RoadVehicleProfile, VehicleIdentityResult } from '@novaway/shared-types';
import { ApiError, apiClient } from '@/lib/apiClient';
import { getToken } from '@/services/authService';

export type VehicleType = 'motorbike' | 'car';

export interface Vehicle {
  id: string;
  type: VehicleType;
  license_plate: string;
  brand_model: string | null;
  is_active: boolean;
  road_profile?: RoadVehicleProfile;
  photo_kind?: 'captured' | 'reference';
}

export interface VehicleInput {
  type: VehicleType;
  license_plate: string;
  brand_model?: string;
  road_profile?: RoadVehicleProfile;
  vehicle_photo?: string;
}

function requireToken(): string {
  const token = getToken();
  if (!token) {
    throw new Error('Chưa đăng nhập.');
  }
  return token;
}

export async function getJourneyVehiclePhoto(id: string, signal: AbortSignal): Promise<JourneyVehiclePhoto> {
  return apiClient.get('/vehicles/' + encodeURIComponent(id) + '/journey-photo', requireToken(), { signal });
}

export async function identifyVehicle(input: { type: VehicleType } & ({ model: string; candidate_id?: string } | { vehicle_photo: string }), signal: AbortSignal) {
  const check = () => {
    signal.throwIfAborted();
    return apiClient.post<VehicleIdentityResult>('/vehicles/identify', input, requireToken(), { signal });
  };
  try { return await check(); }
  catch (error) {
    if (!('vehicle_photo' in input) || !(error instanceof ApiError) ||
      !['DOCUMENT_PROCESSOR_BUSY', 'VEHICLE_PHOTO_LOOKUP_BUSY'].includes(error.errorCode)) throw error;
    await new Promise(resolve => setTimeout(resolve, 1200));
    return check();
  }
}

export async function listVehicles(): Promise<Vehicle[]> {
  const { vehicles } = await apiClient.get<{ vehicles: Vehicle[] }>('/vehicles', requireToken());
  return vehicles;
}

export function createVehicle(input: VehicleInput): Promise<Vehicle> {
  return apiClient.post<Vehicle>('/vehicles', input, requireToken());
}

export function updateVehicle(id: string, input: Partial<VehicleInput>): Promise<Vehicle> {
  return apiClient.patch<Vehicle>(`/vehicles/${id}`, input, requireToken());
}

export function deleteVehicle(id: string): Promise<void> {
  return apiClient.delete<void>(`/vehicles/${id}`, requireToken());
}

export function activateVehicle(id: string): Promise<{ id: string; is_active: boolean }> {
  return apiClient.post(`/vehicles/${id}/activate`, undefined, requireToken());
}
