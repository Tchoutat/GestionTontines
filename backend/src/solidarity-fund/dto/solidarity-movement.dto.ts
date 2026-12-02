import { IsEnum, IsNumber, IsOptional, IsString, IsUUID, Length, Min } from 'class-validator';
import { SolidarityMovementKind } from '@prisma/client';

export class CreateSolidarityMovementDto {
  @IsEnum(SolidarityMovementKind)
  kind!: SolidarityMovementKind;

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
