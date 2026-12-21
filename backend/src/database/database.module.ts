import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import type { AppEnv } from '../config/env.schema.js';
import { ALL_ENTITIES } from './entities/index.js';
import { InitAuthAndFamilies1766290000000 } from './migrations/1766290000000-InitAuthAndFamilies.js';
import { AddRbacAndMenuAccess1766300000000 } from './migrations/1766300000000-AddRbacAndMenuAccess.js';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppEnv, true>) => {
        const databaseUrl = config.get('DATABASE_URL', { infer: true });
        const ssl = config.get('DB_SSL', { infer: true });
        const logging = config.get('DB_LOGGING', { infer: true });
        const migrationsRun = config.get('DB_MIGRATIONS_RUN', { infer: true });
        const poolSize = config.get('DB_POOL_MAX', { infer: true });

        return {
          type: 'postgres' as const,
          ...(databaseUrl
            ? { url: databaseUrl }
            : {
                host: config.get('DB_HOST', { infer: true }),
                port: config.get('DB_PORT', { infer: true }),
                username: config.get('DB_USER', { infer: true }),
                password: config.get('DB_PASSWORD', { infer: true }),
                database: config.get('DB_NAME', { infer: true }),
              }),
          ssl: ssl ? { rejectUnauthorized: false } : false,
          entities: ALL_ENTITIES,
          migrations: [InitAuthAndFamilies1766290000000, AddRbacAndMenuAccess1766300000000],
          migrationsRun,
          synchronize: false,
          logging,
          extra: {
            max: poolSize,
          },
        };
      },
    }),
  ],
})
export class DatabaseModule {}
