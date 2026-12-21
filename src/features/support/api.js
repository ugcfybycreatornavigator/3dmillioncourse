import { db, demo } from "../../lib";

export const categories = [
  "Course access",
  "Video playback",
  "Payments",
  "Account",
  "Tools",
  "Other",
];
export const statuses = ["Open", "In progress", "Resolved"];
const storage = "cf-support-demo-v1";
const local = () => JSON.parse(localStorage.getItem(storage) || "[]");
const write = (rows) => localStorage.setItem(storage, JSON.stringify(rows));

async function result(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}
async function pages(query) {
  const rows = [];
  for (;;) {
    const next = await result(query().range(rows.length, rows.length + 199));
    rows.push(...next);
    if (next.length < 200) return rows;
  }
}
export function tickets(user, admin) {
  if (demo)
    return local()
      .filter((t) => admin || t.owner_id === user.id)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  return pages(() => {
    const query = db
      .from("support_tickets")
      .select("*")
      .order("updated_at", { ascending: false })
      .order("id");
    return admin ? query : query.eq("owner_id", user.id);
  });
}
export function messages(id) {
  if (demo) return local().find((t) => t.id === id)?.messages || [];
  return pages(() =>
    db
      .from("support_messages")
      .select("*")
      .eq("ticket_id", id)
      .order("created_at")
      .order("id"),
  );
}
export function screenshot(mid) {
  if (demo)
    return local()
      .flatMap((t) => t.messages)
      .find((m) => m.id === mid)?.image;
  return result(db.rpc("support_image", { mid }));
}
export async function send(user, profile, args) {
  if (!demo) return result(db.rpc("support_send", args));
  const rows = local();
  const now = new Date().toISOString();
  const row = args.ticket
    ? rows.find((t) => t.id === args.ticket)
    : {
        id: crypto.randomUUID(),
        owner_id: user.id,
        requester: profile?.name || "Learner",
        email: user.email,
        subject: args.title,
        category: args.topic,
        messages: [],
      };
  if (!args.ticket) rows.push(row);
  const staff = row.owner_id !== user.id;
  row.messages.push({
    id: crypto.randomUUID(),
    staff,
    body: args.content,
    created_at: now,
    has_image: !!args.image_data,
    image: args.image_data,
  });
  row.updated_at = now;
  row.status = staff ? "In progress" : "Open";
  write(rows);
  return row.id;
}
export async function changeStatus(ticket, status) {
  if (!demo)
    return result(
      db.rpc("support_status", {
        ticket: ticket.id,
        new_status: status,
        expected: ticket.updated_at,
      }),
    );
  const rows = local();
  Object.assign(
    rows.find((t) => t.id === ticket.id),
    { status, updated_at: new Date().toISOString() },
  );
  write(rows);
}

export async function prepareImage(file) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 10 * 1024 * 1024
  )
    throw Error("Choose a PNG, JPG or WebP image up to 10 MB.");
  const image = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1920 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.9, 0.75, 0.55]) {
      const jpeg = canvas.toDataURL("image/jpeg", quality).split(",")[1];
      if (jpeg && jpeg.length < 2796200) return jpeg;
    }
    throw Error("Please choose a smaller screenshot.");
  } finally {
    image.close();
  }
}
