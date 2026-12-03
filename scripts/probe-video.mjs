import { execSync } from 'child_process';
import ffmpegStatic from 'ffmpeg-static';

const ffprobePath = ffmpegStatic.replace('ffmpeg', 'ffprobe');
const out = execSync(
  `"${ffprobePath}" -v quiet -print_format json -show_streams -show_format public/video/bg.mp4 2>&1`,
).toString();
const data = JSON.parse(out);
const v = data.streams.find((s) => s.codec_type === 'video');
console.log('Codec:', v.codec_name);
console.log('Resolution:', v.width + 'x' + v.height);
console.log('FPS:', v.r_frame_rate);
console.log('Duration:', data.format.duration, 's');
console.log('Bitrate:', Math.round(data.format.bit_rate / 1000), 'kbps');
console.log('Has B-frames (bframes):', v.has_b_frames);
console.log('Profile:', v.profile);
