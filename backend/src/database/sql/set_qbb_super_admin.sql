-- 将账号 qbb 设置为超级管理员（users.role = 'admin'）
-- 说明：超级管理员角色不支持通过后端接口创建或修改，仅允许通过 SQL 直接操作数据库。
-- 此脚本可重复执行（幂等）。

UPDATE "users"
SET
  "role" = 'admin',
  "updated_at" = now()
WHERE lower("username") = 'qbb';

-- 如需确认结果，可执行：
-- SELECT id, username, nickname, role, status, updated_at FROM "users" WHERE lower("username") = 'qbb';
