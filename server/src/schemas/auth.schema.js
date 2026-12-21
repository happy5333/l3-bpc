import { z } from 'zod';

const PASSWORD_MESSAGE = '密码需为 8-64 位且包含字母和数字';
// 登录不做复杂度校验，超长提示不能引导用户去改密码复杂度
const PASSWORD_LOGIN_MAX_MESSAGE = '密码长度不能超过 64 个字符';
// bcrypt 只取前 72 字节，超出部分会被静默截断，必须在入参阶段拒绝
const PASSWORD_BYTE_MESSAGE = '密码 UTF-8 长度不能超过 72 字节';

const withinBcryptLimit = (password) => Buffer.byteLength(password, 'utf8') <= 72;

const emailField = z
  .string({ required_error: '邮箱不能为空' })
  .trim()
  .toLowerCase()
  .email('邮箱格式不正确')
  .max(320, '邮箱长度不能超过 320 个字符');

// 注册与找回密码共用同一密码规则，避免两处规则漂移
const strongPasswordField = z
  .string({ required_error: '密码不能为空' })
  .min(8, PASSWORD_MESSAGE)
  .max(64, PASSWORD_MESSAGE)
  .regex(/^(?=.*[A-Za-z])(?=.*\d).+$/, PASSWORD_MESSAGE)
  .refine(withinBcryptLimit, PASSWORD_BYTE_MESSAGE);

// 只限制长度上限，不校验字符集：格式非法的令牌统一落到「查不到」而返回 valid:false
const resetTokenField = z
  .string({ required_error: '重置令牌不能为空' })
  .min(1, '重置令牌不能为空')
  .max(128, '重置令牌格式不正确');

export const registerSchema = z
  .object({
    email: emailField,
    password: strongPasswordField,
  })
  .strict();

export const loginSchema = z
  .object({
    email: emailField,
    password: z
      .string({ required_error: '密码不能为空' })
      .min(1, '密码不能为空')
      .max(64, PASSWORD_LOGIN_MAX_MESSAGE)
      .refine(withinBcryptLimit, PASSWORD_BYTE_MESSAGE),
  })
  .strict();

export const forgotPasswordSchema = z.object({ email: emailField }).strict();

export const verifyResetTokenSchema = z.object({ token: resetTokenField }).strict();

export const resetPasswordSchema = z
  .object({ token: resetTokenField, password: strongPasswordField })
  .strict();
