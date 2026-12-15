import type { Interest } from '../../domain/interest';

export abstract class InterestCommandPort {
  abstract insert(interest: Interest): Promise<void>;
  abstract findForUpdate(id: string): Promise<Interest | null>;
  abstract save(interest: Interest): Promise<void>;
  abstract remove(id: string): Promise<boolean>;
}
