'use client';
import { useParams } from 'next/navigation';
import { GameGate } from '@/components/Gate';
import GameEdit from '@/components/GameEdit';

export default function Page() {
  const { id } = useParams();
  return <GameGate><GameEdit id={String(id)} /></GameGate>;
}
