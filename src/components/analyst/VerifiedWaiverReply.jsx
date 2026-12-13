import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import MessageBubble from '@/components/analyst/MessageBubble';

const tokenPattern = /\[\[WAIVER:(-?[1-9]\d{0,9})\]\]/g;
const unavailable = 'I couldn’t verify an available waiver option in ESPN for your league. (LOW confidence)';
const statusMessage = (content) => ({ role: 'assistant', content });

export default function VerifiedWaiverReply({ message, active }) {
  const text = message.content || '';
  const ids = [...new Set(Array.from(text.matchAll(tokenPattern), match => match[1]))];
  const complete = /^\s*[-*] .+\((?:HIGH|MEDIUM|LOW) confidence\)\s*$/im.test(text);
  const canCheck = active && complete && ids.length > 0 && ids.length <= 5;
  const { data, isPending, isFetching } = useQuery({
    queryKey: ['verify-analyst-waiver', message.turnKey, ids],
    enabled: canCheck,
    retry: false,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const { data } = await base44.functions.invoke('getWaiverTargets', { live: true, player_ids: ids });
      if (data?.verified !== true || data.cached !== false || !Array.isArray(data.targets)) return [];
      return data.targets;
    },
  });

  if (!active) return <MessageBubble message={statusMessage('Earlier waiver advice needs a fresh ESPN check. Ask again for current options.')} />;
  if (!canCheck) return <MessageBubble message={statusMessage(unavailable)} />;
  if (isPending || isFetching) return <p role="status" className="text-sm text-muted-foreground">Checking availability on ESPN…</p>;

  const available = new Map((data || [])
    .filter(player => ['FREEAGENT', 'WAIVERS'].includes(player.availability) && player.name)
    .map(player => [String(player.id), player]));
  if (!ids.every(id => available.has(id))) return <MessageBubble message={statusMessage(unavailable)} />;

  const content = text.replace(tokenPattern, (_, id) => {
    const player = available.get(id);
    return player.availability === 'WAIVERS' ? `${player.name} (waiver claim)` : player.name;
  });
  return <MessageBubble message={{ ...message, content }} />;
}