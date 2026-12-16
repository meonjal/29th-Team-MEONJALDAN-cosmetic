import { ApiSchema, ApiProperty } from '@nestjs/swagger';
import { IsString, Length, Matches } from 'class-validator';
import {
  ApiResponse,
  OffsetPageResponse,
} from '../../app/http/success-response';
@ApiSchema({ description: '관리자 표시 이름만 변경하는 요청입니다.' })
export class AdminNameRequest {
  @ApiProperty({
    description: '앞뒤 공백을 제거한 뒤 1~50자인 표시 이름입니다.',
    minLength: 1,
    maxLength: 50,
    type: String,
  })
  @IsString()
  @Length(1, 50)
  name!: string;
}
@ApiSchema({
  description: '새 관리자에게 임시 비밀번호를 발급하기 위한 계정 정보입니다.',
})
export class CreateAdminRequest extends AdminNameRequest {
  @ApiProperty({
    description: '영문, 숫자, 점, 밑줄, 하이픈으로 구성하는 고유 아이디입니다.',
    pattern: '^[A-Za-z0-9._-]{1,50}$',
    minLength: 1,
    maxLength: 50,
    type: String,
  })
  @Matches(/^[A-Za-z0-9._-]{1,50}$/)
  loginId!: string;
}
@ApiSchema({ description: '관리자 세션 발급에 사용하는 자격 증명입니다.' })
export class AdminLoginRequest {
  @ApiProperty({
    description: '관리자 계정 아이디. 영문 대소문자를 구분하지 않습니다.',
    minLength: 1,
    maxLength: 50,
    type: String,
  })
  @IsString()
  @Length(1, 50)
  loginId!: string;
  @ApiProperty({
    description: '현재 비밀번호 또는 발급받은 임시 비밀번호입니다.',
    minLength: 1,
    maxLength: 128,
    type: String,
    writeOnly: true,
  })
  @IsString()
  @Length(1, 128)
  password!: string;
}
@ApiSchema({
  description:
    '본인이 현재 비밀번호를 확인하고 새 비밀번호를 설정하는 요청입니다.',
})
export class AdminPasswordRequest {
  @ApiProperty({
    description:
      '현재 사용 중인 비밀번호입니다. 최초 변경 시 임시 비밀번호를 입력하세요.',
    minLength: 1,
    maxLength: 128,
    type: String,
    writeOnly: true,
  })
  @IsString()
  @Length(1, 128)
  currentPassword!: string;
  @ApiProperty({
    description: '현재 비밀번호와 다른 10~128자의 새 비밀번호입니다.',
    type: String,
    minLength: 10,
    maxLength: 128,
    writeOnly: true,
  })
  @IsString()
  @Length(10, 128)
  newPassword!: string;
}
@ApiSchema({
  description: '관리자 로그인과 계정 관리 화면에서 사용하는 계정 정보입니다.',
})
export class AdminDto {
  @ApiProperty({
    description: '계정 관리 경로의 id에 사용할 관리자 UUID입니다.',
    type: String,
    format: 'uuid',
  })
  id!: string;
  @ApiProperty({
    description: '관리자 화면에 표시하는 이름입니다.',
    type: String,
  })
  name!: string;
  @ApiProperty({
    description: '로그인에 사용하는 소문자 기준의 고유 아이디입니다.',
    type: String,
  })
  loginId!: string;
  @ApiProperty({
    description:
      'ACTIVE는 활성, LOCKED는 5회 연속 로그인 실패로 잠김, DISABLED는 사용 중지 상태입니다.',
    enum: ['ACTIVE', 'LOCKED', 'DISABLED'],
  })
  status!: string;
  @ApiProperty({
    description:
      '연속 로그인 실패 횟수입니다. 정상 로그인이나 잠금 해제 시 0이 됩니다.',
    minimum: 0,
    maximum: 5,
    type: Number,
  })
  failedLoginCount!: number;
  @ApiProperty({
    description: 'true이면 내 정보 확인, 비밀번호 변경, 로그아웃만 가능합니다.',
    type: Boolean,
  })
  mustChangePassword!: boolean;
  @ApiProperty({
    description: '최근 로그인 성공 시각. 성공 이력이 없으면 null입니다.',
    type: Date,
    nullable: true,
  })
  lastLoginAt!: Date | null;
  @ApiProperty({
    description: '현재 비밀번호의 발급 또는 변경 시각입니다.',
    type: Date,
  })
  passwordChangedAt!: Date;
  @ApiProperty({ description: '관리자 계정 생성 시각입니다.', type: Date })
  createdAt!: Date;
  @ApiProperty({
    description: '계정 정보나 인증 상태를 마지막으로 갱신한 시각입니다.',
    type: Date,
  })
  updatedAt!: Date;
}
@ApiSchema({ description: '관리자 비밀번호 초기화 결과입니다.' })
class TemporaryPassword {
  @ApiProperty({
    description:
      '기존 비밀번호를 대체하며 이 응답 이후 재조회할 수 없는 임시 비밀번호입니다.',
    type: String,
  })
  temporaryPassword!: string;
}
@ApiSchema({
  description:
    '방금 생성한 관리자와 최초 로그인에 필요한 일회 표시 정보입니다.',
})
class CreatedAdmin extends TemporaryPassword {
  @ApiProperty({
    description:
      '생성된 관리자 정보입니다. 최초 로그인 후 비밀번호를 변경해야 합니다.',
    type: AdminDto,
  })
  admin!: AdminDto;
}
@ApiSchema({
  description: '관리자 로그인 시도 또는 계정 관리 작업 한 건입니다.',
})
class AdminEvent {
  @ApiProperty({ description: '이력 항목의 고유 식별자입니다.', type: String })
  id!: string;
  @ApiProperty({
    description:
      '작업을 수행한 관리자 ID. 로그인 시도나 CLI 작업처럼 기록되지 않으면 null입니다.',
    type: String,
    nullable: true,
  })
  actorId!: string | null;
  @ApiProperty({
    description:
      '로그인 결과 또는 계정 작업 코드입니다. 예를 들어 LOCK_TRIGGERED는 이번 시도로 잠긴 경우입니다.',
    type: String,
  })
  result!: string;
  @ApiProperty({ description: '이벤트를 기록한 시각입니다.', type: Date })
  createdAt!: Date;
  @ApiProperty({
    description:
      '서버가 관측한 연결 상대 주소입니다. 프록시 주소일 수 있고 미기록 시 null입니다.',
    type: String,
    nullable: true,
  })
  ipAddress!: string | null;
  @ApiProperty({
    description: '요청의 User-Agent 정보입니다. 미기록 시 null입니다.',
    type: String,
    nullable: true,
  })
  userAgent!: string | null;
}
@ApiSchema({
  description: '지정한 관리자 계정의 최신순 작업 이력과 페이지 정보입니다.',
})
export class AdminHistoryResponse extends OffsetPageResponse(AdminEvent) {}
@ApiSchema({ description: '관리자 한 계정의 현재 정보를 반환합니다.' })
export class AdminResponse extends ApiResponse(AdminDto) {}
@ApiSchema({
  description: '로그인 아이디 순으로 정렬한 전체 관리자 목록입니다.',
})
export class AdminListResponse extends ApiResponse([AdminDto]) {}
@ApiSchema({
  description: '관리자 생성 직후에만 제공하는 계정 및 임시 비밀번호입니다.',
})
export class AdminCreatedResponse extends ApiResponse(CreatedAdmin) {}
@ApiSchema({ description: '다른 관리자의 비밀번호를 초기화한 결과입니다.' })
export class AdminResetResponse extends ApiResponse(TemporaryPassword) {}
