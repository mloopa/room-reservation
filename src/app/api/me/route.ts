import { connection } from "next/server";
import { lastContact } from "@/lib/booking";
import { json } from "@/lib/http";
import { messages } from "@/lib/messages";
import { semesterEndIso } from "@/lib/semester";
import { warsawTodayIso } from "@/lib/time";
import { currentViewer } from "@/lib/viewer";

export async function GET() {
  await connection();
  try {
    const viewer = await currentViewer();
    const semesterEnd = semesterEndIso(warsawTodayIso());
    if (!viewer) return json({ viewer: null, semesterEnd });
    const contact = await lastContact(viewer.email);
    return json({ viewer, contact, semesterEnd });
  } catch {
    return json({ ok: false, message: messages.loadError }, 500);
  }
}
