import { Armchair, Bike, BusFront, CarFront, Navigation2, Octagon, PawPrint, Truck, UserRound, type LucideIcon } from 'lucide-react';
import { formatBoxRange, type GroundCalibration } from '@/services/roadGroundRange';
import { roadGroups, visibleRoadItems } from '@/services/roadObjectPresentation';
import type { RoadHeading } from '@/services/roadHeading';
import type { RoadObject, RoadObjectKind } from '@/services/roadObjectDetector';
import type { JourneyVehiclePhoto } from '@novaway/shared-types';
import { useEffect, useState } from 'react';
import { transparentVehiclePhoto } from '@/services/vehicleCutout';
import { RoadVehicleModel } from './RoadVehicleModel';

const symbols: Record<RoadObjectKind, LucideIcon> = {
  person: UserRound,
  bicycle: Bike,
  motorcycle: Bike,
  car: CarFront,
  bus: BusFront,
  truck: Truck,
  dog: PawPrint,
  cat: PawPrint,
  chair: Armchair,
  bench: Armchair,
  'potted plant': Armchair,
  backpack: Armchair,
  suitcase: Armchair,
  'fire hydrant': Armchair,
  'stop sign': Octagon,
  'traffic light': Octagon,
};

interface RoadScanSceneProps {
  speed: string;
  speedSource: string;
  vehicle: JourneyVehiclePhoto | null;
  ground: GroundCalibration | null;
  heading: RoadHeading | null;
  compassPermission: boolean;
  onCompass: () => void;
  compassNotice: string;
  frame: { width: number; height: number; objects: RoadObject[] } | null;
}

const headingSources = { absolute: 'Cảm biến', magnetic: 'La bàn từ', gps: 'Hướng GPS' };

export function RoadScanScene({ speed, speedSource, vehicle, frame, ground, heading,
  compassPermission, onCompass, compassNotice }: RoadScanSceneProps) {
  const degrees = heading ? Math.round(heading.degrees) % 360 + '°' : '—';
  const headingLabel = heading ? headingSources[heading.source] + ' · ' + degrees : compassNotice || 'Chưa có hướng';
  const color = vehicle?.road_profile?.color_hex;
  const showModel = !!vehicle && (vehicle.road_profile?.scene_style === 'compass-3d' ||
    (vehicle.road_profile?.scene_style !== 'photo' && (vehicle.road_profile?.photo_view === 'overhead' || !!vehicle.overhead_photo || (vehicle.photo_kind === 'captured' && !!vehicle.photo))));
  const photo = showModel ? null : vehicle?.photo;
  const [cutout, setCutout] = useState<{ original: string; transparent: string } | null>(null);
  useEffect(() => {
    if (!photo) return;
    let current = true;
    void transparentVehiclePhoto(photo).then(transparent => {
      if (current) setCutout({ original: photo, transparent });
    }).catch(() => {});
    return () => { current = false; };
  }, [photo]);
  const cutoutImage = cutout?.original === photo ? cutout?.transparent : undefined;
  const vehicleImage = cutoutImage;
  const symbolStyle = color && /^#[0-9a-f]{6}$/i.test(color) ? { color } : undefined;
  const needleStyle = { ...symbolStyle, transform: 'rotate(' + (heading?.degrees ?? 0) + 'deg)' };
  const headingDial = <><span aria-hidden="true">B</span>{heading &&
    <Navigation2 aria-hidden="true" className="road-scan-heading-needle" style={needleStyle}
      data-testid="road-scan-heading-needle" />}<strong>{degrees}</strong></>;
  return <div className="road-scan-scene" aria-label="Sơ đồ quét từ camera" data-testid="road-scan-scene">
    {compassPermission && !heading ?
      <button type="button" className="road-scan-heading" title={headingLabel} aria-label="Bật la bàn" onClick={onCompass}>{headingDial}</button> :
      <div className="road-scan-heading" title={headingLabel} aria-label={headingLabel}>{headingDial}</div>}
    <div className="road-scan-speed">
      <span className="road-scan-speed-reading" aria-label="Tốc độ hành trình" data-testid="road-camera-speed">
        {speed} <small>km/h</small>
      </span>
      <span className="road-scan-speed-source">{speedSource}</span>
    </div>
    <div className="road-scan-lane" aria-hidden="true" />
    {frame && <div className="road-scan-objects" aria-label="Vị trí tương đối trong khung hình"
      data-testid="road-scan-overlay" data-object-count={frame.objects.length}>
      {visibleRoadItems(frame, ground).map(({ object, group, estimate }, index) => {
        const { kind, label, x, y, width, height } = object;
        const Symbol = symbols[kind];
        const left = 12 + 76 * (x + width / 2) / frame.width;
        const top = 8 + 80 * (y + height) / frame.height;
        return <div key={index} className="road-scan-object" style={{ left: left + '%', top: top + '%' }}>
          <Symbol aria-hidden="true" style={{ color: roadGroups[group].color }} />
          <span>{group === 'signs' ? 'Camera · ' : ''}{label}</span>
          {estimate && <span className="road-scan-range" data-testid="road-scan-range">{ground?.estimatedMount ? 'Ước tính · ' : ''}{formatBoxRange(estimate)}</span>}
        </div>;
      })}
    </div>}
    <figure className="road-scan-vehicle" aria-label={vehicle?.brand_model || 'Xe trong chuyến'}
      data-testid="road-camera-own-vehicle">
      {showModel && vehicle ? <RoadVehicleModel vehicle={vehicle} heading={heading?.degrees ?? 0} />
        : vehicleImage ? <img src={vehicleImage} className="road-scan-cutout"
          alt={vehicle?.brand_model || 'Xe trong chuyến'} />
        : <Navigation2 className="road-scan-vehicle-placeholder" aria-hidden="true" style={symbolStyle} />}
    </figure>
  </div>;
}
