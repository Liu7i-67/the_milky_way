import { QueryFailedError } from 'typeorm';

interface PgDriverError {
  code?: string;
  constraint?: string;
  detail?: string;
}

function getPgError(error: unknown): PgDriverError | null {
  if (error instanceof QueryFailedError) {
    return (error as QueryFailedError & { driverError?: PgDriverError })
      .driverError ?? null;
  }
  return null;
}

export function isUniqueViolation(error: unknown): boolean {
  return getPgError(error)?.code === '23505';
}

export function isForeignKeyViolation(error: unknown): boolean {
  return getPgError(error)?.code === '23503';
}

export function isInvalidUuidError(error: unknown): boolean {
  return getPgError(error)?.code === '22P02';
}

export function getConstraintName(error: unknown): string | undefined {
  return getPgError(error)?.constraint;
}
