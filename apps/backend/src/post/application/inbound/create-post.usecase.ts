import { PostDraft, type TagInput } from '../../domain/post';
export class CreatePostCommand {
  readonly draft: PostDraft;
  constructor(
    readonly userId: string,
    input: {
      content?: string;
      mediaUploadIds: string[];
      productTags?: TagInput[];
    },
  ) {
    this.draft = new PostDraft(
      input.content,
      input.mediaUploadIds,
      input.productTags,
    );
  }
}
export abstract class CreatePostUseCase {
  abstract create(
    command: CreatePostCommand,
  ): Promise<{ id: string; createdAt: Date }>;
}
