import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserEntity } from '../database/entities/user.entity.js';
import { UserIdentityEntity } from '../database/entities/user-identity.entity.js';
import { UserPreferenceEntity } from '../database/entities/user-preference.entity.js';
import { UserPolicy } from './user.policy.js';
import { UsersController } from './users.controller.js';
import { UsersRepository } from './users.repository.js';
import { UsersService } from './users.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      UserEntity,
      UserIdentityEntity,
      UserPreferenceEntity,
    ]),
  ],
  controllers: [UsersController],
  providers: [UsersRepository, UsersService, UserPolicy],
  exports: [UsersRepository, UsersService, UserPolicy],
})
export class UsersModule {}
