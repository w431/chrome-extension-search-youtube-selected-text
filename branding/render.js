import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const mark = readFileSync('branding/text-to-tube.svg', 'utf8');
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();

async function render(path, width, height, html) {
    await page.setViewportSize({ width, height });
    await page.setContent(
        `<style>body{margin:0} svg{display:block;width:100%;height:100%}</style>${html}`,
    );
    await page.screenshot({ path, omitBackground: path.startsWith('src/') });
}

async function renderIcons() {
    // Keep a violet edge for light toolbars and a pale rim for dark ones.
    // Inset the stroke so the rounded corners stay inside the canvas.
    for (const size of [16, 32, 48, 128]) {
        const inset = size === 128 ? 16 : 0;
        const base =
            size === 16
                ? mark
                      .replace('rx="28"', 'rx="24"')
                      .replace(
                          'M46 43a3 3 0 0 1 4.6-2.54l21 13a3 3 0 0 1 0 5.08l-21 13A3 3 0 0 1 46 69Z',
                          'M42 35 77 56 42 77Z',
                      )
                : mark;
        const icon =
            size === 128
                ? base
                : base.replace(
                      /<rect [^>]+\/>/,
                      '<rect x="3.5" y="3.5" width="105" height="105" rx="25" fill="#5938ED" stroke="#C4B9FF" stroke-width="7"/>',
                  );
        await render(
            `src/static/icon-${size}.png`,
            size,
            size,
            `<div style="position:absolute;inset:${inset}px">${icon}</div>`,
        );
    }
}

async function renderAssets() {
    await renderIcons();
    if (process.argv.includes('--icons-only')) return;
    const art = readFileSync('branding/illustration.svg', 'utf8');
    for (const [width, height] of [
        [440, 280],
        [1400, 560],
    ]) {
        await render(
            `branding/promo-${width}.png`,
            width,
            height,
            art.replace(
                'viewBox="0 0 700 560"',
                `style="background:#5938ED" viewBox="${350 - (width * 280) / height} 0 ${(width * 560) / height} 560"`,
            ),
        );
    }
    await render(
        'branding/banner.png',
        1440,
        460,
        `
        <style>
        body{background:#1B1244;color:white;font-family:"Avenir Next",Arial,sans-serif}
        main{display:flex;gap:24px;align-items:center;position:absolute;left:82px;top:133px;font-size:85px;font-weight:700;letter-spacing:-1px}
        aside{position:absolute;left:86px;top:253px;font-size:34px;letter-spacing:-1px;font-weight:500}
        section{position:absolute;right:0;width:640px;height:460px;background:#5938ED;overflow:hidden;border-radius:230px 0 0 230px}
        </style>
        <main><div style="width:96px;height:96px">${mark}</div>Text to Tube</main>
        <aside>Search YouTube for <span style="color:#DEFF65">selected text.</span></aside>
        <section>${art.replace('viewBox="0 0 700 560"', 'viewBox="-46 0 780 560"')}</section>`,
    );
}
try {
    await renderAssets();
} finally {
    await browser.close();
}
