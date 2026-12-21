import 'reflect-metadata';
import { PasswordHasher } from '@nestjs/authentication';
import { AppDataSource } from './data-source.js';
import { UserEntity } from './entities/user.entity.js';

async function seed(): Promise<void> {
  const username = (process.env.SEED_ADMIN_USERNAME ?? 'admin')
    .trim()
    .toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  const nickname = (process.env.SEED_ADMIN_NICKNAME ?? '系统管理员').trim();

  if (!password || password.length < 8) {
    throw new Error(
      'SEED_ADMIN_PASSWORD must be provided and at least 8 characters long.',
    );
  }

  await AppDataSource.initialize();
  try {
    const repo = AppDataSource.getRepository(UserEntity);
    const existing = await repo.findOneBy({ username });
    if (existing) {
      console.log(`Admin user "${username}" already exists (id=${existing.id}).`);
      return;
    }

    const hasher = new PasswordHasher();
    const passwordHash = await hasher.hash(password);
    const user = repo.create({
      username,
      nickname,
      passwordHash,
      role: 'admin',
      status: 'active',
    });
    const saved = await repo.save(user);
    console.log(`Created admin user "${username}" (id=${saved.id}).`);
  } finally {
    await AppDataSource.destroy();
  }
}

seed().catch((err: unknown) => {
  console.error('Seed failed:', err);
  process.exitCode = 1;
});
