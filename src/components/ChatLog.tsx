import { messageTime, type ClubMessage } from "@/lib/club";

/* The messages themselves, shared by both sides of the conversation.

   `mine` flips which side is which: the creator sees their own replies
   on the right, and so does the member. Same component, opposite
   point of view, so neither screen can drift from the other. */

export function ChatLog({
  messages,
  mineIsCreator,
  emptyLine,
}: {
  messages: ClubMessage[];
  /** True on the creator's screen, false on the member's. */
  mineIsCreator: boolean;
  emptyLine: string;
}) {
  if (messages.length === 0) {
    return (
      <p className="py-10 text-center text-sm leading-relaxed text-muted">
        {emptyLine}
      </p>
    );
  }

  return (
    <ol className="space-y-2.5 py-2">
      {messages.map((m) => {
        const mine = m.from_creator === mineIsCreator;
        return (
          <li
            key={m.id}
            className={`flex ${mine ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[82%] rounded-2xl px-4 py-2.5 ${
                mine
                  ? "rounded-br-md bg-brand text-white"
                  : "rounded-bl-md bg-foreground/[0.06] text-body"
              }`}
            >
              <p className="whitespace-pre-line text-sm leading-relaxed">
                {m.body}
              </p>
              <p
                className={`mt-1 text-right text-[11px] ${
                  mine ? "text-white/70" : "text-muted"
                }`}
              >
                {messageTime(m.created_at)}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
