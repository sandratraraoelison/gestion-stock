import { IsArray, IsBoolean, IsEmail, IsNotEmpty, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @IsEmail({}, { message: 'Adresse e-mail invalide.' })
  email: string;

  @IsString()
  @IsNotEmpty({ message: 'Mot de passe obligatoire.' })
  password: string;
}

export class RegisterDto {
  @IsString()
  @IsNotEmpty({ message: 'Le nom est obligatoire.' })
  @MaxLength(120)
  name: string;

  @IsEmail({}, { message: 'Adresse e-mail invalide.' })
  email: string;

  @IsString()
  @MinLength(6, { message: 'Le mot de passe doit contenir au moins 6 caractères.' })
  @MaxLength(100)
  password: string;

  @IsString()
  @IsNotEmpty({ message: 'Le nom de la boutique est obligatoire.' })
  @MaxLength(120)
  shopName: string;
}

export class CreateSellerDto {
  @IsString()
  @IsNotEmpty({ message: 'Le nom est obligatoire.' })
  @MaxLength(120)
  name: string;

  @IsEmail({}, { message: 'Adresse e-mail invalide.' })
  email: string;

  @IsString()
  @MinLength(6, { message: 'Le mot de passe doit contenir au moins 6 caractères.' })
  @MaxLength(100)
  password: string;
}

export class ChangePasswordDto {
  @IsString()
  @IsNotEmpty({ message: 'Le mot de passe actuel est obligatoire.' })
  currentPassword: string;

  @IsString()
  @MinLength(6, { message: 'Le nouveau mot de passe doit contenir au moins 6 caractères.' })
  @MaxLength(100)
  newPassword: string;
}

export class ForgotPasswordDto {
  @IsEmail({}, { message: 'Adresse e-mail invalide.' })
  email: string;
}

export class ResetPasswordDto {
  @IsString()
  @IsNotEmpty({ message: 'Jeton manquant.' })
  token: string;

  @IsString()
  @MinLength(6, { message: 'Le mot de passe doit contenir au moins 6 caractères.' })
  @MaxLength(100)
  password: string;
}

export class VerifyEmailDto {
  @IsString()
  @IsNotEmpty({ message: 'Jeton manquant.' })
  token: string;
}

export class ResetUserPasswordDto {
  @IsString()
  @MinLength(6, { message: 'Le mot de passe doit contenir au moins 6 caractères.' })
  @MaxLength(100)
  password: string;
}

export class UpdateUserActiveDto {
  @IsBoolean()
  active: boolean;
}

export class SetUserShopsDto {
  @IsArray()
  @IsString({ each: true })
  shopIds: string[];
}

export class SwitchShopDto {
  @IsString()
  @IsNotEmpty({ message: 'Point de vente manquant.' })
  shopId: string;
}

export class CreatePointDto {
  @IsString()
  @IsNotEmpty({ message: 'Le nom du point de vente est obligatoire.' })
  @MaxLength(120)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  address?: string | null;
}
