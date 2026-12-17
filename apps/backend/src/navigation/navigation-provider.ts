import type { HereRouteSpeed } from '@novaway/shared-types';

export interface NavPoint { lat: number; lng: number }
export interface NavStep { offset: number; action: string; direction: string; instruction: string }
export interface NavRoute {
  id: string; distance_m: number; duration_seconds: number; polyline: [number, number][]; steps: NavStep[];
  here_speed_limits?: HereRouteSpeed[];
}
export interface NavPlace { id: string; label: string; position: NavPoint }
export interface NavPlan { provider: 'here'; transport_mode: 'car' | 'scooter'; traffic_used: false; routes: NavRoute[] }
export const NAVIGATION_PROVIDER = Symbol('NAVIGATION_PROVIDER');
export interface NavigationProvider {
  destinations(query: string, at?: NavPoint): Promise<NavPlace[]>;
  routes(mode: 'car' | 'scooter', origin: NavPoint, destination: NavPoint): Promise<NavPlan>;
}
