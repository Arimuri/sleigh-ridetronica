# そりすべりニカ：Sleigh Ridetronica

in the blue shirt の曲「そりすべりニカ」の映像を描いている JavaScript のプログラムです。

深緑の紙に白い細い線で、そりが雪の斜面を滑り、こぶで跳び、最後に大きなクリスマスツリーにぶつかります。

## 仕組み

- 映像は 1920×1080・12fps・444コマ（37秒）です。画像や動画の素材は使わず、すべて Canvas 2D の線で描いています。
- 描く部分は「コマ番号を渡すと、そのコマの絵を描く」関数です。前のコマの結果を持ち越さないので、どのコマも単独で描けて、何度書き出しても同じ絵になります。
- 音との同期は、曲をあらかじめ解析して作った「音が鳴る時刻の一覧」（`data.js`）で決めています。跳ぶタイミング、オーナメントを置くタイミング、色つきの残像が出るタイミングは、この一覧から計算しています。

## 見る

`index.html` をブラウザで開いて、クリックかスペースキーで再生します。

曲の音源はこのリポジトリに入っていないので、無音で再生されます。

## 動画に書き出す

Node.js と ffmpeg が必要です。

```sh
npm install
node render.cjs
```

`out/sleigh-ridetronica.mp4` ができます。手元に音源がある場合は `node render.cjs --audio <音源のファイル>` で音を付けられます（映像の頭に1秒の無音があるので、音は1秒遅らせて付けます）。

## ファイル

| ファイル | 中身 |
| --- | --- |
| `sleigh.js` | 絵を描く部分。Node.js とブラウザの両方で読めます |
| `data.js` | 音が鳴る時刻の一覧（時刻と長さだけで、音の高さは入っていません） |
| `render.cjs` | 全コマを描いて ffmpeg で動画にする |
| `index.html` | ブラウザで再生する |

## 曲について

原曲はルロイ・アンダーソン作曲の「そりすべり」（Sleigh Ride）です。このリポジトリには、音源と楽譜は入っていません。`data.js` にあるのは音が鳴る時刻と長さだけで、音の高さは入っていません。

---

# Sleigh Ridetronica

The JavaScript program that draws the visuals for "Sorisuberi-nika" (Sleigh Ridetronica), a track by in the blue shirt.

Thin white lines on deep green paper: a sled slides down a snowy slope, jumps off bumps, and finally crashes into a big Christmas tree.

## How it works

- The video is 1920×1080 at 12 fps, 444 frames (37 seconds). No image or video assets are used; everything is drawn with Canvas 2D strokes.
- The drawing code is a function that takes a frame number and draws that frame. It keeps no state between frames, so any frame can be drawn on its own and every render gives the same picture.
- Sync with the music comes from a list of note-onset times (`data.js`) prepared in advance by analysing the track. The jumps, the ornaments left on the snow and the coloured afterimages are all scheduled from that list.

## Watch

Open `index.html` in a browser, then click or press the space bar to play.

The audio of the track is not included in this repository, so playback is silent.

## Render a video

You need Node.js and ffmpeg.

```sh
npm install
node render.cjs
```

This writes `out/sleigh-ridetronica.mp4`. If you have the audio file, `node render.cjs --audio <audio file>` adds it (the video starts with one second of silence, so the audio is delayed by one second).

## Files

| File | What it is |
| --- | --- |
| `sleigh.js` | The drawing code. Loads in both Node.js and the browser |
| `data.js` | Note-onset times (times and lengths only, no pitches) |
| `render.cjs` | Draws every frame and encodes the video with ffmpeg |
| `index.html` | Plays the animation in the browser |

## About the music

The original piece is "Sleigh Ride" composed by Leroy Anderson. This repository contains no audio and no score. `data.js` holds only when notes start and how long they last, not their pitches.
