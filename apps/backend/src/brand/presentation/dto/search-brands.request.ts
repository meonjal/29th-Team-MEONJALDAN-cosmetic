import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, NotContains } from 'class-validator';
import { CursorPageQuery } from '../../../app/http/pagination.dto';

export class SearchBrandsRequest extends CursorPageQuery {
  @ApiPropertyOptional({ type: String, description: '브랜드 이름 부분 검색' })
  @IsOptional()
  @IsString()
  @NotContains('\0')
  query?: string;
}
