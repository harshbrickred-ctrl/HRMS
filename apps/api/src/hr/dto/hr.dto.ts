import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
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
  @IsString()
  gradeId?: string;

  @IsOptional()
  @IsString()
  levelId?: string;

  @IsOptional()
  @IsString()
  designationId?: string;

  @IsOptional()
  @IsString()
  employmentTypeId?: string;

  @IsOptional()
  @IsIn(['ACTIVE', 'DISABLED'])
  status?: 'ACTIVE' | 'DISABLED';

  @IsOptional()
  @IsDateString()
  dateOfBirth?: string;

  @IsOptional()
  @IsIn(['Male', 'Female', 'Others', ''])
  gender?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @IsOptional()
  @IsDateString()
  dateOfJoining?: string;

  /** Legacy/alumni alias for dateOfJoining. */
  @IsOptional()
  @IsDateString()
  joinedOn?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  probationDays?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  emergencyContactName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  emergencyContactPhone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  fatherName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  spouseName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(12)
  aadhaarNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  employmentType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  panNumber?: string;

  @IsOptional()
  @IsBoolean()
  pfIncluded?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  pfNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  uanNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  pfExcessMode?: string;

  @IsOptional()
  @IsBoolean()
  esiIncluded?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  esiNumber?: string;

  @IsOptional()
  @IsBoolean()
  lwfIncluded?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  paymentType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  bankName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  bankBranch?: string;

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
  @IsString()
  gradeId?: string | null;

  @IsOptional()
  @IsString()
  levelId?: string | null;

  @IsOptional()
  @IsString()
  designationId?: string | null;

  @IsOptional()
  @IsString()
  employmentTypeId?: string | null;

  @IsOptional()
  @IsIn(['ACTIVE', 'DISABLED'])
  status?: 'ACTIVE' | 'DISABLED';

  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(80)
  password?: string;

  @IsOptional()
  @IsDateString()
  dateOfBirth?: string | null;

  @IsOptional()
  @IsIn(['Male', 'Female', 'Others', ''])
  gender?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @IsOptional()
  @IsDateString()
  dateOfJoining?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  probationDays?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  emergencyContactName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  emergencyContactPhone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  fatherName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  spouseName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(12)
  aadhaarNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  employmentType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  panNumber?: string;

  @IsOptional()
  @IsBoolean()
  pfIncluded?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  pfNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  uanNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  pfExcessMode?: string;

  @IsOptional()
  @IsBoolean()
  esiIncluded?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  esiNumber?: string;

  @IsOptional()
  @IsBoolean()
  lwfIncluded?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  paymentType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  bankName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  bankBranch?: string;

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

export class BulkCreateEmployeesDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateEmployeeDto)
  employees!: CreateEmployeeDto[];
}
