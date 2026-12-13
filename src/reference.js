export function previewPrompt(look) {
  const pieces = look.pieces.map(
    (x, i) =>
      i +
      1 +
      ". " +
      x.name +
      " (" +
      x.color +
      " " +
      x.type.toLowerCase() +
      ")" +
      (x.url ? " Product page: " + x.url : ""),
  );
  return [
    "Create a single photorealistic, vertical, full-body styling preview on an adult model, with shoes visible and a plain studio backdrop.",
    "Use this exact outfit and the numbered photos on the attached reference sheet. Preserve the silhouettes, visible colors and layering. A text-only purchase tile refers to the exact listed model and color. If an item has no reference image, represent it as described.",
    ...pieces,
    look.reason ? "Styling: " + look.reason : "",
    "If footwear is unspecified, use discreet neutral sneakers. Keep all garments visible as worn. No captions, extra layers or collage.",
  ]
    .filter(Boolean)
    .join("\n");
}

export async function referenceSheet(pieces) {
  const cells = await Promise.all(
    pieces.map(async (piece) => {
      if (!piece.photo) return null;
      const image = new Image();
      image.src = piece.photo;
      await image.decode();
      return image;
    }),
  );
  const columns = Math.min(3, pieces.length);
  const canvas = document.createElement("canvas");
  canvas.width = columns * 300;
  canvas.height = Math.ceil(pieces.length / columns) * 310;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  cells.forEach((img, i) => {
    const x = (i % columns) * 300,
      y = Math.floor(i / columns) * 310;
    ctx.fillStyle = "#f3f1ed";
    ctx.fillRect(x + 5, y + 5, 290, 300);
    if (img) {
      const scale = Math.min(256 / img.width, 225 / img.height);
      ctx.drawImage(
        img,
        x + (300 - img.width * scale) / 2,
        y + 12 + (225 - img.height * scale) / 2,
        img.width * scale,
        img.height * scale,
      );
    } else {
      ctx.fillStyle =
        pieces[i].color === "Multicolor" ? "#bbb" : pieces[i].color;
      ctx.fillRect(x + 120, y + 98, 60, 60);
    }
    ctx.fillStyle = "#222332";
    ctx.font = "bold 16px system-ui";
    ctx.fillText(i + 1 + ". " + pieces[i].name, x + 15, y + 268, 270);
    ctx.font = "15px system-ui";
    ctx.fillText(
      img ? pieces[i].type : "Proposed purchase",
      x + 15,
      y + 288,
      270,
    );
  });
  return canvas.toDataURL("image/jpeg", 0.9);
}
