import { IsEmail, IsOptional, IsString, Length, Matches, MinLength } from 'class-validator';

export class RegisterDto {
  @IsString()
  @Length(2, 50)
  firstName!: string;

  @IsString()
  @Length(2, 50)
  lastName!: string;

  @IsEmail()
  email!: string;

  @IsOptional()
  @IsString()
  @Matches(/^\+?[0-9 .-]{7,20}$/, { message: 'Numéro de téléphone invalide' })
  phone?: string;

  @IsString()
  @MinLength(8, { message: 'Mot de passe trop court (8 caractères minimum)' })
  password!: string;
}

export class LoginDto {
  @IsEmail()
  email!: string;

  @IsString()
  password!: string;
}

export class MfaVerifyDto {
  @IsString()
  @Length(6, 6)
  token!: string;
}

export class MfaSetupVerifyDto {
  @IsString()
  @Length(6, 6)
  token!: string;
}

export class RefreshDto {
  @IsString()
  refreshToken!: string;
}
