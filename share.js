// Links carry an immutable copy in the fragment. Built-in paths are referenced
// by index, just as in local saves. Preserve full precision at track joins.
let sharedTrack = false;
const shareLimit = 120000;
function validateShare(data) {
  const point = (p) =>
    Array.isArray(p) &&
    p.length === 2 &&
    p.every((n) => Number.isFinite(n) && Math.abs(n) < 1e7);
  if (
    !Number.isInteger(data.level) ||
    data.level < 0 ||
    data.level >= names.length ||
    !point(data.start) ||
    !Array.isArray(data.lines) ||
    !data.lines.length ||
    data.lines.length > 500
  )
    throw Error("Invalid track");
  const refs = new Set();
  const paths =
    data.level === level && original.length ? original : generate(data.level);
  let count = 0,
    length = 0;
  for (const l of data.lines) {
    if (Number.isInteger(l)) {
      if (refs.has(l) || l < 0 || l >= paths.length)
        throw Error("Invalid path");
      refs.add(l);
      continue;
    }
    if (!Array.isArray(l) || l.length < 2 || !l.every(point))
      throw Error("Invalid path");
    count += l.length;
    for (let i = 1; i < l.length; i++) length += dist(l[i - 1], l[i]);
    if (count > 70000 || length > 2000000) throw Error("Track too large");
  }
}
async function trackURL() {
  const data = { level, ...JSON.parse(snapshot()) };
  validateShare(data);
  const text = JSON.stringify(data);
  if (text.length > 4000000) throw Error("Track too large");
  const stream = new Blob([text])
    .stream()
    .pipeThrough(new CompressionStream("gzip"));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  if (bytes.length > shareLimit * 0.75) throw Error("Track too large");
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  const url = new URL(location.href);
  url.hash =
    "track=1." +
    btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
  return url.href;
}
async function openTrackLink() {
  const hash = location.hash;
  if (!hash.startsWith("#track=")) {
    load(5);
    return;
  }
  try {
    if (hash.length > shareLimit + 10 || !/^#track=1\.[\w-]+$/.test(hash))
      throw Error();
    const binary = atob(
      hash.slice(9).replaceAll("-", "+").replaceAll("_", "/"),
    );
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const reader = new Blob([bytes])
      .stream()
      .pipeThrough(new DecompressionStream("gzip"))
      .getReader();
    const chunks = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 4000000) {
        await reader.cancel();
        throw Error();
      }
      chunks.push(value);
    }
    const data = JSON.parse(await new Blob(chunks).text());
    if (hash !== location.hash) return;
    validateShare(data);
    load(data.level, false, data);
  } catch {
    if (hash !== location.hash) return;
    load(5);
    say("Couldn’t open this track. Check the full link.");
  }
}
async function shareTrack() {
  if (!lines.length) return say("Draw a track first");
  let url;
  try {
    url = await trackURL();
  } catch {
    return say(
      typeof CompressionStream === "undefined"
        ? "Sharing needs a newer browser."
        : "Track too large for a link.",
    );
  }
  const actions = [
    [
      "Copy link",
      async () => {
        try {
          await navigator.clipboard.writeText(url);
          say("Link copied");
        } catch {
          modal(
            "Copy track link",
            '<input id="trackLink" readonly aria-label="Track link">',
            [],
          );
          $("trackLink").value = url;
          $("trackLink").select();
        }
      },
    ],
  ];
  if (navigator.share)
    actions.push([
      "Share…",
      async () => {
        try {
          await navigator.share({ title: "Sleigh Rush", url });
        } catch (e) {
          if (e.name !== "AbortError") say("Try Copy link instead.");
        }
      },
    ]);
  modal(
    "Share track",
    "Anyone with the link can ride and edit a separate copy." +
      (url.length > 8000 ? " Some apps may shorten this long link." : ""),
    actions,
  );
}
