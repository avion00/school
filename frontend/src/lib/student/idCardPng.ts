/**
 * The digital ID card as a PNG (to keep in the phone's gallery). Drawn on a
 * canvas at CR80 proportions in the theme's brand colour; the QR code is the
 * same one the card shows (taken from a rendered QR canvas).
 */
import type { IdCardPerson, IdCardSchool } from "@/components/ui/IdCard";

const W = 540;
const H = 860;

const cssColor = (name: string, fallback: string) => {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return raw ? `hsl(${raw})` : fallback;
};

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function fit(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t}…`;
}

export async function idCardPng(person: IdCardPerson, school: IdCardSchool, extra: { house?: string | null }, qr: HTMLCanvasElement | null): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const brand = cssColor("--color-primary", "#1e6b45");
  const ink = "#111827";
  const muted = "#4b5563";
  const font = getComputedStyle(document.body).fontFamily || "sans-serif";

  roundRect(ctx, 0, 0, W, H, 36);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = brand;
  ctx.fillRect(0, 0, W, 190);

  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.font = `700 30px ${font}`;
  ctx.fillText(fit(ctx, school.name, W - 60), W / 2, 70);
  ctx.font = `500 20px ${font}`;
  ctx.fillText(fit(ctx, school.location, W - 60), W / 2, 104);
  ctx.font = `600 18px ${font}`;
  ctx.fillText("STUDENT ID CARD", W / 2, 150);

  // Photo, or initials on the brand colour.
  const cx = W / 2;
  const cy = 270;
  ctx.beginPath();
  ctx.arc(cx, cy, 80, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  const photo = person.photoUrl ? await loadImage(person.photoUrl) : null;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 72, 0, Math.PI * 2);
  ctx.clip();
  if (photo) ctx.drawImage(photo, cx - 72, cy - 72, 144, 144);
  else {
    ctx.fillStyle = brand;
    ctx.fillRect(cx - 72, cy - 72, 144, 144);
    ctx.fillStyle = "#ffffff";
    ctx.font = `700 52px ${font}`;
    ctx.textBaseline = "middle";
    ctx.fillText(person.name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase(), cx, cy + 2);
    ctx.textBaseline = "alphabetic";
  }
  ctx.restore();

  ctx.fillStyle = ink;
  ctx.font = `700 34px ${font}`;
  ctx.fillText(fit(ctx, person.name, W - 60), W / 2, 400);
  ctx.fillStyle = muted;
  ctx.font = `500 20px ${font}`;
  ctx.fillText(fit(ctx, person.subtitle, W - 60), W / 2, 434);

  const rows: [string, string][] = [
    ["ID No.", person.idNo],
    ["Date of birth", person.dateOfBirth],
    ["Blood group", person.bloodGroup || "—"],
    ...(extra.house ? ([["House", extra.house]] as [string, string][]) : []),
    ["Valid till", school.validTill],
  ];
  ctx.textAlign = "left";
  rows.forEach(([k, v], i) => {
    const y = 492 + i * 34;
    ctx.fillStyle = muted;
    ctx.font = `500 19px ${font}`;
    ctx.fillText(k, 48, y);
    ctx.fillStyle = ink;
    ctx.font = `600 19px ${font}`;
    ctx.fillText(fit(ctx, v, 220), 200, y);
  });
  if (qr) ctx.drawImage(qr, W - 48 - 130, 470, 130, 130);

  ctx.fillStyle = brand;
  ctx.fillRect(0, H - 70, W, 70);
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.font = `500 18px ${font}`;
  ctx.fillText(fit(ctx, school.website || school.name, W - 60), W / 2, H - 28);
  ctx.restore();

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't make the picture."))), "image/png"));
}
