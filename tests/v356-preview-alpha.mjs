import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {previewImage} from '../cloudflare/preview-collect-snapshot.mjs';
const ff=(args,input)=>execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-threads','1',...args],{input,maxBuffer:1024*1024});
const rgba=Buffer.from([255,0,0,0,0,255,0,255,255,0,0,0,0,255,0,255]);
const png=ff(['-f','rawvideo','-pixel_format','rgba','-video_size','2x2','-i','pipe:0','-frames:v','1','-c:v','png','-threads','1','-f','image2pipe','pipe:1'],rgba);
const copy=previewImage(png,'image/png');assert.equal(copy.mime,'image/png');
const pixels=ff(['-i','pipe:0','-frames:v','1','-f','rawvideo','-pix_fmt','rgba','-threads','1','pipe:1'],copy.image);
assert.equal(pixels[3],0);assert.equal(pixels.at(-1),255);console.log('Preview alpha preserved');
