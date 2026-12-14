const $ = (id) => document.getElementById(id),
  video = $("video"),
  canvas = $("canvas"),
  ctx = canvas.getContext("2d");
let materials = [],
  current = null,
  file = null,
  resultURL = null,
  objectURL = null,
  playing = false,
  busy = false,
  time = 0,
  generation = 0,
  cache = new Map(),
  pending = new Map();
const duration = () => Number($("duration").value),
  start = () => Number($("start").value);
function status(s) {
  $("status").textContent = s;
}
function valid() {
  return (
    file &&
    !video.error &&
    current &&
    Number.isFinite(duration()) &&
    duration() >= 0.5 &&
    duration() <= 60 &&
    start() >= 0 &&
    Number.isFinite(video.duration) &&
    start() + duration() <= video.duration + 0.001
  );
}
function controls() {
  $("export").disabled = busy || !valid();
  $("play").disabled = busy || !valid();
  $("scrub").disabled = busy;
  $("material").disabled = busy;
  for (const id of ["start", "duration", "fit", "audio", "file"])
    $(id).disabled = busy;
}
function pause() {
  playing = false;
  video.pause();
  $("play").textContent = "播放预览";
}
async function frame(i) {
  if (cache.has(i)) return cache.get(i);
  if (pending.has(i)) return pending.get(i);
  const g = generation,
    url = current.frames[i];
  const promise = (async () => {
    const response = await fetch(url);
    if (!response.ok) throw Error("动画帧读取失败");
    const bitmap = await createImageBitmap(await response.blob(), {
      resizeWidth: 720,
      resizeHeight: 700,
    });
    if (g !== generation) {
      bitmap.close();
      return null;
    }
    cache.set(i, bitmap);
    while (cache.size > 24) {
      const key = cache.keys().next().value;
      cache.get(key).close();
      cache.delete(key);
    }
    return bitmap;
  })();
  pending.set(i, promise);
  try {
    return await promise;
  } finally {
    if (g === generation) pending.delete(i);
  }
}
let drawToken = 0;
async function draw() {
  if (!current || !duration()) return;
  const token = ++drawToken;
  const i = Math.min(
    current.count - 1,
    Math.max(0, Math.floor((time / duration()) * current.count)),
  );
  try {
    const image = await frame(i);
    if (token !== drawToken || !image) return;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, 1440, 1400);
    if (video.readyState >= 2) {
      const scale =
        $("fit").value === "cover"
          ? Math.max(1440 / video.videoWidth, 1400 / video.videoHeight)
          : Math.min(1440 / video.videoWidth, 1400 / video.videoHeight);
      const w = video.videoWidth * scale,
        h = video.videoHeight * scale;
      ctx.drawImage(video, (1440 - w) / 2, (1400 - h) / 2, w, h);
    } else {
      ctx.fillStyle = "#e9edf4";
      ctx.fillRect(0, 0, 1440, 1400);
    }
    ctx.drawImage(image, 0, 0, 1440, 1400);
    $("time").textContent = `${time.toFixed(2)} / ${duration().toFixed(2)} s`;
    $("scrub").value = time;
    for (let n = 1; n <= 5 && i + n < current.count; n++)
      frame(i + n).catch(() => {});
  } catch (e) {
    status(e.message);
  }
}
function tick() {
  if (!playing) return;
  time = Math.max(0, video.currentTime - start());
  if (time >= duration() || video.ended) {
    time = duration();
    pause();
  }
  draw();
  if (playing) requestAnimationFrame(tick);
}
function seek(t) {
  pause();
  time = Math.max(0, Math.min(duration(), t));
  if (file && Number.isFinite(video.duration))
    video.currentTime = start() + time;
  draw();
}
video.addEventListener("seeked", () => draw());
video.addEventListener("loadeddata", () => draw());
async function loadFile(f) {
  if (!f || busy) return;
  pause();
  file = f;
  resetResult();
  $("download").hidden = true;
  if (objectURL) URL.revokeObjectURL(objectURL);
  objectURL = URL.createObjectURL(f);
  video.src = objectURL;
  $("filename").textContent = f.name;
  status("正在读取视频…");
  controls();
}
video.addEventListener("loadedmetadata", () => {
  $("videoInfo").textContent =
    `${video.videoWidth} × ${video.videoHeight} · ${video.duration.toFixed(2)} 秒`;
  $("start").value = 0;
  time = 0;
  $("empty").hidden = true;
  status(
    valid() ? "视频已就绪，可以预览或导出。" : "视频长度不足，请缩短动画时长。",
  );
  controls();
  draw();
});
video.addEventListener("error", () => {
  file = null;
  status("浏览器无法预览此视频，请使用 H.264 MP4 或 WebM。");
  controls();
});
$("file").onchange = (e) => loadFile(e.target.files[0]);
$("drop").ondragover = (e) => {
  e.preventDefault();
};
$("drop").ondrop = (e) => {
  e.preventDefault();
  loadFile(e.dataTransfer.files[0]);
};
$("material").onchange = () => {
  pause();
  resetResult();
  generation++;
  for (const b of cache.values()) b.close();
  cache.clear();
  pending.clear();
  current = materials.find((m) => m.id === $("material").value);
  $("frameCount").textContent = `${current.count} 帧`;
  $("fps").textContent = `${(current.count / duration()).toFixed(2)} fps`;
  seek(0);
  controls();
};
for (const id of ["start", "duration", "fit"])
  $(id).onchange = () => {
    if (!current) return;
    resetResult();
    if (!Number.isFinite(duration()) || duration() < 0.5 || duration() > 60) {
      status("动画时长需在 0.5–60 秒之间");
      controls();
      return;
    }
    $("scrub").max = duration();
    $("fps").textContent = `${(current.count / duration()).toFixed(2)} fps`;
    seek(0);
    status(valid() ? "设置已更新。" : "视频剩余长度不足，调整截取起点或时长。");
    controls();
  };
$("scrub").oninput = (e) => seek(Number(e.target.value));
$("play").onclick = async () => {
  if (playing) return pause();
  if (!valid()) return;
  try {
    if (time >= duration() - 0.02) seek(0);
    await video.play();
    playing = true;
    $("play").textContent = "暂停";
    tick();
  } catch (e) {
    status(e.message);
  }
};

function resetResult() {
  if (resultURL) URL.revokeObjectURL(resultURL);
  resultURL = null;
  $("download").hidden = true;
  $("download").removeAttribute("href");
  $("progress").hidden = true;
}
$("audio").onchange = () => {
  video.muted = !$("audio").checked;
  resetResult();
};
video.muted = !$("audio").checked;

async function encodeAudio(M, track, source, from, length) {
  const sink = new M.AudioBufferSink(track);
  let clip;
  for await (const { buffer, timestamp } of sink.buffers(from, from + length)) {
    const rate = buffer.sampleRate;
    clip ??= new AudioBuffer({
      length: Math.round(length * rate),
      sampleRate: rate,
      numberOfChannels: Math.min(2, buffer.numberOfChannels),
    });
    const offset = Math.round((timestamp - from) * rate);
    if (offset >= clip.length) break;
    for (let c = 0; c < clip.numberOfChannels; c++) {
      clip.copyToChannel(
        buffer.getChannelData(c).subarray(Math.max(0, -offset)),
        c,
        Math.max(0, offset),
      );
    }
  }
  if (!clip) throw Error("所选片段没有可读取的音频，请取消保留音频。");
  // AAC encoders pad the final packet. Limit its MP4 presentation duration.
  const { sampleRate, numberOfChannels, length: frames } = clip;
  let failure;
  const packets = [];
  const encoder = new AudioEncoder({
    error: (e) => {
      failure = e;
    },
    output: (chunk, meta) => {
      const packet = M.EncodedPacket.fromEncodedChunk(chunk);
      if (packet.timestamp < length)
        packets.push([
          packet.clone({
            duration: Math.min(packet.duration, length - packet.timestamp),
          }),
          meta,
        ]);
    },
  });
  try {
    encoder.configure({
      codec: "mp4a.40.2",
      sampleRate,
      numberOfChannels,
      bitrate: 192000,
    });
    for (let i = 0; i < frames; i += 16384) {
      const count = Math.min(16384, frames - i);
      const data = new Float32Array(count * numberOfChannels);
      for (let c = 0; c < numberOfChannels; c++)
        data.set(clip.getChannelData(c).subarray(i, i + count), c * count);
      const block = new AudioData({
        format: "f32-planar",
        sampleRate,
        numberOfChannels,
        numberOfFrames: count,
        data,
        timestamp: Math.round((i * 1e6) / sampleRate),
      });
      try {
        encoder.encode(block);
      } finally {
        block.close();
      }
    }
    await encoder.flush();
    if (failure) throw failure;
    for (const [packet, meta] of packets) await source.add(packet, meta);
  } finally {
    if (encoder.state !== "closed") encoder.close();
  }
  source.close();
}
async function render() {
  if (!window.VideoEncoder || !window.VideoDecoder)
    throw Error("请用桌面 Chrome 或 Edge 通过 HTTPS 或 localhost 打开。");
  const M = await import("./vendor/mediabunny.js");
  const input = new M.Input({
    formats: M.ALL_FORMATS,
    source: new M.BlobSource(file),
  });
  const target = new M.BufferTarget();
  const output = new M.Output({ format: new M.Mp4OutputFormat(), target });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode()))
      throw Error("无法解码视频，请换用 H.264 MP4。");
    const sound = $("audio").checked
      ? await input.getPrimaryAudioTrack()
      : null;
    if (
      sound &&
      (!window.AudioEncoder ||
        !(await sound.canDecode()) ||
        !(await M.canEncodeAudio("aac")))
    )
      throw Error(
        "当前浏览器无法处理此音频，请换用桌面 Chrome 或取消保留音频。",
      );
    const surface = document.createElement("canvas");
    surface.width = 1440;
    surface.height = 1400;
    const context = surface.getContext("2d", { alpha: false });
    const encoder = new M.CanvasSource(surface, {
      codec: "avc",
      bitrate: 16000000,
    });
    output.addVideoTrack(encoder);
    const audio = sound ? new M.EncodedAudioPacketSource("aac") : null;
    if (audio) output.addAudioTrack(audio);
    const from = start() + Math.max(0, await input.getFirstTimestamp()),
      length = duration(),
      step = length / current.count;
    await output.start();
    if (audio) await encodeAudio(M, sound, audio, from, length);
    const sink = new M.VideoSampleSink(track);
    const times = current.frames.map((_, i) => from + (i + 0.5) * step);
    let i = 0;
    for await (const sample of sink.samplesAtTimestamps(times)) {
      if (!sample) throw Error("无法读取选定时间的视频帧，请调整截取起点。");
      try {
        const ratio = ($("fit").value === "cover" ? Math.max : Math.min)(
          1440 / sample.displayWidth,
          1400 / sample.displayHeight,
        );
        const w = ratio * sample.displayWidth,
          h = ratio * sample.displayHeight;
        context.fillRect(0, 0, 1440, 1400);
        sample.draw(context, (1440 - w) / 2, (1400 - h) / 2, w, h);
      } finally {
        sample.close();
      }
      const response = await fetch(current.frames[i]);
      if (!response.ok) throw Error("读取素材失败，第 " + (i + 1) + " 帧");
      const layer = await createImageBitmap(await response.blob());
      try {
        context.drawImage(layer, 0, 0, 1440, 1400);
      } finally {
        layer.close();
      }
      await encoder.add(i * step, step);
      const progress = Math.floor((++i / current.count) * 99);
      $("progress").value = progress;
      status("正在本地合成 " + i + " / " + current.count + " 帧");
    }
    if (i !== current.count) throw Error("视频帧不足，导出已停止。");
    encoder.close();
    await output.finalize();
    return new Blob([target.buffer], { type: "video/mp4" });
  } catch (error) {
    if (output.state === "started") await output.cancel().catch(() => {});
    throw error;
  } finally {
    input.dispose();
  }
}
$("export").onclick = async () => {
  if (!valid() || busy) return;
  pause();
  busy = true;
  controls();
  resetResult();
  $("progress").value = 0;
  $("progress").hidden = false;
  status("正在准备本地编码…");
  try {
    resultURL = URL.createObjectURL(await render());
    const link = $("download");
    link.href = resultURL;
    link.download = "TWS-composite.mp4";
    link.hidden = false;
    $("progress").value = 100;
    status("导出完成 · 1440 × 1400 · " + duration() + " 秒");
  } catch (e) {
    $("progress").hidden = true;
    status("导出失败 · " + e.message);
    console.error(e);
  } finally {
    busy = false;
    controls();
  }
};
fetch("./frames.json")
  .then((r) => r.json())
  .then((data) => {
    for (const [id, name] of [
      ["full", "完整过渡动画"],
      ["circle", "结尾循环动画"],
    ]) {
      const frames = data[id];
      if (!frames?.length) throw Error("素材清单不完整");
      materials.push({ id, name, frames, count: frames.length });
      $("material").add(new Option(name + " · " + frames.length + " 帧", id));
    }
    $("material").onchange();
  })
  .catch((e) => status("素材加载失败，请通过静态网站打开。" + e.message));
