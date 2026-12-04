import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

export class NameDto {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name!: string;
}

export class CreateTeamDto {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name!: string;

  @IsString()
  @MinLength(1)
  departmentId!: string;

  @IsOptional()
  @IsString()
  managerId?: string;
}

export class UpdateTeamDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsString()
  departmentId?: string;

  @IsOptional()
  @IsString()
  managerId?: string | null;
}

export class CreateEmployeeDto {
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  firstName!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(60)
  lastName!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(120)
  email!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(80)
  password!: string;

  @IsString()
  @MaxLength(80)
  designation!: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  dateOfBirth!: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  joinedOn!: string;

  @IsIn(['Male', 'Female', 'Others'])
  gender!: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== '')
  @Matches(/^\d{12}$/)
  aadhaarNumber?: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== '')
  @Matches(/^\d{10}$/)
  mobileNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  emergencyContactName?: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== '')
  @Matches(/^\d{10}$/)
  emergencyContactNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  fatherName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  spouseName?: string;

  @IsOptional()
  @IsBoolean()
  allowSelfFill?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  project?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  level?: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== '')
  @Matches(/^[A-Z]{5}\d{4}[A-Z]$/)
  panNumber?: string;

  @IsOptional()
  @IsBoolean()
  includePf?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  pfNumber?: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== '')
  @Matches(/^\d{12}$/)
  uanNumber?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  pfExcessContribution?: number;

  @IsOptional()
  @IsBoolean()
  includeEsi?: boolean;

  @IsOptional()
  @IsBoolean()
  includeLwf?: boolean;

  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  roleCodes!: string[];

  @IsOptional()
  @IsString()
  departmentId?: string;

  @IsOptional()
  @IsString()
  locationId?: string;

  @IsOptional()
  @IsString()
  teamId?: string;

  @IsOptional()
  @IsString()
  managerId?: string;

  @IsOptional()
  @IsIn(['ACTIVE', 'DISABLED'])
  status?: 'ACTIVE' | 'DISABLED';

  @IsOptional()
  @IsString()
  @MaxLength(80)
  bankName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(11)
  ifscCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(18)
  bankAccountNumber?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  ctc?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  insurance?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  basic?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  hra?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  specialAllowance?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  statutoryBonus?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  dailyAllowance?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  gratuity?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  leaveEncashment?: number;

  /** Annual CTC. When sent without component fields, the API splits it into the monthly structure. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  ctc?: number;
}

export class UpdateEmployeeDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  firstName?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  lastName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  designation?: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  dateOfBirth?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  joinedOn?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== '')
  @IsIn(['Male', 'Female', 'Others'])
  gender?: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== '')
  @Matches(/^\d{12}$/)
  aadhaarNumber?: string | null;

  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== '')
  @Matches(/^\d{10}$/)
  mobileNumber?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  emergencyContactName?: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== '')
  @Matches(/^\d{10}$/)
  emergencyContactNumber?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  fatherName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  spouseName?: string;

  @IsOptional()
  @IsBoolean()
  allowSelfFill?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  project?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  level?: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== '')
  @Matches(/^[A-Z]{5}\d{4}[A-Z]$/)
  panNumber?: string | null;

  @IsOptional()
  @IsBoolean()
  includePf?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  pfNumber?: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null && value !== '')
  @Matches(/^\d{12}$/)
  uanNumber?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  pfExcessContribution?: number;

  @IsOptional()
  @IsBoolean()
  includeEsi?: boolean;

  @IsOptional()
  @IsBoolean()
  includeLwf?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  roleCodes?: string[];

  @IsOptional()
  @IsString()
  departmentId?: string | null;

  @IsOptional()
  @IsString()
  locationId?: string | null;

  @IsOptional()
  @IsString()
  teamId?: string | null;

  @IsOptional()
  @IsString()
  managerId?: string | null;

  @IsOptional()
  @IsIn(['ACTIVE', 'DISABLED'])
  status?: 'ACTIVE' | 'DISABLED';

  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(80)
  password?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  bankName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(11)
  ifscCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(18)
  bankAccountNumber?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  ctc?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  insurance?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  basic?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  hra?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  specialAllowance?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  statutoryBonus?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  dailyAllowance?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  gratuity?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  leaveEncashment?: number;

  /** Annual CTC. When sent without component fields, the API splits it into the monthly structure. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  ctc?: number;
}

export class LeaveBalanceInput {
  @IsString()
  code!: string;

  @IsNumber()
  @Min(0)
  entitled!: number;

  @IsNumber()
  @Min(0)
  used!: number;

  @IsNumber()
  @Min(0)
  pending!: number;
}

export class UpdateLeaveBalancesDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => LeaveBalanceInput)
  balances!: LeaveBalanceInput[];
}

export const INSURANCE_TYPES = ['Health', 'Life', 'Personal accident', 'Term', 'Critical illness', 'Other'] as const;
export const INSURANCE_RELATIONSHIPS = ['Self', 'Spouse', 'Father', 'Mother', 'Son', 'Daughter', 'Other'] as const;

export class InsuranceDto {
  @IsIn(INSURANCE_TYPES)
  insuranceType!: (typeof INSURANCE_TYPES)[number];

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name!: string;

  @IsIn(INSURANCE_RELATIONSHIPS)
  relationship!: (typeof INSURANCE_RELATIONSHIPS)[number];

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  provider!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(40)
  policyNo!: string;

  @IsInt()
  @Min(1)
  sumAssured!: number;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  issueDate!: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  expiryDate!: string;
}

export class AdjustLeaveDto {
  @IsString()
  code!: string;

  @IsNumber()
  @Min(0.5)
  days!: number;

  @IsIn(['apply', 'withdraw'])
  direction!: 'apply' | 'withdraw';
}
