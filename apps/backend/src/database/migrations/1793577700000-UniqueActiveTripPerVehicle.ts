import { MigrationInterface, QueryRunner } from 'typeorm';

export class UniqueActiveTripPerVehicle1793577700000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    // Fail on existing conflicts; never end/delete a trip to force migration success.
    await runner.query("CREATE UNIQUE INDEX uniq_trips_active_per_vehicle ON trips(vehicle_id) WHERE status = 'active'");
  }
  async down(runner: QueryRunner): Promise<void> {
    await runner.query('DROP INDEX uniq_trips_active_per_vehicle');
  }
}
