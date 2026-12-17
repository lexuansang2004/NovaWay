import { BadRequestException } from '@nestjs/common';

export interface PublicContact { account_id: string; public_name: string }
export const isAccountHandle = (value: string) => /^nwu_[a-f0-9]{36}$/.test(value);
export function contactName(handle: string, name: string | null): string {
  return name?.trim() || 'Thành viên NovaWay · ' + handle.slice(-6);
}
export function normalizeContactName(value: string): string {
  const result = value.normalize('NFC').trim().replace(/ {2,}/g, ' ');
  if (result.length > 80 || (result && (!/\p{L}/u.test(result) || !/^[\p{L}\p{M}\p{N} .’'()-]+$/u.test(result)))) {
    throw new BadRequestException({ error_code: 'VALIDATION_ERROR', message: 'Tên tối đa 80 ký tự, dùng chữ, số và dấu phân cách thông thường.' });
  }
  return result;
}
export function contactQuery(value: string): { kind: 'email' | 'handle'; value: string } {
  const query = value.trim();
  if (isAccountHandle(query)) return { kind: 'handle', value: query };
  if (query.length <= 255 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(query)) return { kind: 'email', value: query.toLowerCase() };
  throw new BadRequestException({ error_code: 'CONNECTION_QUERY_INVALID', message: 'Nhập đúng email đăng ký hoặc quét QR tài khoản. Tìm bằng số điện thoại chưa hỗ trợ khi chưa xác minh số.' });
}
