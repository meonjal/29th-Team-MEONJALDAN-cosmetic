import { InAppNotificationModule } from '../in-app-notification/in-app-notification.module';
import { UserFollowTx } from './application/user-follow.tx';
import { UserFollowCommandPort } from './application/outbound/user-follow-command.port';
import { UserFollowCommandAdapter } from './infra-persistence/command/user-follow-command.adapter';
import { UserFollowController } from './presentation/user-follow.controller';
import { PhotoDeletionPort } from './application/outbound/photo-deletion.port';
import { ProfilePhotoCleanup } from './application/profile-photo-cleanup';
import { PhotoDeletionAdapter } from './infra-persistence/command/photo-deletion.adapter';
import { SessionModule } from '../auth/session.module';
import { StorageModule } from '../storage/storage.module';
import { Module } from '@nestjs/common';
import { PersistenceModule } from '../app/persistence.module';
import { ProfilePhotoService } from './application/profile-photo.service';
import { ProfilePhotoUploadController } from './presentation/profile-photo-upload.controller';
import {
  UserFollowUseCase,
  UserUseCase,
  IssueProfilePhotoUploadUrlUseCase,
  ProfilePhotosUseCase,
  ReadProfilePhotosUseCase,
} from './application';
import { UserCommandPort } from './application/outbound/user-command.port';
import { UserService } from './application/user.service';
import { UserTx } from './application/user.tx';
import { UserCommandAdapter } from './infra-persistence/command/user-command.adapter';
import { MemberQueryController } from './presentation/member-query.controller';
import { UserProfileController } from './presentation/user-profile.controller';
import { UserQueryPort } from './application/outbound/user-query.port';
import { UserQueryAdapter } from './infra-persistence/query/user-query.adapter';

@Module({
  imports: [
    InAppNotificationModule,
    PersistenceModule,
    StorageModule,
    SessionModule,
  ],
  controllers: [
    UserFollowController,
    UserProfileController,
    MemberQueryController,
    ProfilePhotoUploadController,
  ],
  providers: [
    { provide: UserFollowUseCase, useClass: UserFollowTx },
    { provide: UserFollowCommandPort, useClass: UserFollowCommandAdapter },
    UserTx,
    ProfilePhotoService,
    { provide: ReadProfilePhotosUseCase, useExisting: ProfilePhotoService },
    { provide: ProfilePhotosUseCase, useExisting: ProfilePhotoService },
    {
      provide: IssueProfilePhotoUploadUrlUseCase,
      useExisting: ProfilePhotoService,
    },
    ProfilePhotoCleanup,
    { provide: PhotoDeletionPort, useClass: PhotoDeletionAdapter },
    { provide: UserQueryPort, useClass: UserQueryAdapter },
    { provide: UserUseCase, useClass: UserService },
    { provide: UserCommandPort, useClass: UserCommandAdapter },
  ],
  exports: [UserUseCase, ReadProfilePhotosUseCase],
})
export class UserModule {}
