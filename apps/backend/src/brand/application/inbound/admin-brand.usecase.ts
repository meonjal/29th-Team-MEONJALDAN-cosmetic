import type { CreateBrandCommand, BrandResult } from './dto/create-brand.dto';
import type { UpdateBrandCommand } from './dto/update-brand.dto';
import type { DeleteBrandCommand } from './dto/delete-brand.dto';

export abstract class AdminBrandUseCase {
  abstract create(command: CreateBrandCommand): Promise<BrandResult>;
  abstract update(command: UpdateBrandCommand): Promise<BrandResult>;
  abstract remove(command: DeleteBrandCommand): Promise<void>;
}
