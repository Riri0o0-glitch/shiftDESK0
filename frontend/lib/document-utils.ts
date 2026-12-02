export const DOCUMENT_ACCEPT = '.pdf,.docx,.txt,image/*'
export const MAX_DOCUMENT_BYTES = 15 * 1024 * 1024

const ALLOWED_DOCUMENT_NAME = /\.(pdf|docx|txt|png|jpe?g|gif|webp|svg|heic)$/i

export function documentFileError(file: File): string | null {
  if (!ALLOWED_DOCUMENT_NAME.test(file.name) && !file.type.startsWith('image/')) {
    return 'unsupported type'
  }
  if (file.size > MAX_DOCUMENT_BYTES) {
    return 'over 15 MB'
  }
  return null
}
