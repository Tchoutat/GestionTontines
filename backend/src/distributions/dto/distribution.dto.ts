import { IsArray, IsEnum, IsOptional, IsString, IsUUID } from 'class-validator';

export class DrawDto {
  @IsEnum(['RANDOM', 'MANUAL'])
  mode!: 'RANDOM' | 'MANUAL';

  @IsOptional()
  @IsString()
  seed?: string;

  @IsOptional()
  @IsArray()
  @IsUUID(undefined, { each: true })
  manualOrder?: string[]; // liste d'IDs de GroupMember, dans l'ordre souhaité
}

export class DistributePreviewDto {
  @IsOptional()
  @IsString()
  note?: string;
}

export class DistributeConfirmDto {
  @IsString()
  confirmationToken!: string;
}

export class SwapCyclesDto {
  @IsUUID()
  cycleAId!: string;

  @IsUUID()
  cycleBId!: string;
}
