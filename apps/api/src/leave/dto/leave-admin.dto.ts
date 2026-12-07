import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

/** Create or update a leave type. Required fields on create are checked in the service. */
export class SaveLeaveTypeDto {
  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z][A-Za-z0-9_-]{0,11}$/, {
    message: 'Code must start with a letter and be at most 12 letters, digits, - or _.',
  })
  code?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  description?: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(999)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isPaid?: boolean;

  @IsOptional()
  @IsBoolean()
  usesBalance?: boolean;

  @IsOptional()
  @IsBoolean()
  allowHalfDay?: boolean;

  /** null = unlimited, 0 = no back-dating. */
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Type(() => Number)
  @IsInt()
  @Min(0)
  pastDays?: number | null;

  /** null = unlimited, 0 = no future dates. */
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Type(() => Number)
  @IsInt()
  @Min(0)
  futureDays?: number | null;

  @IsOptional()
  @IsBoolean()
  sandwichRule?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(365)
  minNoticeDays?: number;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Type(() => Number)
  @IsNumber()
  @Min(0.5)
  maxConsecutiveDays?: number | null;

  @IsOptional()
  @IsBoolean()
  requiresReason?: boolean;
}

export class SavePolicyDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  description?: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  gradeId?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  levelId?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  employmentTypeId?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  locationId?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  departmentId?: string | null;
}

export class PolicyRuleDto {
  @IsString()
  leaveTypeId!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(366)
  annualDays!: number;

  @IsIn(['UPFRONT', 'MONTHLY', 'QUARTERLY'])
  accrual!: 'UPFRONT' | 'MONTHLY' | 'QUARTERLY';

  @IsOptional()
  @IsBoolean()
  prorateJoiners?: boolean;

  /** null = unlimited, 0 = nothing carries forward. */
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  carryForwardCap?: number | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxBalance?: number | null;
}

export class SavePolicyRulesDto {
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => PolicyRuleDto)
  rules!: PolicyRuleDto[];
}

export class LeaveSettingsDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  leaveYearStartMonth!: number;
}

export class LeaveAdjustmentDto {
  @IsString()
  leaveTypeId!: string;

  @Type(() => Number)
  @IsNumber()
  days!: number;

  @IsString()
  @MinLength(3)
  @MaxLength(300)
  reason!: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  cycleStart?: string;
}

export class CancelLeaveDto {
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  reason!: string;
}

export class YearEndDto {
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  cycleStart?: string;
}
