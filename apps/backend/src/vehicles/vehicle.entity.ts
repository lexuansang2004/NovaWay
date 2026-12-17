import { Column, CreateDateColumn, DeleteDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

import type { RoadVehicleProfile } from '@novaway/shared-types';

export type VehicleType = 'motorbike' | 'car';

// Matches docs/DATA_MODEL.md §2.2 (migration: 1721260000002-CreateVehiclesTable).
@Entity('vehicles')
export class Vehicle {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @Column({ type: 'enum', enum: ['motorbike', 'car'], enumName: 'vehicle_type' })
  type!: VehicleType;

  @Column({ name: 'license_plate', type: 'varchar', length: 20 })
  licensePlate!: string;

  @Column({ name: 'brand_model', type: 'varchar', length: 100, nullable: true })
  brandModel!: string | null;

  @Column({ name: 'is_active', type: 'boolean', default: false })
  isActive!: boolean;

  @Column({ name: 'road_profile', type: 'jsonb', nullable: true })
  roadProfile?: RoadVehicleProfile | null;

  @Column({ name: 'road_photo', type: 'text', nullable: true, select: false })
  roadPhoto?: string | null;

  @Column({ name: 'road_photo_kind', type: 'varchar', length: 12, nullable: true })
  roadPhotoKind?: 'captured' | 'reference' | null;

  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamptz' })
  deletedAt?: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
