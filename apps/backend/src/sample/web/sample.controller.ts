import { uuidParam } from '../../app/http/validation';
import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiParam,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { DatabaseGuard } from '../../app/persistence.module';
import {
  GetSampleCommand,
  RegisterSampleCommand,
  SampleUseCase,
} from '../application';
import { GetSampleApiResponse } from './dto/get-sample.response';
import { RegisterSampleRequest } from './dto/register-sample.request';
import { RegisterSampleApiResponse } from './dto/register-sample.response';
import { SampleErrorFilter } from './sample-error.filter';

@ApiTags('sample')
@ApiBadRequestResponse({ description: '입력 오류' })
@ApiServiceUnavailableResponse({ description: 'DB 미설정' })
@UseGuards(DatabaseGuard)
@UseFilters(SampleErrorFilter)
@Controller('samples')
export class SampleController {
  constructor(private readonly samples: SampleUseCase) {}

  @Post()
  @ApiCreatedResponse({ type: RegisterSampleApiResponse })
  async registerSample(
    @Body() body: RegisterSampleRequest,
  ): Promise<RegisterSampleApiResponse> {
    const { id } = await this.samples.register(
      new RegisterSampleCommand(body.name),
    );
    return { data: { id } };
  }

  @Get(':id')
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: GetSampleApiResponse })
  @ApiNotFoundResponse({ description: '샘플 없음' })
  async getSample(
    @Param('id', uuidParam('id')) id: string,
  ): Promise<GetSampleApiResponse> {
    const sample = await this.samples.get(new GetSampleCommand(id));
    return { data: { id: sample.id, name: sample.name } };
  }
}
