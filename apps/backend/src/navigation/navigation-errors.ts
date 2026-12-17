import { ServiceUnavailableException } from '@nestjs/common';
export const navigationUnavailable = () => new ServiceUnavailableException({ error_code: 'NAVIGATION_UNAVAILABLE', message: 'Dịch vụ chỉ đường chưa sẵn sàng. Vui lòng thử lại sau.' });
export const navigationInstructionsUnavailable = () => new ServiceUnavailableException({ error_code: 'NAV_INSTRUCTIONS_UNAVAILABLE', message: 'Chưa nhận được chỉ dẫn tiếng Việt cho tuyến này. Vui lòng thử lại sau.' });
