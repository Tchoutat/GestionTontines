import { Type } from 'class-transformer';
import { IsDate, IsEnum, IsNumber, IsOptional, IsString, IsUUID, Length, Min } from 'class-validator';
import { PenaltyMovementKind } from '@prisma/client';

export class CreatePenaltyMovementDto {
  @IsEnum(PenaltyMovementKind)
  kind!: PenaltyMovementKind;

  @IsNumber()
  @Min(0.01)
  amount!: number;

  @IsString()
  @Length(2, 300)
  reason!: string;

  @IsOptional()
  @IsUUID()
  memberId?: string;
}

export class RecordPenaltyPaymentDto {
  @IsNumber()
  @Min(0.01)
  amount!: number;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  paidAt?: Date;

  @IsOptional()
  @IsString()
  @Length(0, 300)
  notes?: string;
}
