'use client';
import { useParams } from 'next/navigation';
import GameEdit from '@/components/GameEdit';

export default function Page() {
  const { id } = useParams();
  return <GameEdit id={String(id)} />;
}
