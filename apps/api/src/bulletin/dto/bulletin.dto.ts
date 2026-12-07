import { IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { BULLETIN_CATEGORIES } from '../bulletin.constants';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class CreateBulletinDto {
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  title!: string;

  @IsIn(BULLETIN_CATEGORIES)
  category!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  content!: string;

  @Matches(DATE)
  noticeDate!: string;
}

export class UpdateBulletinDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(160)
  title?: string;

  @IsOptional()
  @IsIn(BULLETIN_CATEGORIES)
  category?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  content?: string;

  @IsOptional()
  @Matches(DATE)
  noticeDate?: string;
}
