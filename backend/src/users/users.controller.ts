import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Can } from '@nestjs/authorization';
import { uuidSchema } from '../common/schemas/pagination.schema.js';
import { UserPolicy } from './user.policy.js';
import { UsersService } from './users.service.js';
import {
  adminCreateUserSchema,
  adminResetPasswordSchema,
  adminUpdateUserSchema,
  changePasswordSchema,
  listUsersQuerySchema,
  preferenceKeySchema,
  updateProfileSchema,
  upsertPreferenceSchema,
  type AdminCreateUserInput,
  type AdminResetPasswordInput,
  type AdminUpdateUserInput,
  type ChangePasswordInput,
  type ListUsersQuery,
  type UpdateProfileInput,
  type UpsertPreferenceInput,
} from './users.schemas.js';

@ApiTags('users')
@ApiBearerAuth()
@Controller({ path: 'users', version: '1' })
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  @Can.Anyone()
  getMe() {
    return this.usersService.getMe();
  }

  @Patch('me')
  @Can.Anyone()
  updateMe(@Body({ schema: updateProfileSchema }) body: UpdateProfileInput) {
    return this.usersService.updateMe(body);
  }

  @Patch('me/password')
  @Can.Anyone()
  @HttpCode(204)
  async changeMyPassword(
    @Body({ schema: changePasswordSchema }) body: ChangePasswordInput,
  ) {
    await this.usersService.changeMyPassword(body);
  }

  @Get('me/preferences')
  @Can.Anyone()
  listMyPreferences() {
    return this.usersService.listMyPreferences();
  }

  @Get('me/preferences/:key')
  @Can.Anyone()
  getMyPreference(@Param('key', { schema: preferenceKeySchema }) key: string) {
    return this.usersService.getMyPreference(key);
  }

  @Put('me/preferences/:key')
  @Can.Anyone()
  upsertMyPreference(
    @Param('key', { schema: preferenceKeySchema }) key: string,
    @Body({ schema: upsertPreferenceSchema }) body: UpsertPreferenceInput,
  ) {
    return this.usersService.upsertMyPreference(key, body.value);
  }

  @Delete('me/preferences/:key')
  @Can.Anyone()
  @HttpCode(204)
  async deleteMyPreference(
    @Param('key', { schema: preferenceKeySchema }) key: string,
  ) {
    await this.usersService.deleteMyPreference(key);
  }

  // --- 管理员账号管理 ---

  @Get()
  @Can(UserPolicy, 'manage')
  listUsers(@Query({ schema: listUsersQuerySchema }) query: ListUsersQuery) {
    return this.usersService.listUsers(query);
  }

  @Post()
  @Can(UserPolicy, 'manage')
  createUser(
    @Body({ schema: adminCreateUserSchema }) body: AdminCreateUserInput,
  ) {
    return this.usersService.adminCreateUser(body);
  }

  @Get(':id')
  @Can(UserPolicy, 'manage')
  getUser(@Param('id', { schema: uuidSchema }) id: string) {
    return this.usersService.getUserById(id);
  }

  @Patch(':id')
  @Can(UserPolicy, 'manage')
  updateUser(
    @Param('id', { schema: uuidSchema }) id: string,
    @Body({ schema: adminUpdateUserSchema }) body: AdminUpdateUserInput,
  ) {
    return this.usersService.adminUpdateUser(id, body);
  }

  @Post(':id/reset-password')
  @Can(UserPolicy, 'manage')
  @HttpCode(204)
  async resetPassword(
    @Param('id', { schema: uuidSchema }) id: string,
    @Body({ schema: adminResetPasswordSchema }) body: AdminResetPasswordInput,
  ) {
    await this.usersService.adminResetPassword(id, body);
  }
}
