import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsNotEmpty } from 'class-validator';

export class RegisterSampleRequest {
  @ApiProperty({ example: '토너', description: '앞뒤 공백 제거 후 1~100자' })
  @IsString()
  @IsNotEmpty()
  name!: string;
}
