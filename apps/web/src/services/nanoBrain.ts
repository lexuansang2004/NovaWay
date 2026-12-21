import { apiClient } from '@/lib/apiClient';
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
    const timeout = setTimeout(() => task.abort(), 6000);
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
    const intent = parseDrivingIntent(query);
    let tool: string = intent;
    if (intent === 'unrecognized') {
      if (/^(?:nhắc lại|nói lại|đọc lại)[.!?]*$/iu.test(query.trim())) tool = 'repeat';
      else if (this.enabled && this.provider) {
        if (/@|\d{4,}|\d+[.,]\d{3}|https?:|[A-Za-z0-9_-]{24,}/i.test(query))
          return message('Hãy hỏi lại mà không kèm thông tin cá nhân.', 'UNKNOWN');
        const { token, tripId, current, control, finish } = this.session();
        this.turn = this.task;
        try {
          if (!token || !current()) return message('Phiên đã đóng.', 'UNKNOWN');
          const result = await apiClient.post<{ tool: string }>(
            '/nano/turn',
            { tripId, query, provider: this.provider, history: this.history, consent: true },
            token,
            control,
          );
          if (!current()) return message('Phiên đã đóng.', 'UNKNOWN');
          tool = result.tool;
        } catch {
          return message('AI chưa sẵn sàng. Bạn vẫn có thể hỏi “Còn bao xa” hoặc “Tốc độ hiện tại”.', 'UNKNOWN');
        } finally {
          finish();
        }
      }
    }
    if (tool === 'repeat') tool = this.history.at(-1) ?? 'unknown';
    if (tool === 'preferences' && this.preferences) return message(settingsText(this.preferences));
    if (tool === 'major' || tool === 'brief' || tool === 'normal') {
      this.proposed = tool;
      this.refresh();
      return message(changes[tool] + '. Khi đã dừng xe, bạn có thể xác nhận trong bảng Trợ lý. Mình chưa lưu.');
    }
    if (Object.hasOwn(replies, tool)) return message(replies[tool as keyof typeof replies]);
    const chosen = allowed.find((x) => x === tool);
    if (!chosen && intent === 'unrecognized') return message(replies.help, 'UNKNOWN');
    const selected = chosen ?? intent;
    this.remember(selected);
    return { intent: selected, answer: concise(ask(selected), !!this.preferences?.brief) };
  }
}
