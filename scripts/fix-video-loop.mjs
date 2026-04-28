import ffmpegStatic from 'ffmpeg-static';
import ffmpeg from 'fluent-ffmpeg';
import { statSync, renameSync } from 'fs';

ffmpeg.setFfmpegPath(ffmpegStatic);

const INPUT = 'public/video/bg.mp4';
const TMP = 'public/video/bg.tmp.mp4';

const before = statSync(INPUT).size;
console.log(`原始大小: ${(before / 1024 / 1024).toFixed(2)} MB`);
console.log('重新編碼中（修復 loop 卡頓）...');

ffmpeg(INPUT)
  .videoCodec('libx264')
  .addOption('-crf', '28')
  .addOption('-preset', 'slow')
  .addOption('-profile:v', 'baseline') // 相容性最好，無 B-frames
  .addOption('-level', '3.0')
  .addOption('-bf', '0')               // 移除 B-frames，loop seek 更快
  .addOption('-g', '30')               // 每 30 幀一個 keyframe
  .addOption('-keyint_min', '30')
  .addOption('-force_key_frames', '0') // 第 0 幀強制 keyframe
  .addOption('-movflags', '+faststart') // moov atom 移至檔案開頭
  .addOption('-vf', 'scale=-2:480')
  .audioCodec('aac')
  .audioBitrate('64k')
  .audioChannels(1)
  .output(TMP)
  .on('progress', (p) => {
    if (p.percent) process.stdout.write(`\r進度: ${p.percent.toFixed(1)}%   `);
  })
  .on('end', () => {
    const after = statSync(TMP).size;
    renameSync(TMP, INPUT);
    const saved = (((before - after) / before) * 100).toFixed(1);
    console.log(`\n完成！`);
    console.log(`${(before / 1024 / 1024).toFixed(2)} MB → ${(after / 1024 / 1024).toFixed(2)} MB (${saved > 0 ? '節省' : '增加'} ${Math.abs(saved)}%)`);
    console.log('✓ moov atom 移至開頭（faststart）');
    console.log('✓ 移除 B-frames（baseline profile）');
    console.log('✓ 第 0 幀強制 keyframe');
  })
  .on('error', (err) => console.error('Error:', err.message))
  .run();
