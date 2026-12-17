export type SignLevel = 1 | 2 | 3;
export interface SignDefinition { code: string; text: string; level: SignLevel; exact?: boolean }
const entry = (code: string, text: string, level: SignLevel = 1, exact = false): SignDefinition => ({ code, text, level, exact });
/** Meanings checked against QCVN41:2024 annex B/C/D. Speech wording and ranks are NovaWay policy. */
export const trafficSignDictionary: readonly SignDefinition[] = [
  entry('P.102','Cảnh báo, đường cấm đi ngược chiều, không được đi vào.',1,true),
  entry('P.125','Chú ý, đoạn đường cấm vượt.',1,true),
  entry('R.420','Vào khu đông dân cư, giảm tốc độ theo quy định.',1,true),
  entry('P.123a','Chú ý, phía trước cấm rẽ trái.',2,true), entry('P.123b','Chú ý, phía trước cấm rẽ phải.',2,true),
  entry('P.124a','Chú ý, phía trước cấm quay đầu xe, hãy quan sát.',2),
  entry('P.124b','Chú ý, phía trước cấm ô tô quay đầu xe.',2),
  entry('P.124c','Chú ý, phía trước cấm rẽ trái và quay đầu xe.',2),
  entry('P.124d','Chú ý, phía trước cấm rẽ phải và quay đầu xe.',2),
  entry('P.124e','Chú ý, cấm ô tô rẽ trái và quay đầu xe.',2),
  entry('P.124f','Chú ý, cấm ô tô rẽ phải và quay đầu xe.',2),
  entry('P.130','Chú ý, phía trước cấm dừng và đỗ xe.',2),
  entry('P.131a','Chú ý, phía đường có biển cấm đỗ xe.',2),
  entry('P.131b','Chú ý, phía đường có biển cấm đỗ xe vào ngày lẻ.',2),
  entry('P.131c','Chú ý, phía đường có biển cấm đỗ xe vào ngày chẵn.',2),
  entry('R.411','Chú ý, đi đúng hướng quy định trên từng làn đường.',2),
  entry('W.201','Cảnh báo, phía trước có khúc cua nguy hiểm, giảm tốc độ.'),
  entry('W.201a','Cảnh báo, khúc cua nguy hiểm sang trái, giảm tốc độ.',1,true),
  entry('W.201b','Cảnh báo, khúc cua nguy hiểm sang phải, giảm tốc độ.',1,true),
  entry('W.201c','Cảnh báo, cua trái có nguy cơ lật xe, giảm tốc độ.'),
  entry('W.201d','Cảnh báo, cua phải có nguy cơ lật xe, giảm tốc độ.'),
  entry('W.202','Cảnh báo, nhiều khúc cua nguy hiểm liên tiếp, giảm tốc độ.'),
  entry('W.202a','Cảnh báo, nhiều khúc cua nguy hiểm, cua đầu tiên sang trái.'),
  entry('W.202b','Cảnh báo, nhiều khúc cua nguy hiểm, cua đầu tiên sang phải.'),
  entry('W.210','Cảnh báo nguy hiểm, phía trước giao nhau với đường sắt.',1,true),
  entry('W.211','Cảnh báo nguy hiểm, phía trước giao nhau với đường sắt.',1,true),
  entry('W.219','Cảnh báo, phía trước dốc xuống nguy hiểm, chú ý giảm tốc độ.'),
  entry('W.220','Cảnh báo, phía trước dốc lên nguy hiểm, giữ khoảng cách an toàn.'),
  entry('W.222a','Cảnh báo, mặt đường trơn trượt, chú ý giảm tốc độ.'),
  entry('W.222b','Cảnh báo, lề đường nguy hiểm, giữ xe trong phần đường.'),
  entry('W.225','Cảnh báo, khu vực trường học, chú ý trẻ em.',1,true),
  entry('R.301','Chú ý, đi theo hướng bắt buộc ghi trên biển phía trước.',3),
  entry('R.301a','Chú ý, phía trước bắt buộc đi thẳng theo biển.',3),
  entry('R.301b','Bắt buộc rẽ phải phía trước.',3,true), entry('R.301c','Bắt buộc rẽ trái phía trước.',3,true),
  entry('R.301d','Chú ý, phía trước bắt buộc rẽ phải tại giao lộ.',3),
  entry('R.301e','Chú ý, phía trước bắt buộc rẽ trái tại giao lộ.',3),
  entry('R.301f','Chú ý, chỉ đi thẳng hoặc rẽ phải theo biển.',3),
  entry('R.301g','Chú ý, chỉ đi thẳng hoặc rẽ trái theo biển.',3),
  entry('R.301h','Chú ý, chỉ rẽ trái hoặc rẽ phải theo biển.',3),
  entry('P.101','Cảnh báo, phía trước đường cấm, không được đi vào.'),
  entry('P.104','Chú ý, phía trước cấm mô tô, quan sát biển phụ.',2),
  entry('R.122','Chú ý, phía trước bắt buộc dừng lại theo biển.'),
  entry('W.203a','Chú ý, phía trước đường thu hẹp cả hai bên.'),
  entry('W.203b','Chú ý, phía trước đường thu hẹp bên trái, giảm tốc độ.'),
  entry('W.203c','Chú ý, phía trước đường thu hẹp bên phải, giảm tốc độ.'),
  entry('W.204','Cảnh báo, phía trước có đường hai chiều, chú ý quan sát.'),
  entry('W.206','Chú ý, phía trước có giao nhau theo vòng xuyến.',2),
  entry('W.208','Chú ý, giao nhau với đường ưu tiên, chủ động nhường đường.'),
  entry('W.209','Chú ý, phía trước giao nhau có đèn tín hiệu.',2),
  entry('W.212','Cảnh báo, phía trước cầu hẹp, giảm tốc và quan sát.'),
  entry('W.213','Chú ý, phía trước cầu tạm, quan sát giới hạn trên biển.'),
  entry('W.214','Cảnh báo, phía trước có cầu quay hoặc cầu cất.'),
  entry('W.216a','Cảnh báo, phía trước đường ngầm, chú ý tình trạng nước.'),
  entry('W.216b','Cảnh báo, đường ngầm có nguy cơ lũ quét, chú ý.'),
  entry('W.217','Chú ý, phía trước bến phà, tuân theo hướng dẫn.',2),
  entry('W.218','Chú ý, phía trước cửa chui, quan sát chiều cao xe.'),
  entry('W.221a','Cảnh báo, mặt đường lồi lõm, chú ý giảm tốc độ.'),
  entry('W.221b','Chú ý, phía trước có gờ giảm tốc, giảm tốc độ.'),
  entry('W.224','Cảnh báo, có đường người đi bộ cắt ngang phía trước.'),
  entry('W.226','Chú ý, có đường người đi xe đạp cắt ngang phía trước.'),
  entry('W.227','Cảnh báo, phía trước có công trường, chú ý giảm tốc độ.'),
  entry('W.228a','Cảnh báo, phía trước có nguy cơ đá lở, chú ý.'),
  entry('W.228b','Cảnh báo, phía trước có nguy cơ đá lở, chú ý.'),
  entry('W.228c','Cảnh báo, phía trước có sỏi đá bắn lên, giảm tốc độ.'),
  entry('W.228d','Cảnh báo, phía trước nền đường yếu, chú ý giảm tốc độ.'),
  entry('W.230','Cảnh báo, phía trước có gia súc qua đường, giảm tốc độ.'),
  entry('W.231','Cảnh báo, phía trước có thú rừng qua đường, chú ý.'),
];
const definitions = new Map(trafficSignDictionary.map(d => [d.code, d]));
const aliases: Record<string,string> = { 'P.124':'P.124a', 'P.131':'P.131a', 'W.222':'W.222a' };
export function vietnameseInteger(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 200) throw Error('Invalid speed value');
  const digits=['không','một','hai','ba','bốn','năm','sáu','bảy','tám','chín'];
  if(n<10)return digits[n];
  if(n>=100){const rest=n%100;return digits[Math.floor(n/100)]+' trăm'+(rest?' '+(rest<10?'linh ':'')+vietnameseInteger(rest):'');}
  const tens=Math.floor(n/10),unit=n%10;
  return (tens===1?'mười':digits[tens]+' mươi')+(unit?' '+(unit===5?'lăm':unit===1&&tens>1?'mốt':digits[unit]):'');
}
export function resolveTrafficSign(raw: string): SignDefinition | null {
  const match=raw.trim().match(/^([PWRI])\.(\d{3})([a-z]?)(?:\((\d{1,3})\))?$/i);
  if(!match)return null;
  const base=match[1].toUpperCase()+'.'+match[2]+match[3].toLowerCase();
  if(base==='P.127') {
    if(!match[4])return entry(base,'Chú ý, phía trước có biển giới hạn tốc độ, hãy quan sát.');
    const speed=Number(match[4]);if(speed<1||speed>200)return null;
    return entry(`P.127(${speed})`,`Chú ý, tốc độ tối đa ${vietnameseInteger(speed)} ki-lô-mét trên giờ.`,1,true);
  }
  if(match[4])return null;
  if(/^I\.407[a-c]?$/.test(base)||/^W\.205[a-e]?$/.test(base))return entry(base,'',3);
  return definitions.get(aliases[base]??base)??null;
}
