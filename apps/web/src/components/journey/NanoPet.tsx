import { useState } from 'react';
import kitten from './nano-kitten.png';
import poses from './nano-poses.png';
import './nanoPet.css';

const moves = ['wave','run','jump'] as const;
export function NanoPet({move}: {move?: typeof moves[number]}) {
  const [index,setIndex] = useState(0);
  const [failed,setFailed] = useState(false);
  const pose = move ?? moves[index];
  const pet = <span key={pose} className={'nano-pet nano-pet-' + pose}>
    <img src={kitten} alt={move ? '' : 'Mèo Nano'} draggable={false} className="nano-still" />
    {!failed && <img src={poses} alt="" draggable={false} className="nano-frames"
      onLoad={e => e.currentTarget.parentElement?.classList.add('nano-ready')}
      onError={() => setFailed(true)} />}
  </span>;
  return move ? <span aria-hidden="true" className="size-10 shrink-0">{pet}</span> :
    <button type="button" aria-label="Đổi động tác của mèo Nano" className="size-16 shrink-0 rounded-xl"
      onClick={() => setIndex(i => (i+1) % moves.length)}>{pet}</button>;
}
