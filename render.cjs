'use strict';

const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { mkdirSync } = require('node:fs');
const path = require('node:path');
const { pipeline } = require('node:stream/promises');
const { createCanvas } = require('@napi-rs/canvas');
const { draw, frames, fps, width, height, leadSeconds } = require('./sleigh.js');

const output = path.join(__dirname, 'out', 'sleigh-ridetronica.mp4');
const duration = frames / fps;

function* rgbaFrames() {
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  for (let frame = 0; frame < frames; frame++) {
    draw(ctx, frame);
    const { data } = ctx.getImageData(0, 0, width, height);
    yield Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  }
}

async function render(args) {
  if (args.length && (args.length !== 2 || args[0] !== '--audio' || !args[1])) {
    throw new Error('Usage: node render.cjs [--audio <file>]');
  }
  const audio = args[1];
  const options = [
    '-nostdin', '-v', 'error', '-y',
    '-f', 'rawvideo', '-pixel_format', 'rgba',
    '-video_size', `${width}x${height}`, '-framerate', String(fps), '-i', 'pipe:0',
  ];
  if (audio) options.push('-i', path.resolve(audio));
  options.push('-map', '0:v:0', '-map_metadata', '-1', '-map_chapters', '-1');

  if (audio) {
    // Delay the first sample, then pad or trim to the last video frame.
    const filter = [
      'aresample=48000', 'asetpts=PTS-STARTPTS',
      `adelay=${leadSeconds * 1000}:all=1`, 'apad', `atrim=duration=${duration}`,
    ].join(',');
    options.push('-map', '1:a:0', '-af', filter, '-c:a', 'aac', '-b:a', '192k', '-ac', '2');
  } else {
    options.push('-an');
  }

  options.push(
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
    '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-c:v', 'libx264', '-threads', '2', '-crf', '20', '-preset', 'fast',
    // Encode each drawing independently to keep fine strokes stable.
    '-g', '1', '-x264-params', 'qcomp=1',
    '-movflags', '+faststart', output
  );

  mkdirSync(path.dirname(output), { recursive: true });
  const encoder = spawn('ffmpeg', options, { stdio: ['pipe', 'ignore', 'inherit'] });
  const [[code, signal]] = await Promise.all([
    once(encoder, 'close'),
    pipeline(rgbaFrames(), encoder.stdin),
  ]);
  if (code !== 0) throw new Error(`ffmpeg exited with ${signal || code}`);
  console.log(`Wrote ${output} (${frames} frames, ${duration} s)`);
}

render(process.argv.slice(2)).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
