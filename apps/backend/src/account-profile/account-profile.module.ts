import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccountProfile } from './account-profile.entity';
import { AccountProfileService } from './account-profile.service';
import { AccountProfileController } from './account-profile.controller';

@Module({ imports: [TypeOrmModule.forFeature([AccountProfile])], providers: [AccountProfileService], controllers: [AccountProfileController] })
export class AccountProfileModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply((_req: Request, res: Response, next: NextFunction) => {
      res.setHeader('Cache-Control', 'no-store'); next();
    }).forRoutes(AccountProfileController);
  }
}
