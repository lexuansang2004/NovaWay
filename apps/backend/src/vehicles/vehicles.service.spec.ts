import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { VehiclesService } from './vehicles.service';
import { Vehicle } from './vehicle.entity';
import type { DocumentProcessor } from '../vehicle-access/document-processor';

describe('VehiclesService', () => {
  let service: VehiclesService;
  let repo: jest.Mocked<Repository<Vehicle>>;

  const buildVehicle = (overrides: Partial<Vehicle> = {}): Vehicle => ({
    id: 'vehicle-id',
    userId: 'owner-id',
    type: 'motorbike',
    licensePlate: '59A-12345',
    brandModel: 'Honda SH',
    isActive: false,
    createdAt: new Date('2026-07-18T13:00:00.000Z'),
    ...overrides,
  });

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VehiclesService,
        {
          provide: getRepositoryToken(Vehicle),
          useValue: {
            find: jest.fn(),
            findOneBy: jest.fn(),
            create: jest.fn((data) => data),
            save: jest.fn(),
            update: jest.fn(),
            manager: { transaction: jest.fn() },
          },
        },
      ],
    }).compile();

    service = module.get(VehiclesService);
    repo = module.get(getRepositoryToken(Vehicle));
  });

  it('persists the processed image instead of the original or an unprocessed image', async () => {
    const process = jest.fn().mockResolvedValue(Buffer.from('processed'));
    const withProcessor = new VehiclesService(repo, { process } as DocumentProcessor);
    repo.save.mockImplementation(async value => value as Vehicle);
    const input = { type: 'motorbike' as const, license_plate: '00TEST', vehicle_photo: 'data:image/jpeg;base64,/9j/AA==' };
    const result = await withProcessor.create('owner-id', input);
    expect(process).toHaveBeenCalledWith('/9j/AA==');
    expect(result).toMatchObject({ roadPhoto: 'data:image/png;base64,cHJvY2Vzc2Vk', roadPhotoKind: 'captured' });
    repo.save.mockClear();
    process.mockRejectedValueOnce(new Error('Image not permitted'));
    await expect(withProcessor.create('owner-id', input)).rejects.toThrow('Image not permitted');
    expect(repo.save).not.toHaveBeenCalled();
    await expect(withProcessor.create('owner-id', { ...input, road_profile: { geometry_confirmed: true } })).rejects.toThrow();
    expect(repo.save).not.toHaveBeenCalled();
  });

  describe('findAllByUser', () => {
    it('only returns vehicles belonging to the given user', async () => {
      repo.find.mockResolvedValue([buildVehicle()]);

      const result = await service.findAllByUser('owner-id');

      expect(repo.find).toHaveBeenCalledWith({ where: { userId: 'owner-id' } });
      expect(result).toHaveLength(1);
    });
  });

  describe('update', () => {
    it('applies only the provided fields for the owner', async () => {
      const vehicle = buildVehicle();
      repo.findOneBy.mockResolvedValue(vehicle);
      repo.update.mockResolvedValue({ affected: 1, raw: [], generatedMaps: [] });

      const result = await service.update('vehicle-id', 'owner-id', { brand_model: 'Winner X' });

      expect(result.brandModel).toBe('Winner X');
      expect(result.licensePlate).toBe('59A-12345');
    });

    it('rejects with 403 NOT_VEHICLE_OWNER when the vehicle belongs to another user', async () => {
      repo.findOneBy.mockResolvedValue(buildVehicle({ userId: 'owner-id' }));

      await expect(
        service.update('vehicle-id', 'someone-else-id', { brand_model: 'Winner X' }),
      ).rejects.toThrow(ForbiddenException);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('rejects with 404 when the vehicle does not exist', async () => {
      repo.findOneBy.mockResolvedValue(null);

      await expect(
        service.update('missing-id', 'owner-id', { brand_model: 'Winner X' }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('remove', () => {
    function managerFor(vehicle: Vehicle, activeTrip = false, openAccess: unknown[] = []) {
      const manager = {
        findOne: jest.fn().mockResolvedValue(vehicle),
        existsBy: jest.fn().mockResolvedValue(activeTrip),
        update: jest.fn(),
        query: jest.fn().mockResolvedValueOnce(openAccess),
      };
      (repo.manager.transaction as jest.Mock).mockImplementation(async cb => cb(manager));
      return manager;
    }

    it('archives and clears the current selection and photo without deleting referenced history', async () => {
      const manager = managerFor(buildVehicle({ isActive: true }));
      await service.remove('vehicle-id', 'owner-id');
      expect(manager.query).toHaveBeenCalledWith('DELETE FROM account_vehicle_selections WHERE vehicle_id = $1', ['vehicle-id']);
      expect(manager.update).toHaveBeenCalledWith(Vehicle, 'vehicle-id',
        { deletedAt: expect.any(Date), isActive: false, roadPhoto: null, roadPhotoKind: null });
    });

    it('rejects an active trip or active access and changes no records', async () => {
      const trip = managerFor(buildVehicle(), true);
      await expect(service.remove('vehicle-id', 'owner-id')).rejects.toThrow(ConflictException);
      expect(trip.update).not.toHaveBeenCalled();
      const access = managerFor(buildVehicle(), false, [{ exists: 1 }]);
      await expect(service.remove('vehicle-id', 'owner-id')).rejects.toThrow(ConflictException);
      expect(access.update).not.toHaveBeenCalled();
    });

    it('supports a retry by the owner and rejects a different owner', async () => {
      const manager = managerFor(buildVehicle({ deletedAt: new Date() }));
      await expect(service.remove('vehicle-id', 'owner-id')).resolves.toBeUndefined();
      await expect(service.remove('vehicle-id', 'someone-else-id')).rejects.toThrow(ForbiddenException);
      expect(manager.update).not.toHaveBeenCalled();
    });
  });

  describe('activate', () => {
    it('deactivates the user\'s other vehicles before activating this one', async () => {
      const vehicle = buildVehicle({ isActive: false });
      repo.findOneBy.mockResolvedValue(vehicle);

      const managerUpdate = jest.fn();
      const managerSave = jest.fn(async (v: Vehicle) => v);
      (repo.manager.transaction as jest.Mock).mockImplementation(async (cb) =>
        cb({ update: managerUpdate, save: managerSave, findOne: jest.fn().mockResolvedValue(vehicle) }),
      );

      const result = await service.activate('vehicle-id', 'owner-id');

      expect(managerUpdate).toHaveBeenCalledWith(
        Vehicle,
        { userId: 'owner-id', isActive: true, deletedAt: expect.anything() },
        { isActive: false },
      );
      expect(result.isActive).toBe(true);
    });

    it('rejects with 403 for a vehicle owned by another user', async () => {
      repo.findOneBy.mockResolvedValue(buildVehicle({ userId: 'owner-id' }));

      await expect(service.activate('vehicle-id', 'someone-else-id')).rejects.toThrow(
        ForbiddenException,
      );
      expect(repo.manager.transaction).not.toHaveBeenCalled();
    });
  });
});
