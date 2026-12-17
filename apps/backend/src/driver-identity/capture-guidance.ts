const generic = 'Cần một khuôn mặt rõ, đủ sáng và nhất quán trong ba lần chụp.';
const messages: Record<string, string> = {
  NO_FACE: 'Chưa thấy khuôn mặt rõ. Nhìn trực diện vào camera, để toàn bộ khuôn mặt ở giữa khung và đủ sáng.',
  MULTIPLE_FACES: 'Trong khung có nhiều khuôn mặt. Chỉ để một mình bạn trước camera rồi thu lại ba khung.',
  FACE_TOO_SMALL: 'Khuôn mặt còn quá nhỏ trong ảnh. Đưa camera gần hơn để khuôn mặt chiếm khoảng một phần ba khung.',
  FACE_CLIPPED: 'Khuôn mặt bị cắt ở mép ảnh. Đưa toàn bộ trán, cằm và hai bên mặt vào giữa khung.',
  TOO_DARK: 'Khuôn mặt thiếu sáng. Bật đèn phía trước hoặc quay về phía nguồn sáng rồi thu lại.',
  TOO_BRIGHT: 'Khuôn mặt bị sáng quá. Tránh đèn chiếu thẳng quá mạnh và điều chỉnh vị trí camera.',
  BLURRED: 'Ảnh khuôn mặt chưa rõ nét. Giữ camera và đầu ổn định, lau ống kính và thu lại khi hình đã rõ.',
  INCONSISTENT: 'Ba khung chưa cho kết quả nhất quán. Giữ cùng một người, nhìn gần trực diện và chỉ đổi góc nhẹ.',
  INVALID_CAPTURE: generic,
};
/** Fixed allowlist only; never surface arbitrary worker data or biometric measurements. */
export function captureGuidance(reason: unknown): string {
  return typeof reason === 'string' && Object.hasOwn(messages, reason) ? messages[reason] : generic;
}
