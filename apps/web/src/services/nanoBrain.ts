import { nanoProviderInput, nanoWords, privateNanoRequest } from '@novaway/shared-types';
import { classifyNano } from './nanoLanguage';
import { ApiError, apiClient } from '@/lib/apiClient';
import { getToken } from './authService';
import { parseDrivingIntent, type DrivingIntent, type AssistantAnswer } from './drivingAssistant';

const allowed = ['turn', 'distance', 'eta', 'speed', 'limit', 'vehicle', 'safety', 'ttc', 'rest'] as const;
type ReadTool = (typeof allowed)[number];
type Settings = { brief: boolean; major: boolean };
type Provider = 'gemini' | 'openai';
export const changes = {
  brief: 'Trả lời ngắn gọn',
  normal: 'Trả lời tiêu chuẩn',
  major: 'Ghi nhớ ưu tiên đường lớn',
  clear: 'Xóa toàn bộ sở thích Nano',
};
export type Change = keyof typeof changes;
export type Decision = { intent?: DrivingIntent; answer: AssistantAnswer };
const message = (text: string, status: AssistantAnswer['status'] = 'AVAILABLE'): Decision => ({
  answer: { text, status },
});
const replies = {
  greet: 'Nano đây, mình đang đồng hành cùng bạn. Bạn muốn hỏi gì?',
  thanks: 'Rất vui được đồng hành cùng bạn.',
  help: 'Bạn có thể hỏi về xe, tốc độ, hướng rẽ, quãng đường hoặc thời gian đến.',
};
export function settingsText(s: Settings) {
  return (
    (s.brief ? 'Trả lời ngắn gọn.' : 'Trả lời tiêu chuẩn.') +
    (s.major ? ' Bạn thích đường lớn. Chưa tự động thay đổi tuyến.' : '')
  );
}
export function concise(answer: AssistantAnswer, brief: boolean) {
  if (!brief || answer.status !== 'AVAILABLE') return answer;
  return {
    ...answer,
    text: answer.text
      .replace(/^Tốc độ hiện tại /, '')
      .replace(' đến điểm đến.', '.')
      .replace(' theo tuyến hiện tại.', '.'),
  };
}

export class NanoBrain {
  provider: Provider | null = null;
  enabled = false;
  preferences: Settings | null = null;
  proposed: Change | null = null;
  history: ReadTool[] = [];
  private task?: AbortController;
  private turn?: AbortController;
  readonly scope: string | null;
  private refresh: () => void;
  constructor(scope: string | null, refresh: () => void) {
    this.scope = scope;
    this.refresh = refresh;
  }
  cancel() {
    this.task?.abort();
    this.task = undefined;
  }
  reset() {
    this.cancel();
    this.enabled = false;
    this.history = [];
    this.preferences = null;
    this.proposed = null;
    this.provider = null;
  }
  toggle() {
    this.cancel();
    this.enabled = !!this.provider && !this.enabled;
    this.history = [];
    this.proposed = null;
    this.refresh();
  }
  private session() {
    this.cancel();
    const task = (this.task = new AbortController());
    const token = getToken(),
      tripId = this.scope?.split(':')[1];
    const current = () => !!this.scope && !!token && token === getToken() && !document.hidden && !task.signal.aborted;
    const timeout = setTimeout(() => task.abort(), 12000);
    return { token, tripId, current, control: { signal: task.signal }, finish: () => clearTimeout(timeout) };
  }
  async settings(change?: Change) {
    const { token, tripId, current, control, finish } = this.session();
    try {
      if (!token || !current()) return false;
      if (!change) {
        const { provider } = await apiClient.get<{ provider: Provider | null }>('/nano/status', token, control);
        if (!current()) return false;
        this.provider = provider === 'gemini' || provider === 'openai' ? provider : null;
      }
      const result = change
        ? await apiClient.put<Settings>(
            '/nano/preferences',
            { tripId, preference: change, confirmed: true },
            token,
            control,
          )
        : await apiClient.post<Settings>('/nano/preferences', { tripId }, token, control);
      if (!current()) return false;
      this.preferences = result;
      this.proposed = null;
      this.refresh();
      return true;
    } catch {
      return false;
    } finally {
      finish();
    }
  }
  remember(intent: DrivingIntent) {
    if (allowed.some((t) => t === intent)) this.history = [...this.history, intent as ReadTool].slice(-4);
  }
  async resolve(query: string, ask: (intent: DrivingIntent) => AssistantAnswer): Promise<Decision> {
    this.turn?.abort();
    if (privateNanoRequest(query)) return message('Mình không thể đọc thông tin cá nhân hoặc dữ liệu riêng. Bạn có thể hỏi về chuyến đi hiện tại.', 'UNKNOWN');
    const intent = parseDrivingIntent(query);
    let tool: string = intent;
    if (intent === 'unrecognized') {
      const words = nanoWords(query);
      const last = this.history.at(-1);
      if (/^(?:con |the )?(?:bay gio|luc nay|gio)(?: thi)? sao$/.test(words) && last) tool = last;
      else if (last === 'distance' && /^(?:con |the )?(?:thoi gian|bao lau)(?: thi sao)?$/.test(words)) tool = 'eta';
      else if (last === 'speed' && /^(?:con |the )?(?:gioi han|toi da)(?: thi sao)?$/.test(words)) tool = 'limit';
      else tool = classifyNano(query) ?? 'unrecognized';
      if (tool === 'other') return message('Mình chưa xác định được thông tin đó. Bạn muốn biết tốc độ, hướng rẽ hay còn bao lâu nữa tới nơi?', 'UNKNOWN');
      const safe = nanoProviderInput(query);
      if (tool === 'unrecognized' && safe && this.enabled && this.provider) {
        const { token, tripId, current, control, finish } = this.session();
        this.turn = this.task;
        try {
          if (!token || !current()) return message('Phiên đã đóng.', 'UNKNOWN');
          const result = await apiClient.post<{ tool: string }>(
            '/nano/turn',
            { tripId, query: safe, provider: this.provider, history: this.history, consent: true },
            token,
            control,
          );
          if (!current()) return message('Phiên đã đóng.', 'UNKNOWN');
          tool = result.tool;
        } catch (error) {
          if (error instanceof ApiError && error.status === 429)
            return message('Hôm nay mình đã hết lượt AI trực tuyến. Mình vẫn có thể xem đường đi và tốc độ cho bạn.', 'UNKNOWN');
          if (error instanceof ApiError && [401,403].includes(error.status))
            return message('Mình không xác nhận được phiên chuyến đi. Bạn kiểm tra lại khi đã dừng xe nhé.', 'UNKNOWN');
          return message('Mình chưa kết nối được với AI trực tuyến. Bạn đang hỏi về đường đi hay thời gian tới nơi?', 'UNKNOWN');
        } finally {
          finish();
        }
      }
    }
    if (tool === 'repeat') {
      if (!this.history.length) return message('Bạn muốn mình nhắc lại thông tin nào của chuyến đi?', 'UNKNOWN');
      tool = this.history[this.history.length - 1];
    }
    if (tool === 'preferences' && this.preferences) return message(settingsText(this.preferences));
    if (tool === 'major' || tool === 'brief' || tool === 'normal') {
      this.proposed = tool;
      this.refresh();
      return message(changes[tool] + '. Khi đã dừng xe, bạn có thể xác nhận trong bảng Trợ lý. Mình chưa lưu.');
    }
    if (Object.hasOwn(replies, tool)) return message(replies[tool as keyof typeof replies]);
    const chosen = allowed.find((x) => x === tool);
    if (!chosen && intent === 'unrecognized')
      return message('Mình chưa hiểu rõ ý bạn. Bạn muốn hỏi đường còn xa hay mất bao lâu nữa?', 'UNKNOWN');
    const selected = chosen ?? intent;
    this.remember(selected);
    return { intent: selected, answer: concise(ask(selected), !!this.preferences?.brief) };
  }
}
