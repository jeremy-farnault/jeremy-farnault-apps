import { BoardClient } from "@/components/board-client";
import { getOrCreateBoard } from "@/lib/queries";
import { requireUserId } from "@jf/auth";

export default async function OrganiserPage() {
  const userId = await requireUserId("organiser");

  const { boardId, columns, cards, tags, cardTagIds } = await getOrCreateBoard(userId);

  return (
    <BoardClient
      boardId={boardId}
      columns={columns}
      cards={cards}
      tags={tags}
      cardTagIds={cardTagIds}
    />
  );
}
