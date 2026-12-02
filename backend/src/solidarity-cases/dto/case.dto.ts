import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDate,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Min,
  ValidateNested,
} from 'class-validator';

class PenaltyRuleDto {
  @IsEnum(['NONE', 'FIXED', 'PERCENT'])
  type!: 'NONE' | 'FIXED' | 'PERCENT';

  @IsOptional()
  @IsNumber()
  @Min(0)
  value?: number;

  @IsOptional()
  @IsBoolean()
  perDay?: boolean;
}

export class CreateSolidarityCaseDto {
  @IsString()
  @Length(3, 120)
  title!: string;

  @IsOptional()
  @IsString()
  @Length(0, 500)
  description?: string;

  @IsNumber()
  @Min(0.01)
  amountPerMember!: number;

  @Type(() => Date)
  @IsDate()
  dueDate!: Date;

  @IsOptional()
  @ValidateNested()
  @Type(() => PenaltyRuleDto)
  penaltyRule?: PenaltyRuleDto;

  @IsUUID()
  beneficiaryMemberId!: string;
}

export class UpdateSolidarityCaseDto {
  @IsOptional()
  @IsString()
  @Length(3, 120)
  title?: string;

  @IsOptional()
  @IsString()
  @Length(0, 500)
  description?: string;

  @IsOptional()
  @IsNumber()
  @Min(0.01)
  amountPerMember?: number;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  dueDate?: Date;

  @IsOptional()
  @ValidateNested()
  @Type(() => PenaltyRuleDto)
  penaltyRule?: PenaltyRuleDto;
}

export class RecordCasePaymentDto {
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
