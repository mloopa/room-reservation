export function parseUrlEncoded(body) {
  const params = new URLSearchParams(body.toString("utf8"));
  const fields = {};
  for (const [key, value] of params) fields[key] = value;
  return fields;
}

export function parseMultipart(body, contentType) {
  const match = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType || "");
  if (!match) return null;
  const boundary = (match[1] || match[2]).trim();
  if (!boundary || boundary.length > 200) return null;
  const marker = Buffer.from(`--${boundary}`);
  const fields = {};
  const files = {};
  let cursor = body.indexOf(marker);
  if (cursor === -1) return null;
  cursor += marker.length;
  while (cursor < body.length) {
    if (body[cursor] === 45 && body[cursor + 1] === 45) break;
    if (body[cursor] === 13 && body[cursor + 1] === 10) cursor += 2;
    const headerEnd = indexOfBuffer(body, Buffer.from("\r\n\r\n"), cursor);
    if (headerEnd === -1) break;
    const header = body.subarray(cursor, headerEnd).toString("utf8");
    const separator = Buffer.concat([Buffer.from("\r\n"), marker]);
    const next = indexOfBuffer(body, separator, headerEnd + 4);
    if (next === -1) break;
    const data = body.subarray(headerEnd + 4, next);
    const name = /name="([^"]+)"/.exec(header)?.[1];
    const filename = /filename="([^"]*)"/.exec(header);
    if (name && filename) {
      const type = /Content-Type:\s*([^\r\n]+)/i.exec(header)?.[1]?.trim() || "";
      files[name] = { filename: filename[1], type, data };
    } else if (name) {
      fields[name] = data.toString("utf8");
    }
    cursor = next + separator.length;
  }
  return { fields, files };
}

function indexOfBuffer(buffer, needle, from) {
  return buffer.indexOf(needle, from);
}
