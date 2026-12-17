import { Injectable } from '@nestjs/common';
import { Subject } from 'rxjs';

@Injectable()
export class FriendPresenceUpdates {
  private readonly viewers = new Subject<string[]>();
  readonly changes = this.viewers.asObservable();

  publish(viewerIds: string[]): void {
    if (viewerIds.length) this.viewers.next(viewerIds);
  }
}
