import { ApiProperty } from '@nestjs/swagger';
import { ApiResponse } from '../../../app/http/success-response';
class ProductVariantResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ type: Number, nullable: true }) price!: number | null;
  @ApiProperty() isDefault!: boolean;
  @ApiProperty() sortOrder!: number;
}
class ProductImageResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() objectKey!: string;
  @ApiProperty() sortOrder!: number;
}
class ProductResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'uuid' }) brandId!: string;
  @ApiProperty({ format: 'uuid' }) categoryId!: string;
  @ApiProperty() name!: string;
  @ApiProperty({ type: String, nullable: true }) description!: string | null;
  @ApiProperty({ type: [ProductVariantResponse] })
  variants!: readonly ProductVariantResponse[];
  @ApiProperty({ type: [ProductImageResponse] })
  images!: readonly ProductImageResponse[];
}
export class ProductApiResponse extends ApiResponse(ProductResponse) {}

class ProductUploadResponse {
  @ApiProperty() objectKey!: string;
  @ApiProperty() uploadUrl!: string;
  @ApiProperty() expiresInSeconds!: number;
}
export class ProductUploadApiResponse extends ApiResponse(
  ProductUploadResponse,
) {}
