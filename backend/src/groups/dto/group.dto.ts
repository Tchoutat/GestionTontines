import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDate,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { DrawMode, GroupType, Periodicity } from '@prisma/client';

export class PenaltyRuleDto {
  @IsEnum(['NONE', 'FIXED', 'PERCENT', 'EXCLUDE_AFTER'])
  type!: 'NONE' | 'FIXED' | 'PERCENT' | 'EXCLUDE_AFTER';

  @IsOptional()
  @IsNumber()
  @Min(0)
  value?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxLates?: number;

  @IsOptional()
  @IsBoolean()
  perDay?: boolean;
}

const CURRENCIES = ['EUR', 'XOF', 'XAF', 'USD', 'GBP'] as const;
export type Currency = (typeof CURRENCIES)[number];

export class CreateGroupDto {
  @IsString()
  @Length(3, 80)
  name!: string;

  @IsOptional()
  @IsString()
  @Length(0, 500)
  description?: string;

  @IsOptional()
  @IsString()
  photoUrl?: string;

  @IsEnum(GroupType)
  type: GroupType = GroupType.ROTATIVE;

  @IsEnum(CURRENCIES)
  currency!: Currency;

  @IsNumber()
  @Min(1)
  contributionAmount!: number;

  @IsEnum(Periodicity)
  periodicity!: Periodicity;

  @Type(() => Date)
  @IsDate()
  startDate!: Date;

  @IsInt()
  @Min(2)
  @Max(60)
  plannedCycles!: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => PenaltyRuleDto)
  penaltyRule?: PenaltyRuleDto;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(50)
  solidarityPercent?: number;

  @IsEnum(DrawMode)
  drawMode: DrawMode = DrawMode.RANDOM;

  @IsOptional()
  @IsBoolean()
  organizerIsContributor?: boolean;
}

export class UpdateGroupDto {
  @IsOptional()
  @IsString()
  @Length(3, 80)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  photoUrl?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => PenaltyRuleDto)
  penaltyRule?: PenaltyRuleDto;

  @IsOptional()
  @IsEnum(DrawMode)
  drawMode?: DrawMode;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(50)
  solidarityPercent?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  cashAccountMinimum?: number;
}
