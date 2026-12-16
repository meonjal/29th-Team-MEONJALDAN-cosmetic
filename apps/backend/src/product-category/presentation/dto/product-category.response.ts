import { PRODUCT_TYPES, type ProductType } from '../../application';
import { ApiProperty } from '@nestjs/swagger';
import { ApiResponse } from '../../../app/http/success-response';
class ProductCategoryResponse {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ type: String, format: 'uuid', nullable: true }) parentId!:
    string | null;
  @ApiProperty({ enum: PRODUCT_TYPES, enumName: 'ProductType' })
  productType!: ProductType;
  @ApiProperty() name!: string;
  @ApiProperty() sortOrder!: number;
  @ApiProperty() isActive!: boolean;
  @ApiProperty() isLeaf!: boolean;
  @ApiProperty() depth!: number;
}
export class ProductCategoryApiResponse extends ApiResponse(
  ProductCategoryResponse,
) {}
export class ProductCategoryListResponse extends ApiResponse([
  ProductCategoryResponse,
]) {}
