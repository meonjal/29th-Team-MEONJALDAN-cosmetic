import { ApiProperty, ApiPropertyOptional, ApiSchema } from '@nestjs/swagger';
import { IsInt, IsBoolean, Min, Max, ValidateIf } from 'class-validator';
import {
  ApiResponse,
  CursorPageResponse,
} from '../../app/http/success-response';
import { notificationTypes, type InAppNotificationType } from '../application';

const versionField = {
  description: '현재 수신 설정 버전. 다른 기기에서 변경했으면 다시 조회합니다.',
  type: Number,
  minimum: 1,
  maximum: Number.MAX_SAFE_INTEGER,
};
@ApiSchema({
  description: '변경하려는 인앱 알림 수신 항목과 조회한 버전입니다.',
})
export class UpdateNotificationSettingsRequest {
  @ApiProperty(versionField)
  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  version!: number;
  @ApiPropertyOptional({
    type: Boolean,
    description: '전체 인앱 알림 수신 여부입니다.',
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  inAppEnabled?: boolean;
  @ApiPropertyOptional({
    type: Boolean,
    description: '내 게시글 좋아요 수신 여부입니다.',
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  postLikeEnabled?: boolean;
  @ApiPropertyOptional({
    type: Boolean,
    description: '내 게시글 댓글 수신 여부입니다.',
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  postCommentEnabled?: boolean;
  @ApiPropertyOptional({
    type: Boolean,
    description: '새 팔로워 수신 여부입니다.',
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  newFollowerEnabled?: boolean;
  @ApiPropertyOptional({
    type: Boolean,
    description: '팔로우한 회원의 새 글 수신 여부입니다.',
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  followedUserPostEnabled?: boolean;
}
@ApiSchema({ description: '회원의 현재 인앱 알림 수신 설정입니다.' })
export class NotificationSettingsDto {
  @ApiProperty(versionField) version!: number;
  @ApiProperty({
    type: Boolean,
    description: '전체 인앱 알림 수신 여부입니다.',
  })
  inAppEnabled!: boolean;
  @ApiProperty({
    type: Boolean,
    description: '내 게시글 좋아요 수신 여부입니다.',
  })
  postLikeEnabled!: boolean;
  @ApiProperty({
    type: Boolean,
    description: '내 게시글 댓글 수신 여부입니다.',
  })
  postCommentEnabled!: boolean;
  @ApiProperty({ type: Boolean, description: '새 팔로워 수신 여부입니다.' })
  newFollowerEnabled!: boolean;
  @ApiProperty({
    type: Boolean,
    description: '팔로우한 회원의 새 글 수신 여부입니다.',
  })
  followedUserPostEnabled!: boolean;
}
@ApiSchema({ description: '회원별 알림 설정 응답입니다.' })
export class NotificationSettingsResponse extends ApiResponse(
  NotificationSettingsDto,
) {}
@ApiSchema({ description: '알림함에서 확인할 수 있는 활동 한 건입니다.' })
export class InAppNotificationDto {
  @ApiProperty({
    type: String,
    format: 'uuid',
    description: '알림 식별자입니다.',
  })
  id!: string;
  @ApiProperty({
    type: String,
    enum: [...notificationTypes],
    description: '알림을 생성한 활동 유형입니다.',
  })
  type!: InAppNotificationType;
  @ApiProperty({
    type: String,
    format: 'uuid',
    description: '활동을 수행한 회원의 식별자입니다.',
  })
  actorUserId!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    description: '현재 별명입니다. 미설정이면 null입니다.',
  })
  actorNickname!: string | null;
  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description: '관련 게시글 식별자입니다. 새 팔로워이면 null입니다.',
  })
  postId!: string | null;
  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description: '댓글 알림의 댓글 식별자이며 나머지는 null입니다.',
  })
  commentId!: string | null;
  @ApiProperty({ type: Date, description: '알림이 생성된 시각입니다.' })
  createdAt!: Date;
  @ApiProperty({
    type: Date,
    nullable: true,
    description: '최초로 읽은 시각이며 미읽음이면 null입니다.',
  })
  readAt!: Date | null;
}
@ApiSchema({ description: '최신 활동부터 정렬된 알림 페이지입니다.' })
export class NotificationPageResponse extends CursorPageResponse(
  InAppNotificationDto,
) {}
@ApiSchema({ description: '현재 읽지 않은 유효한 알림 수입니다.' })
export class UnreadNotificationCountDto {
  @ApiProperty({
    type: Number,
    minimum: 0,
    description: '미읽음 알림 개수입니다.',
  })
  count!: number;
}
@ApiSchema({ description: '알림함의 미읽음 집계 응답입니다.' })
export class UnreadNotificationCountResponse extends ApiResponse(
  UnreadNotificationCountDto,
) {}
