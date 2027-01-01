import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { ALL_ENTITIES } from './entities/index.js';
import { InitAuthAndFamilies1766290000000 } from './migrations/1766290000000-InitAuthAndFamilies.js';
import { AddRbacAndMenuAccess1766300000000 } from './migrations/1766300000000-AddRbacAndMenuAccess.js';
import { AddUsersAndFamiliesMenuModules1766310000000 } from './migrations/1766310000000-AddUsersAndFamiliesMenuModules.js';
import { AddDefaultRoleFlag1766320000000 } from './migrations/1766320000000-AddDefaultRoleFlag.js';
import { AddPermissionActions1766330000000 } from './migrations/1766330000000-AddPermissionActions.js';
import { AddDataDict1766340000000 } from './migrations/1766340000000-AddDataDict.js';
import { AddDiaryMenuModule1766350000000 } from './migrations/1766350000000-AddDiaryMenuModule.js';
import { AddGiftLedgerMenuModule1766360000000 } from './migrations/1766360000000-AddGiftLedgerMenuModule.js';
import { AddGalleryModule1766370000000 } from './migrations/1766370000000-AddGalleryModule.js';
import { AddPasswordBookMenuModule1766380000000 } from './migrations/1766380000000-AddPasswordBookMenuModule.js';
import { AddDevPlanMenuModule1766390000000 } from './migrations/1766390000000-AddDevPlanMenuModule.js';

const databaseUrl = process.env.DATABASE_URL;
const ssl = process.env.DB_SSL === 'true' || process.env.DB_SSL === '1';

export const AppDataSource = new DataSource({
  type: 'postgres',
  ...(databaseUrl
    ? { url: databaseUrl }
    : {
        host: process.env.DB_HOST ?? 'localhost',
        port: Number(process.env.DB_PORT ?? 5432),
        username: process.env.DB_USER ?? 'postgres',
        password: process.env.DB_PASSWORD ?? 'postgres',
        database: process.env.DB_NAME ?? 'the_milky_way',
      }),
  ssl: ssl ? { rejectUnauthorized: false } : false,
  entities: ALL_ENTITIES,
  migrations: [
    InitAuthAndFamilies1766290000000,
    AddRbacAndMenuAccess1766300000000,
    AddUsersAndFamiliesMenuModules1766310000000,
    AddDefaultRoleFlag1766320000000,
    AddPermissionActions1766330000000,
    AddDataDict1766340000000,
    AddDiaryMenuModule1766350000000,
    AddGiftLedgerMenuModule1766360000000,
    AddGalleryModule1766370000000,
    AddPasswordBookMenuModule1766380000000,
    AddDevPlanMenuModule1766390000000,
  ],
  synchronize: false,
  logging: process.env.DB_LOGGING === 'true',
});
