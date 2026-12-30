// 백엔드 ReplaceProfileRequest.nickname과 같은 규칙
export const NICKNAME = /^[가-힣a-zA-Z0-9]{2,12}$/;
export const NICKNAME_RULE =
  '띄어쓰기 없이 한글, 영문, 숫자로 2~12자까지 쓸 수 있어요.';
