export * from './lib/http';
export * from './generated/api';
export type {
  BrandResponse,
  InterestResponse,
  CreateBrandRequest,
  CreateInterestRequest,
  UpdateBrandRequest,
  UpdateInterestRequest,
  RegisterSampleRequest,
  RegisterSampleResponse,
  GetSampleResponse,
  HealthResponseDto,
  MyProfileResponse,
  ReplaceProfileRequest,
  SignupConsentRequest,
  SocialLoginRequest,
  SocialLoginRequestProvider,
  SocialLoginResponse,
  IssueUploadRequest,
  IssueUploadRequestContentType,
  IssueUploadResponse,
  ListInterestsParams,
  SearchBrandsParams,
} from './generated/model';

import type {
  ApiErrorDetail,
  OffsetPageInfo,
  CursorPageInfo,
} from './generated/model';

type Failure = { error: ApiErrorDetail; data?: never; pagination?: never };
export type ApiResponse<T> = { data: T; error?: never } | Failure;
export type OffsetPageResponse<T> =
  { data: T[]; pagination: OffsetPageInfo; error?: never } | Failure;
export type CursorPageResponse<T> =
  { data: T[]; pagination: CursorPageInfo; error?: never } | Failure;
