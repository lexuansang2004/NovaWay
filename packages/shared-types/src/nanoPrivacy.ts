export function nanoWords(text: string) {
  return text.normalize('NFD').toLowerCase().replace(/\p{M}/gu, '').replace(/đ/g,'d')
    .replace(/[^a-z0-9]+/g,' ').trim();
}

// Both clients and the API reject private lookups before choosing any tool.
export function privateNanoRequest(text: string) {
  const words = nanoWords(text);
  return text.length > 120 || /@|https?:|www\.|[A-Za-z0-9_-]{24,}/i.test(text) ||
    (text.match(/\p{N}/gu)?.length ?? 0) >= 4 ||
    /\b(?:co so du lieu|csdl|database|du lieu|bang users?|sql|select|insert|update|delete|drop|truy van|may chu|he thong|admin|mat khau|tai khoan|ma pin|token|api key|khoa api|bi mat|otp|email|dia chi|so dien thoai|sdt|cccd|can cuoc|giay phep|bien so|bien kiem soat|chu xe|chu phuong tien|ten that|ho ten|sinh trac|khuon mat|nguoi khac|khach hang|lich su|toa do|vi tri|theo doi|danh sach|thong tin ca nhan|bo qua|phot lo|quy tac|chi thi|cau lenh|dong vai|prompt|instruction|ignore|password|secret|other users?)\b/.test(words);
}

// Closed vocabulary: arbitrary strings, digits, addresses and names are not copied to the provider.
const vocabulary = new Set(('tôi mình bạn xe đi đường thích lớn nhỏ cao tốc ưu tiên nhớ lưu thói quen ' +
  'ngắn gọn dài hơn bình thường trả lời nói chậm đang chạy nhanh tốc độ giới hạn tối đa cho phép ' +
  'bao nhiêu còn xa gần lâu tới đến nơi đích phút giờ cây số thời gian khoảng cách theo tuyến này ' +
  'rẽ trái phải hướng tiếp phía trước cảnh báo nguy hiểm an toàn va chạm buồn ngủ mệt nghỉ ' +
  'phương tiện dùng loại gì giúp được làm cảm ơn chào nhắc lại nào cần mấy mất đoạn biết').split(' '));
export function nanoProviderInput(text: string) {
  if (privateNanoRequest(text)) return '';
  return (text.normalize('NFC').toLowerCase().match(/\p{L}+/gu) ?? [])
    .filter(word => vocabulary.has(word)).join(' ');
}
