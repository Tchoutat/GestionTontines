import { Body, Controller, HttpCode, Post, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { LoginDto, MfaSetupVerifyDto, MfaVerifyDto, RefreshDto, RegisterDto } from './dto/auth.dto';
import { Public } from './decorators/public.decorator';
import { AllowMfaPending } from './decorators/allow-mfa-pending.decorator';
import { CurrentUser, CurrentUserPayload } from './decorators/current-user.decorator';

const REFRESH_COOKIE = 'gct_refresh';
const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/api/auth',
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('register')
  async register(@Body() dto: RegisterDto, @Res({ passthrough: true }) res: Response) {
    const result = await this.auth.register(dto);
    res.cookie(REFRESH_COOKIE, result.refreshToken, cookieOptions);
    return result;
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    const result = await this.auth.login(dto);
    if ('refreshToken' in result) {
      res.cookie(REFRESH_COOKIE, result.refreshToken, cookieOptions);
    }
    return result;
  }

  @AllowMfaPending()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('mfa/verify')
  @HttpCode(200)
  async verifyMfa(
    @CurrentUser() user: CurrentUserPayload,
    @Body() dto: MfaVerifyDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.verifyMfa(user.sub, dto);
    res.cookie(REFRESH_COOKIE, result.refreshToken, cookieOptions);
    return result;
  }

  @ApiBearerAuth()
  @Post('mfa/setup')
  setupMfa(@CurrentUser() user: CurrentUserPayload) {
    return this.auth.setupMfa(user.sub);
  }

  @ApiBearerAuth()
  @Post('mfa/activate')
  @HttpCode(200)
  activateMfa(@CurrentUser() user: CurrentUserPayload, @Body() dto: MfaSetupVerifyDto) {
    return this.auth.activateMfa(user.sub, dto);
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  async refresh(
    @Req() req: Request,
    @Body() dto: Partial<RefreshDto>,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token = dto.refreshToken ?? req.cookies?.[REFRESH_COOKIE];
    const result = await this.auth.refresh(token);
    res.cookie(REFRESH_COOKIE, result.refreshToken, cookieOptions);
    return result;
  }

  @Public()
  @Post('logout')
  @HttpCode(200)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token = req.cookies?.[REFRESH_COOKIE];
    await this.auth.logout(token);
    res.clearCookie(REFRESH_COOKIE, { path: '/api/auth' });
    return { ok: true };
  }
}
