import {
  Controller,
  Get,
  Header,
  Param,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiCookieAuth,
  ApiUnauthorizedResponse,
  ApiServiceUnavailableResponse,
  ApiNotFoundResponse,
  ApiParam,
  ApiBadRequestResponse,
  ApiOperation,
  ApiOkResponse,
} from '@nestjs/swagger';
import { DatabaseGuard } from '../../app/persistence.module';
import { ApiHttpException } from '../../app/http/error-response';
import { uuidParam } from '../../app/http/validation';
import {
  SessionGuard,
  type UserRequest,
} from '../../auth/presentation/session.guard';
import { StorageUnavailable } from '../../storage/application';
import {
  ListPostsUseCase,
  PostError,
  type PostFeedScope,
  type PostListPosition,
  type PostPage,
} from '../application';
import {
  type CursorScope,
  decodePostCursor,
  encodePostCursor,
} from './post-list-cursor';
import {
  LatestPostsQuery,
  PostPageQuery,
  PostListResponse,
  MyBookmarkListResponse,
} from './post-list.dto';

@ApiTags('posts')
@ApiCookieAuth('session')
@ApiUnauthorizedResponse({ description: '로그인 필요' })
@ApiBadRequestResponse({ description: '잘못된 ID, 커서 또는 페이지 크기' })
@ApiServiceUnavailableResponse({ description: 'DB 또는 저장소 이용 불가' })
@UseGuards(DatabaseGuard, SessionGuard)
@Controller()
export class PostListController {
  constructor(private readonly posts: ListPostsUseCase) {}
  @Get('posts')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: '최신 게시글 조회',
    description:
      '주제 하나를 선택하거나 전체 글을 조회합니다. 다음 요청에 같은 조건의 nextCursor를 전달하세요.',
  })
  @ApiOkResponse({ type: PostListResponse })
  @ApiNotFoundResponse({ description: '존재하지 않는 주제' })
  listPosts(
    @Req() req: UserRequest,
    @Query() page: LatestPostsQuery,
  ): Promise<PostListResponse> {
    return this.list(
      req.userId,
      page,
      page.topicId
        ? { kind: 'TOPIC', id: page.topicId.toLowerCase() }
        : { kind: 'LATEST' },
    );
  }
  @Get('users/:userId/posts')
  @Header('Cache-Control', 'private, no-store')
  @ApiParam({ name: 'userId', format: 'uuid', description: '작성자 회원 ID' })
  @ApiOperation({
    summary: '회원 작성 게시글 조회',
    description:
      '본인과 다른 회원의 게시글을 작성 시각 내림차순으로 조회합니다.',
  })
  @ApiOkResponse({ type: PostListResponse })
  @ApiNotFoundResponse({ description: '존재하지 않는 회원' })
  listUserPosts(
    @Req() req: UserRequest,
    @Param('userId', uuidParam('userId')) id: string,
    @Query() page: PostPageQuery,
  ): Promise<PostListResponse> {
    return this.list(req.userId, page, {
      kind: 'AUTHOR',
      id: id.toLowerCase(),
    });
  }
  @Get('brands/:brandId/posts')
  @Header('Cache-Control', 'private, no-store')
  @ApiParam({ name: 'brandId', format: 'uuid', description: '등록 브랜드 ID' })
  @ApiOperation({
    summary: '브랜드별 게시글 조회',
    description:
      '등록 상품이 태그된 게시글을 한 번씩 최신순으로 조회합니다. 직접 입력한 이름으로 연결하지 않습니다.',
  })
  @ApiOkResponse({ type: PostListResponse })
  @ApiNotFoundResponse({ description: '존재하지 않는 브랜드' })
  listBrandPosts(
    @Req() req: UserRequest,
    @Param('brandId', uuidParam('brandId')) id: string,
    @Query() page: PostPageQuery,
  ): Promise<PostListResponse> {
    return this.list(req.userId, page, { kind: 'BRAND', id: id.toLowerCase() });
  }
  @Get('users/me/following-posts')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: '내 팔로잉 게시글 조회',
    description:
      '현재 팔로우하는 회원의 공개 게시글을 팔로우 이전 글까지 작성 최신순으로 조회합니다. 알림 설정과 무관하며 언팔로우한 회원의 글과 삭제된 글은 다음 조회부터 제외합니다. 다음 페이지는 같은 회원의 팔로잉 목록에서 받은 nextCursor를 전달하세요.',
  })
  @ApiOkResponse({ type: PostListResponse })
  listMyFollowingPosts(
    @Req() req: UserRequest,
    @Query() page: PostPageQuery,
  ): Promise<PostListResponse> {
    return this.list(req.userId, page, { kind: 'FOLLOWING' });
  }

  @Get('users/me/bookmarks')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: '내 북마크 게시글 조회',
    description:
      '로그인 회원이 최근 저장한 순서로 조회합니다. 저장을 취소한 뒤 다시 저장하면 최신 항목으로 이동합니다.',
  })
  @ApiOkResponse({ type: MyBookmarkListResponse })
  listMyBookmarks(
    @Req() req: UserRequest,
    @Query() page: PostPageQuery,
  ): Promise<MyBookmarkListResponse> {
    const viewerId = req.userId;
    return this.page(page, { kind: 'BOOKMARK', id: viewerId }, (after) =>
      this.posts.bookmarks({ viewerId, limit: page.limit, after }),
    );
  }
  private list(viewerId: string, page: PostPageQuery, scope: PostFeedScope) {
    const cursorScope: CursorScope =
      scope.kind === 'FOLLOWING' ? { kind: scope.kind, id: viewerId } : scope;
    return this.page(page, cursorScope, (after) =>
      this.posts.list({ scope, viewerId, limit: page.limit, after }),
    );
  }
  private async page<T>(
    page: PostPageQuery,
    scope: CursorScope,
    load: (after?: PostListPosition) => Promise<PostPage<T>>,
  ) {
    try {
      const { items, next } = await load(
        page.cursor ? decodePostCursor(scope, page.cursor) : undefined,
      );
      return {
        data: items,
        pagination: { nextCursor: next ? encodePostCursor(scope, next) : null },
      };
    } catch (error) {
      if (error instanceof PostError)
        throw new ApiHttpException(404, error.code, error.message);
      if (error instanceof StorageUnavailable)
        throw new ApiHttpException(
          503,
          'STORAGE_UNAVAILABLE',
          '미디어 주소를 발급할 수 없습니다.',
        );
      throw error;
    }
  }
}
