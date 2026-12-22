// Synthetic Vietnamese examples only. Run with node apps/web/scripts/train-nano.mjs.
import {writeFileSync} from 'node:fs';
const corpus = {
  distance: 'còn xa không|còn mấy cây số|bao nhiêu ki lô mét nữa|đi mấy cây nữa tới nơi|cách đích bao xa|đường còn dài không|sắp tới nơi chưa|còn bao nhiêu km|còn mấy kilomet|cho biết quãng đường còn lại|gần tới chưa|còn phải đi xa lắm không',
  eta: 'mấy phút nữa tới|đi bao lâu mới đến|còn lâu không|mất bao lâu nữa|thời gian còn lại|đến nơi mất mấy phút|bao nhiêu phút nữa thì tới|bao nhiêu lâu mới tới đích|dự kiến mất bao lâu|đi thêm bao lâu|còn mấy tiếng nữa|mình phải chạy bao lâu nữa',
  speed: 'tôi chạy nhanh cỡ nào|xe mình đang chạy bao nhiêu|hiện giờ tốc độ bao nhiêu|đang đi mấy cây một giờ|vận tốc bây giờ|mình đang chạy mấy cây|tốc độ xe lúc này|xe đi nhanh không|đọc tốc độ hiện tại|chạy được bao nhiêu trên giờ|đang đi nhanh cỡ nào|đang chạy bao nhiêu vậy',
  limit: 'đường này cho chạy tối đa bao nhiêu|giới hạn tốc độ đoạn này|tốc độ cho phép là bao nhiêu|được phép chạy bao nhiêu|ở đây chạy tối đa mấy cây|tốc độ tối đa|đường này cho phép đi bao nhiêu|giới hạn bao nhiêu|đoạn này cho chạy mấy cây|ở đây được chạy bao nhiêu|đường này chạy tối đa bao nhiêu|biển giới hạn tốc độ',
  turn: 'sắp tới rẽ phía nào|đường này đi hướng nào|tiếp theo quẹo bên nào|rẽ trái hay rẽ phải|đi thẳng hay rẽ|ngã tư tới phải làm gì|chỉ đường tiếp đi|hướng rẽ sắp tới|đọc lại chỉ dẫn|quẹo trái hay phải|bao xa nữa thì rẽ|lát nữa rẽ ở đâu',
  safety: 'phía trước có cảnh báo gì|có gì nguy hiểm không|có điểm nguy hiểm nào không|cảnh báo trên đường|tuyến này có gì cần chú ý|có cảnh báo nào phía trước|phía trước cần lưu ý gì|có mốc nguy hiểm không|nhắc cảnh báo an toàn|cảnh báo gì vậy|đằng trước có gì nguy hiểm|có cảnh báo an toàn nào',
  vehicle: 'mình đang đi xe gì|đang dùng xe nào|xe hiện tại là gì|mình lái loại xe gì|thông tin xe hiện tại|tôi lái xe gì|phương tiện đang sử dụng|đi xe nào|xe đang lái là loại gì|xe nào đang dùng|đang sử dụng phương tiện gì|chuyến này dùng xe nào',
  rest: 'tôi buồn ngủ rồi|mình hơi mệt|tôi muốn nghỉ|buồn ngủ quá|anh đang mệt mỏi|cần nghỉ ngơi|buồn ngủ phải làm sao|mắt díp lại rồi|mệt lắm|muốn nghỉ một chút|sắp ngủ gật|tôi thấy buồn ngủ quá',
  ttc: 'có nguy cơ va chạm không|thời gian va chạm|bao lâu nữa thì va chạm|ttc là bao nhiêu|có sắp va chạm không|thời gian tới tiếp xúc|đọc ttc|nguy cơ đâm xe|còn mấy giây thì va chạm|ước tính va chạm|thời gian tiếp xúc|có nguy cơ đâm nhau không',
  other: 'bây giờ mấy giờ|mấy giờ đến nơi|có kẹt xe không|tối nay ăn gì|còn bao nhiêu tiền|đổ xăng ở đâu|bài hát tiếp theo|thời tiết hôm nay|có chuyện gì|đi đâu chơi|bao nhiêu tiền|cho biết giá xe|xe này mua bao nhiêu|mấy giờ rồi|tôi có chạy quá tốc độ không|tôi muốn đổi đường|hết xăng rồi|hôm nay có mưa không',
};
const labels=Object.keys(corpus);
const samples=labels.flatMap((label,y)=>corpus[label].split('|').map(sentence=>{
  const words=sentence.normalize('NFD').replace(/\p{M}/gu,'').replace(/đ/g,'d').split(' ');
  const keys=[...new Set([...words,...words.slice(1).map((w,i)=>words[i]+' '+w)])];
  return {keys,y};
}));
const weights=Object.fromEntries(samples.flatMap(s=>s.keys.map(k=>[k,labels.map(()=>0)])));
for(let epoch=0;epoch<60;epoch++){
  for(let i=0;i<samples.length;i++){
    const {keys,y}=samples[(i*37+epoch)%samples.length];
    const scores=labels.map((_,j)=>Math.exp(keys.reduce((v,k)=>v+weights[k][j],0)));
    const sum=scores.reduce((a,b)=>a+b,0);
    for(const k of keys) for(let j=0;j<labels.length;j++)
      weights[k][j]+=0.12*((j===y?1:0)-scores[j]/sum-0.001*weights[k][j]);
  }
}
for(const k of Object.keys(weights)) weights[k]=weights[k].map(v=>Math.round(v*1000));
writeFileSync(new URL('../src/services/nano-intents.json',import.meta.url),JSON.stringify({labels,weights})+'\n');
console.log(samples.length,'examples,',Object.keys(weights).length,'features');
