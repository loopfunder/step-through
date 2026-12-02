// Optional developer export. The Pages build and checker never run this tool.
import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdir, mkdtemp, rename, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';

export async function renderReplay(page, output) {
  const scrub = page.getByRole('slider', {name:'Replay position'});
  await scrub.waitFor();
  await page.waitForFunction(() => document.querySelector('input[type="range"]')?.hasAttribute('max'));
  const steps = Number(await scrub.getAttribute('max'));
  const frames = Math.min(160, steps);
  await mkdir(output, {recursive:true});
  const temp = await mkdtemp(join(output,'.replay-'));
  try {
    for (let frame = 0; frame <= frames; frame++) {
      const position = frames ? Math.round(frame * steps / frames) : 0;
      await scrub.evaluate((range, value) => {
        range.value = value;
        range.dispatchEvent(new Event('input'));
      }, position);
      await page.screenshot({path:join(temp,'frame-'+String(frame).padStart(3,'0')+'.jpg'), type:'jpeg', quality:86});
    }
    await promisify(execFile)('ffmpeg', ['-loglevel','error','-framerate','4','-i',join(temp,'frame-%03d.jpg'),
      '-vf','tpad=start_mode=clone:start_duration=0.5:stop_mode=clone:stop_duration=1,pad=ceil(iw/2)*2:ceil(ih/2)*2',
      '-c:v','libvpx-vp9','-pix_fmt','yuv420p','-threads','2',join(temp,'replay.webm')]);
    await rename(join(temp,'replay.webm'),join(output,'replay.webm'));
    await rename(join(temp,'frame-'+String(frames).padStart(3,'0')+'.jpg'),join(output,'replay.jpg'));
  } finally {
    await rm(temp,{recursive:true,force:true});
  }
}

if (import.meta.main) {
  const url = new URL(process.argv[2] || 'http://127.0.0.1:8080/');
  url.searchParams.set('replay','1');
  url.hash = '';
  const { chromium } = createRequire(import.meta.url)(process.env.REPLAY_PLAYWRIGHT || 'playwright-core');
  const browser = await chromium.launch({headless:true, args:process.env.REPLAY_SINGLE_PROCESS === '1'
    ? ['--single-process','--no-zygote','--disable-gpu'] : []});
  try {
    const page = await browser.newPage({viewport:{width:1440,height:1000}, reducedMotion:'reduce'});
    await page.goto(url.href);
    await renderReplay(page,resolve(process.argv[3] || 'shots'));
  } finally {
    await browser.close();
  }
}
