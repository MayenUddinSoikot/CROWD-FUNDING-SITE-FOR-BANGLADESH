import { Card } from "@/components/ui";
import { ChatLog } from "@/components/ChatLog";
import { ChatBox } from "@/components/ChatBox";
import { sendToCreator } from "./club-actions";
import type { ClubMessage } from "@/lib/club";

/* The member's side of the club chat. Only rendered when they are on
   the creator's exclusive tier — the database would refuse them
   anyway, but offering a box that always errors is its own kind of
   rudeness. */

export function ClubChat({
  accessKey,
  creatorName,
  messages,
}: {
  accessKey: string;
  creatorName: string;
  messages: ClubMessage[];
}) {
  return (
    <Card className="mt-6 flex max-h-[70vh] flex-col p-5">
      <div className="border-b border-foreground/10 pb-3">
        <p className="font-bold">
          <span aria-hidden="true">✦</span> Message {creatorName}
        </p>
        <p className="mt-0.5 text-xs text-muted">
          Just the two of you. Nobody else in the club sees this.
        </p>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <ChatLog
          messages={messages}
          mineIsCreator={false}
          emptyLine={`Say hello to ${creatorName}. You are in their club — this goes straight to them.`}
        />
      </div>

      <ChatBox
        action={sendToCreator}
        hidden={{ key: accessKey }}
        placeholder={`Write to ${creatorName}…`}
      />
    </Card>
  );
}
