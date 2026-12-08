import { connection } from "next/server";
import { listRooms } from "@/lib/booking";
import { json } from "@/lib/http";
import { messages } from "@/lib/messages";

export async function GET() {
  await connection();
  try {
    const rooms = await listRooms();
    return json({ rooms });
  } catch {
    return json({ ok: false, message: messages.roomsError }, 500);
  }
}
