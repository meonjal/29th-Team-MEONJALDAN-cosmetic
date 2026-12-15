import { Injectable } from '@nestjs/common';
import type {
  AdminBrandUseCase,
  BrandUseCase,
  BrandSearch,
  CreateBrandCommand,
  UpdateBrandCommand,
  DeleteBrandCommand,
} from './index';
import { BrandTx } from './brand.tx';
import { BrandQueryPort } from './outbound/brand-query.port';

@Injectable()
export class BrandService implements AdminBrandUseCase, BrandUseCase {
  constructor(
    private readonly tx: BrandTx,
    private readonly queries: BrandQueryPort,
  ) {}
  search(search: BrandSearch) {
    return this.queries.search(search);
  }
  create(command: CreateBrandCommand) {
    return this.tx.create(command);
  }
  update(command: UpdateBrandCommand) {
    return this.tx.update(command);
  }
  remove(command: DeleteBrandCommand) {
    return this.tx.remove(command);
  }
}
