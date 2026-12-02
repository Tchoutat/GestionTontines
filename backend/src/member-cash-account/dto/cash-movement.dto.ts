import { IsEnum, IsNumber, IsString, Length, Min } from 'class-validator';
import { CashAccountMovementKind } from '@prisma/client';

export class CreateCashMovementDto {
  @IsEnum(CashAccountMovementKind)
  kind!: CashAccountMovementKind;

  @IsNumber()
  @Min(0.01)
  amount!: number;

  @IsString()
  @Length(2, 300)
  reason!: string;
}
