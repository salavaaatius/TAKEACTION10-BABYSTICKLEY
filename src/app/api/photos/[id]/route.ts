import { one } from "@/server/db";
import { z } from "zod";
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success)
    return new Response(null, { status: 404 });
  const note = await one(
    "select n.photo from notes n join checkins c on n.id=c.id join profiles p on p.id=c.goal where p.public and not n.hidden and n.id=$1",
    [id],
  );
  return note?.photo
    ? new Response(new Uint8Array(note.photo), {
        headers: {
          "Content-Type": "image/webp",
          "Cache-Control": "private, no-store",
        },
      })
    : new Response(null, { status: 404 });
}
