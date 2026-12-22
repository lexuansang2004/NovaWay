import { nanoWords } from '@novaway/shared-types';
import trained from './nano-intents.json';

const weights: Record<string,number[]> = trained.weights;

// A low score or a small margin routes to clarification or opt-in classification.
export function classifyNano(query: string) {
  const input = nanoWords(query).replace(/\b(?:hey|na no|nano|oi|nha|nhe|dum|giup|ho minh|vay|nhi|ha|a)\b/g,' ').trim().replace(/\s+/g,' ');
  if (/^(?:xin chao|chao|hello|hi|alo|ban co do khong|co nghe minh khong|ban co nghe thay minh khong|ban la ai|ban ten gi)(?: ban)?$/.test(input)) return 'greet';
  if (/^(?:ok |minh |xin )?(?:cam on|cam on ban|thanks|thank you)(?: rat nhieu| nhieu)?$/.test(input)) return 'thanks';
  if (/^(?:ban |em )?(?:co the )?(?:giup|ho tro|lam)(?: minh| toi| anh)?(?: duoc)? (?:nhung )?gi$/.test(nanoWords(query).replace(/^(?:hey )?nano(?: oi)? /,''))) return 'help';
  if (/^(?:ban |may )?(?:lam duoc gi|co the lam gi|co the lam duoc gi|biet lam gi|minh nen hoi gi|hoi gi duoc|huong dan su dung)$/.test(input)) return 'help';
  if (/^(?:ban )?(?:noi|doc|nhac|lap) lai(?: mot lan nua| lan nua| cau vua roi| cho minh| di)?$/.test(input)) return 'repeat';
  if (/\b(?:may gio|thoi tiet|gia xe|bao nhieu tien|do xang|loi bai hat|khong buon ngu|khong met|khong muon|qua toc do|vuot toc do|chay qua nhanh|doi tuyen)\b/.test(input)) return 'other';
  if (/\b(?:buon ngu|ngu gat|met moi)\b/.test(input)) return 'rest';
  if (/\b(?:gioi han toc do|toc do toi da|duoc phep chay|toc do cho phep)\b/.test(input)) return 'limit';
  if (/\b(?:re|queo) (?:trai|phai|ben|huong|o dau)\b/.test(input)) return 'turn';
  const words = input.split(' ');
  const keys = new Set([...words,...words.slice(1).map((w,i)=>words[i]+' '+w)]);
  const scores = trained.labels.map(label=>({label,value:0}));
  let pairs = 0;
  for (const key of keys) {
    if (!Object.hasOwn(weights,key)) continue;
    if (key.includes(' ')) pairs++;
    weights[key].forEach((w,j)=>{scores[j].value+=w;});
  }
  scores.sort((a,b)=>b.value-a.value);
  const [best, second] = scores;
  if (!pairs || best.value < 1600 || best.value-second.value < 800) return undefined;
  return best.label;
}
