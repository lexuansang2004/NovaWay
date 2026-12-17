import { Module } from '@nestjs/common';
import { AccessDatabase } from '../vehicle-access/access-database';
import { ConnectionsController } from './connections.controller';
import { ConnectionsService } from './connections.service';
import { FriendPresenceUpdates } from './friend-presence-updates';

@Module({providers:[AccessDatabase,ConnectionsService,FriendPresenceUpdates],controllers:[ConnectionsController],exports:[AccessDatabase,ConnectionsService,FriendPresenceUpdates]})
export class ConnectionsModule {}
