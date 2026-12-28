export class SignedOut extends Error {}
export const SIGNED_OUT = "로그인이 풀렸어요. 새 탭에서 로그인한 다음 여기에서 다시 눌러 주세요.";
/** The input lies over all of its label (which is `relative`), so that a finger presses the input itself. */
export const FILE_OVER = "absolute inset-0 size-full cursor-pointer opacity-0 text-[0]";
export const PHOTO_TYPES = "image/jpeg,image/png,image/webp,image/heic,image/heif";

const UPLOAD_ERRORS: Record<string, string> = {
  "too-large": "너무 큰 사진이에요",
  "too-many": "오늘은 더 올릴 수 없어요. 내일 다시 시도해 주세요",
  heic: "HEIC 사진은 아직 올릴 수 없어요",
  unsupported: "JPEG, PNG, WebP만 올릴 수 있어요",
  unreadable: "열 수 없는 사진이에요",
};

export async function uploadPhoto(albumId: string, blob: Blob): Promise<{ assetId?: string; error?: string }> {
  try {
    const response = await fetch(`/api/albums/${albumId}/photos`, { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: blob });
    if (response.status === 401) throw new SignedOut();
    const result = await response.json();
    return response.ok ? { assetId: result.id } : { error: UPLOAD_ERRORS[result.error] ?? "올리지 못했어요" };
  } catch (error) {
    if (error instanceof SignedOut) throw error;
    return { error: "연결이 끊겼어요" };
  }
}

/** Why a chosen file could not be opened. */
export const unopened = (file: File) =>
  /hei[cf]/i.test(file.type + file.name)
    ? `${file.name}: 이 브라우저에서는 HEIC 사진을 열 수 없어요. JPEG로 바꿔 주세요.`
    : `${file.name}: 열 수 없는 파일이에요. JPEG, PNG, WebP 사진을 골라 주세요.`;
