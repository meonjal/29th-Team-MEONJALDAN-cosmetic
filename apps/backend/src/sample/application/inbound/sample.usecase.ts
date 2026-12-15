import type { GetSampleCommand, GetSampleResult } from './dto/get-sample.dto';
import type {
  RegisterSampleCommand,
  RegisterSampleResult,
} from './dto/register-sample.dto';

export abstract class SampleUseCase {
  abstract register(
    command: RegisterSampleCommand,
  ): Promise<RegisterSampleResult>;
  abstract get(command: GetSampleCommand): Promise<GetSampleResult>;
}
