import { CursorPageResponse } from '../../../app/http/success-response';
import { BrandResponse } from './brand.response';
export class BrandPageResponse extends CursorPageResponse(BrandResponse) {}
