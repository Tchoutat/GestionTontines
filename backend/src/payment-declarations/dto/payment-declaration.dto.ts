import { Type } from 'class-transformer';
import {
  IsDate,
  IsEnum,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  MaxDate,
  Min,
  ValidateIf,
} from 'class-validator';
import { PaymentDeclarationKind, PaymentMode } from '@prisma/client';

export class CreatePaymentDeclarationDto {
  @IsEnum(PaymentDeclarationKind)
  kind!: PaymentDeclarationKind;

  /** Obligatoire si kind = CONTRIBUTION. */
  @ValidateIf((o) => o.kind === 'CONTRIBUTION')
  @IsUUID()
  contributionId?: string;

  /** Obligatoire si kind = MANUAL_PENALTY. */
  @ValidateIf((o) => o.kind === 'MANUAL_PENALTY')
  @IsUUID()
  penaltyMovementId?: string;

  /** Obligatoire si kind = SOLIDARITY_CASE. */
  @ValidateIf((o) => o.kind === 'SOLIDARITY_CASE')
  @IsUUID()
  solidarityCaseContributionId?: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount!: number;

  @IsOptional()
  @IsEnum(PaymentMode)
  mode?: PaymentMode;

  /** Date du paiement ; ne peut pas être dans le futur. Défaut : maintenant. */
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  @MaxDate(() => new Date(Date.now() + 60_000), { message: 'La date de paiement ne peut pas être dans le futur' })
  paidAt?: Date;

  /** Référence de transaction (virement, Mobile Money…). */
  @IsOptional()
  @IsString()
  @Length(0, 120)
  reference?: string;

  @IsOptional()
  @IsString()
  @Length(0, 500)
  note?: string;
}

export class RejectPaymentDeclarationDto {
  @IsString()
  @Length(3, 300)
  reason!: string;
}

export class ListPaymentDeclarationsQuery {
  @IsOptional()
  @IsIn(['PENDING', 'CONFIRMED', 'REJECTED', 'CANCELLED'])
  status?: 'PENDING' | 'CONFIRMED' | 'REJECTED' | 'CANCELLED';
}
