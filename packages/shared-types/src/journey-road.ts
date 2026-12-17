/** Point offsets refer to the route polyline. The end offset is exclusive for road edges. */
export interface HereRouteSpeed {
  from_offset: number;
  to_offset: number;
  kmh: number;
}
