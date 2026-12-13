import MessageBubble from '@/components/analyst/MessageBubble';
import VerifiedWaiverReply from '@/components/analyst/VerifiedWaiverReply';

const waiverQuestion = /\b(waiv\w*|free[ -]agents?|pick[ -]?ups?|stream(?:er|ing)?|unrostered|available|wire|faab|claim|add|uneven|[23][ -]for[ -][12])\b/i;
const waiverAdvice = /\b(waivers?|free[ -]agents?|unrostered|on the wire|faab|pick up|pickup|waiver claim|available to add)\b/i;

export default function AnalystReplies({ messages, conversationId }) {
  const turns = [];
  for (const message of messages) {
    if (message.role === 'user' || !turns.length) turns.push([]);
    turns[turns.length - 1].push(message);
  }

  return turns.map((turn, index) => {
    const user = turn.find(message => message.role === 'user');
    const replies = turn.filter(message => message.role === 'assistant' && message.content?.trim());
    const waiver = waiverQuestion.test(user?.content || '') || turn.some(message =>
      message.role === 'assistant' && (message.content?.includes('[[WAIVER:') || waiverAdvice.test(message.content || '') ||
      message.tool_calls?.some(tool => tool.name?.includes('getWaiverTargets'))));
    const key = `${conversationId}:${index}`;

    if (!waiver) return turn.map((message, i) => <MessageBubble key={`${key}:${i}`} message={message} />);
    const reply = replies[replies.length - 1];
    return <div key={key} className="contents">
      {user && <MessageBubble message={user} />}
      {reply && <VerifiedWaiverReply message={{ ...reply, turnKey: key }} active={index === turns.length - 1} />}
    </div>;
  });
}