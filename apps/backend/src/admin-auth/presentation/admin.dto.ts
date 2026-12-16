import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length, Matches } from 'class-validator';
import {
  ApiResponse,
  OffsetPageResponse,
} from '../../app/http/success-response';
export class AdminNameRequest {
  @ApiProperty({ type: String }) @IsString() @Length(1, 50) name!: string;
}
export class CreateAdminRequest extends AdminNameRequest {
  @ApiProperty({ type: String })
  @Matches(/^[A-Za-z0-9._-]{1,50}$/)
  loginId!: string;
}
export class AdminLoginRequest {
  @ApiProperty({ type: String }) @IsString() @Length(1, 50) loginId!: string;
  @ApiProperty({ type: String, writeOnly: true })
  @IsString()
  @Length(1, 128)
  password!: string;
}
export class AdminPasswordRequest {
  @ApiProperty({ type: String, writeOnly: true })
  @IsString()
  @Length(1, 128)
  currentPassword!: string;
  @ApiProperty({ type: String, minLength: 10, maxLength: 128, writeOnly: true })
  @IsString()
  @Length(10, 128)
  newPassword!: string;
}
export class AdminDto {
  @ApiProperty({ type: String, format: 'uuid' }) id!: string;
  @ApiProperty({ type: String }) name!: string;
  @ApiProperty({ type: String }) loginId!: string;
  @ApiProperty({ enum: ['ACTIVE', 'LOCKED', 'DISABLED'] }) status!: string;
  @ApiProperty({ type: Number }) failedLoginCount!: number;
  @ApiProperty({ type: Boolean }) mustChangePassword!: boolean;
  @ApiProperty({ type: Date, nullable: true }) lastLoginAt!: Date | null;
  @ApiProperty({ type: Date }) passwordChangedAt!: Date;
  @ApiProperty({ type: Date }) createdAt!: Date;
  @ApiProperty({ type: Date }) updatedAt!: Date;
}
class TemporaryPassword {
  @ApiProperty({ type: String }) temporaryPassword!: string;
}
class CreatedAdmin extends TemporaryPassword {
  @ApiProperty({ type: AdminDto }) admin!: AdminDto;
}
class AdminEvent {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: String, nullable: true }) actorId!: string | null;
  @ApiProperty({ type: String }) result!: string;
  @ApiProperty({ type: Date }) createdAt!: Date;
  @ApiProperty({ type: String, nullable: true }) ipAddress!: string | null;
  @ApiProperty({ type: String, nullable: true }) userAgent!: string | null;
}
export class AdminHistoryResponse extends OffsetPageResponse(AdminEvent) {}
export class AdminResponse extends ApiResponse(AdminDto) {}
export class AdminListResponse extends ApiResponse([AdminDto]) {}
export class AdminCreatedResponse extends ApiResponse(CreatedAdmin) {}
export class AdminResetResponse extends ApiResponse(TemporaryPassword) {}
