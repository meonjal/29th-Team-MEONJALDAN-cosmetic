import type {
  CreateInterestCommand,
  InterestResult,
} from './dto/create-interest.dto';
import type { UpdateInterestCommand } from './dto/update-interest.dto';
import type { DeleteInterestCommand } from './dto/delete-interest.dto';

export abstract class AdminInterestUseCase {
  abstract create(command: CreateInterestCommand): Promise<InterestResult>;
  abstract update(command: UpdateInterestCommand): Promise<InterestResult>;
  abstract remove(command: DeleteInterestCommand): Promise<void>;
}
